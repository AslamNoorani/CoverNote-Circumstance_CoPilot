import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { link, lstat, mkdir, open, realpath, rm, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve, sep } from 'node:path';

export const DEFAULT_INTAKE_LIMITS = Object.freeze({
  maxFiles: 20,
  maxFileBytes: 20 * 1024 * 1024,
  maxBatchBytes: 100 * 1024 * 1024,
});

export interface IntakeLimits {
  maxFiles: number;
  maxFileBytes: number;
  maxBatchBytes: number;
}

export type IntakeStatus = 'queued' | 'unsupported' | 'failed';
export type IntakeErrorCode =
  | 'FILE_TOO_LARGE'
  | 'TOTAL_SIZE_LIMIT'
  | 'TOO_MANY_FILES'
  | 'SYMLINK_NOT_ALLOWED'
  | 'NOT_A_REGULAR_FILE'
  | 'FILE_TYPE_MISMATCH'
  | 'UNSUPPORTED_FILE_TYPE'
  | 'INVALID_MANAGED_ID'
  | 'STORAGE_FAILED';

export interface IntakeResult {
  id?: string;
  originalFileName: string;
  managedFileKey?: string;
  mediaType: string;
  fileSizeBytes: number;
  contentDigest?: string;
  processingStatus: IntakeStatus;
  extractionMethod: 'not_processed';
  evidenceEligible: false;
  errorCode?: IntakeErrorCode;
}

interface DocumentIntakeOptions {
  managedRoot: string;
  limits?: Partial<IntakeLimits>;
  createId?: () => string;
}

interface FileType {
  extension: string;
  mediaType: string;
  matches: (bytes: Buffer) => boolean;
}

const textFileType: FileType = {
  extension: '.csv',
  mediaType: 'text/csv',
  matches(bytes) {
    if (bytes.includes(0)) return false;
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      return true;
    } catch {
      return false;
    }
  },
};

const fileTypes = new Map<string, FileType>([
  ['.pdf', { extension: '.pdf', mediaType: 'application/pdf', matches: (bytes) => bytes.subarray(0, 5).toString() === '%PDF-' }],
  ['.docx', {
    extension: '.docx',
    mediaType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    matches: (bytes) => bytes.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))
      && bytes.toString('latin1').includes('word/document.xml'),
  }],
  ['.xlsx', {
    extension: '.xlsx',
    mediaType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    matches: (bytes) => bytes.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))
      && bytes.toString('latin1').includes('xl/workbook.xml'),
  }],
  ['.csv', textFileType],
  ['.jpg', { extension: '.jpg', mediaType: 'image/jpeg', matches: (bytes) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff }],
  ['.jpeg', { extension: '.jpeg', mediaType: 'image/jpeg', matches: (bytes) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff }],
  ['.png', { extension: '.png', mediaType: 'image/png', matches: (bytes) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) }],
]);

function safeDisplayName(sourcePath: string): string {
  const fileName = basename(sourcePath)
    .replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, '_')
    .replace(/[. ]+$/g, '')
    .trim();
  return (fileName || 'unnamed-file').slice(0, 180);
}

function isValidManagedId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isWithinRoot(rootPath: string, filePath: string): boolean {
  const relativePath = filePath.slice(rootPath.length);
  return filePath.startsWith(`${rootPath}${sep}`) && !relativePath.includes(`${sep}..${sep}`);
}

function errorResult(sourcePath: string, errorCode: IntakeErrorCode, fileSizeBytes = 0): IntakeResult {
  return {
    originalFileName: safeDisplayName(sourcePath),
    mediaType: 'application/octet-stream',
    fileSizeBytes,
    processingStatus: 'failed',
    extractionMethod: 'not_processed',
    evidenceEligible: false,
    errorCode,
  };
}

function resolveFileType(sourcePath: string, bytes: Buffer): { type?: FileType; errorCode?: IntakeErrorCode } {
  const extension = extname(sourcePath).toLowerCase();
  const fileType = fileTypes.get(extension);
  if (!fileType) return { errorCode: 'UNSUPPORTED_FILE_TYPE' };
  if (!fileType.matches(bytes)) return { errorCode: 'FILE_TYPE_MISMATCH' };
  return { type: fileType };
}

async function ensureManagedRoot(rootPath: string): Promise<string> {
  await mkdir(rootPath, { recursive: true });
  const rootInfo = await lstat(rootPath);
  if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) {
    throw new Error('Managed document storage is not a regular directory.');
  }
  return realpath(rootPath);
}

export function createDocumentIntake(options: DocumentIntakeOptions) {
  const limits: IntakeLimits = { ...DEFAULT_INTAKE_LIMITS, ...options.limits };
  const createId = options.createId ?? randomUUID;

  return {
    async importFiles(sourcePaths: readonly string[]): Promise<IntakeResult[]> {
      let totalAcceptedBytes = 0;
      const results: IntakeResult[] = [];

      for (let index = 0; index < sourcePaths.length; index += 1) {
        const sourcePath = sourcePaths[index];
        if (index >= limits.maxFiles) {
          results.push(errorResult(sourcePath, 'TOO_MANY_FILES'));
          continue;
        }

        try {
          const sourceInfo = await lstat(sourcePath);
          if (sourceInfo.isSymbolicLink()) {
            results.push(errorResult(sourcePath, 'SYMLINK_NOT_ALLOWED'));
            continue;
          }
          if (!sourceInfo.isFile()) {
            results.push(errorResult(sourcePath, 'NOT_A_REGULAR_FILE'));
            continue;
          }
          if (sourceInfo.size > limits.maxFileBytes) {
            results.push(errorResult(sourcePath, 'FILE_TOO_LARGE', sourceInfo.size));
            continue;
          }
          if (totalAcceptedBytes + sourceInfo.size > limits.maxBatchBytes) {
            results.push(errorResult(sourcePath, 'TOTAL_SIZE_LIMIT', sourceInfo.size));
            continue;
          }

          const sourceHandle = await open(sourcePath, constants.O_RDONLY);
          let bytes: Buffer;
          try {
            const openedInfo = await sourceHandle.stat();
            if (!openedInfo.isFile() || openedInfo.dev !== sourceInfo.dev || openedInfo.ino !== sourceInfo.ino) {
              results.push(errorResult(sourcePath, 'NOT_A_REGULAR_FILE'));
              continue;
            }
            if (openedInfo.size > limits.maxFileBytes) {
              results.push(errorResult(sourcePath, 'FILE_TOO_LARGE', openedInfo.size));
              continue;
            }
            bytes = await sourceHandle.readFile();
          } finally {
            await sourceHandle.close();
          }

          if (bytes.length > limits.maxFileBytes) {
            results.push(errorResult(sourcePath, 'FILE_TOO_LARGE', bytes.length));
            continue;
          }
          if (totalAcceptedBytes + bytes.length > limits.maxBatchBytes) {
            results.push(errorResult(sourcePath, 'TOTAL_SIZE_LIMIT', bytes.length));
            continue;
          }

          const fileTypeResult = resolveFileType(sourcePath, bytes);
          const fileName = safeDisplayName(sourcePath);
          const contentDigest = createHash('sha256').update(bytes).digest('hex');
          const id = createId();
          if (!isValidManagedId(id)) {
            results.push(errorResult(sourcePath, 'INVALID_MANAGED_ID', bytes.length));
            continue;
          }

          const extension = fileTypeResult.type?.extension ?? '.bin';
          const managedFileKey = `${id}${extension}`;
          const managedRoot = await ensureManagedRoot(options.managedRoot);
          const destinationPath = resolve(managedRoot, managedFileKey);
          const temporaryPath = resolve(managedRoot, `${id}.tmp`);
          if (!isWithinRoot(managedRoot, destinationPath) || !isWithinRoot(managedRoot, temporaryPath)) {
            results.push(errorResult(sourcePath, 'INVALID_MANAGED_ID', bytes.length));
            continue;
          }

          try {
            await writeFile(temporaryPath, bytes, { flag: 'wx' });
            await link(temporaryPath, destinationPath);
            await rm(temporaryPath, { force: true });
          } catch {
            await rm(temporaryPath, { force: true }).catch(() => undefined);
            results.push(errorResult(sourcePath, 'STORAGE_FAILED', bytes.length));
            continue;
          }

          totalAcceptedBytes += bytes.length;
          results.push({
            id,
            originalFileName: fileName,
            managedFileKey,
            mediaType: fileTypeResult.type?.mediaType ?? 'application/octet-stream',
            fileSizeBytes: bytes.length,
            contentDigest,
            processingStatus: fileTypeResult.type ? 'queued' : 'unsupported',
            extractionMethod: 'not_processed',
            evidenceEligible: false,
            errorCode: fileTypeResult.errorCode,
          });
        } catch {
          results.push(errorResult(sourcePath, 'STORAGE_FAILED'));
        }
      }

      return results;
    },

    async removeManagedFiles(results: readonly IntakeResult[]): Promise<void> {
      let managedRoot: string;
      try {
        managedRoot = await realpath(options.managedRoot);
      } catch {
        return;
      }

      for (const result of results) {
        if (!result.managedFileKey || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:pdf|docx|xlsx|csv|jpg|jpeg|png|bin)$/i.test(result.managedFileKey)) {
          continue;
        }
        const managedPath = resolve(managedRoot, result.managedFileKey);
        if (isWithinRoot(managedRoot, managedPath)) {
          await rm(managedPath, { force: true });
        }
      }
    },
  };
}