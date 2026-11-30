import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createDocumentIntake } from '../../app/documents/intake';

const temporaryDirectories: string[] = [];

async function createTemporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'covernote-intake-'));
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe('local document intake', () => {
  it('copies recognized files under opaque managed names without modifying source bytes', async () => {
    const root = await createTemporaryDirectory();
    const sourcePath = join(root, 'source', 'same-name.csv');
    const managedRoot = join(root, 'managed');
    const sourceBytes = Buffer.from('Synthetic demo data,annual payroll\nExample Ltd.,120000\n');
    await mkdir(join(root, 'source'));
    await writeFile(sourcePath, sourceBytes);
    const intake = createDocumentIntake({ managedRoot });

    const [result] = await intake.importFiles([sourcePath]);

    expect(result).toMatchObject({
      originalFileName: 'same-name.csv',
      mediaType: 'text/csv',
      fileSizeBytes: sourceBytes.length,
      processingStatus: 'queued',
      extractionMethod: 'not_processed',
      evidenceEligible: false,
    });
    expect(result.managedFileKey).toMatch(/^[0-9a-f-]{36}\.csv$/);
    expect(await readFile(join(managedRoot, result.managedFileKey!))).toEqual(sourceBytes);
    expect(await readFile(sourcePath)).toEqual(sourceBytes);
  });

  it('uses unique managed names when selected files have duplicate display names', async () => {
    const root = await createTemporaryDirectory();
    const firstPath = join(root, 'one', 'application.csv');
    const secondPath = join(root, 'two', 'application.csv');
    await mkdir(join(root, 'one'));
    await mkdir(join(root, 'two'));
    await writeFile(firstPath, 'Synthetic demo data,first\n');
    await writeFile(secondPath, 'Synthetic demo data,second\n');

    const results = await createDocumentIntake({ managedRoot: join(root, 'managed') })
      .importFiles([firstPath, secondPath]);

    expect(results).toHaveLength(2);
    expect(results[0].originalFileName).toBe(basename(firstPath));
    expect(results[1].originalFileName).toBe(basename(secondPath));
    expect(results[0].managedFileKey).not.toBe(results[1].managedFileKey);
    expect(results.every((result) => result.evidenceEligible === false)).toBe(true);
  });

  it('copies mismatched and unsupported types as visible, non-evidence records', async () => {
    const root = await createTemporaryDirectory();
    const pdfWithTextExtension = join(root, 'not-a-pdf.pdf');
    const unknownFile = join(root, 'notes.bin');
    await writeFile(pdfWithTextExtension, 'ordinary text, not a PDF');
    await writeFile(unknownFile, Buffer.from([0, 1, 2, 3]));
    const intake = createDocumentIntake({ managedRoot: join(root, 'managed') });

    const results = await intake.importFiles([pdfWithTextExtension, unknownFile]);

    expect(results.map((result) => result.processingStatus)).toEqual(['unsupported', 'unsupported']);
    expect(results.map((result) => result.evidenceEligible)).toEqual([false, false]);
    expect(results[0].errorCode).toBe('FILE_TYPE_MISMATCH');
    expect(results[1].errorCode).toBe('UNSUPPORTED_FILE_TYPE');
  });

  it('rejects oversized files without copying them into managed storage', async () => {
    const root = await createTemporaryDirectory();
    const sourcePath = join(root, 'large.csv');
    await writeFile(sourcePath, 'Synthetic demo data,123456789');
    const managedRoot = join(root, 'managed');
    const intake = createDocumentIntake({ managedRoot, limits: { maxFileBytes: 8 } });

    const [result] = await intake.importFiles([sourcePath]);

    expect(result).toMatchObject({
      processingStatus: 'failed',
      extractionMethod: 'not_processed',
      evidenceEligible: false,
      errorCode: 'FILE_TOO_LARGE',
    });
    await expect(readFile(managedRoot)).rejects.toThrow();
  });

  it('enforces total batch bytes and file-count limits', async () => {
    const root = await createTemporaryDirectory();
    const firstPath = join(root, 'first.csv');
    const secondPath = join(root, 'second.csv');
    const thirdPath = join(root, 'third.csv');
    await writeFile(firstPath, 'Synthetic demo data,first');
    await writeFile(secondPath, 'Synthetic demo data,second');
    await writeFile(thirdPath, 'Synthetic demo data,third');
    const intake = createDocumentIntake({
      managedRoot: join(root, 'managed'),
      limits: { maxFiles: 2, maxFileBytes: 64, maxBatchBytes: 30 },
    });

    const results = await intake.importFiles([firstPath, secondPath, thirdPath]);

    expect(results.map((result) => result.errorCode)).toEqual([undefined, 'TOTAL_SIZE_LIMIT', 'TOO_MANY_FILES']);
  });

  it('rejects ZIP containers whose internal file names do not match the selected office extension', async () => {
    const root = await createTemporaryDirectory();
    const docxPath = join(root, 'document.docx');
    const xlsxPath = join(root, 'workbook.xlsx');
    const zipHeader = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
    await writeFile(docxPath, Buffer.concat([zipHeader, Buffer.from('xl/workbook.xml')]));
    await writeFile(xlsxPath, Buffer.concat([zipHeader, Buffer.from('word/document.xml')]));
    const intake = createDocumentIntake({ managedRoot: join(root, 'managed') });

    const results = await intake.importFiles([docxPath, xlsxPath]);

    expect(results.map((result) => result.errorCode)).toEqual(['FILE_TYPE_MISMATCH', 'FILE_TYPE_MISMATCH']);
    expect(results.every((result) => result.evidenceEligible === false)).toBe(true);
  });

  it('rejects symbolic links and traversal-shaped identifiers', async () => {
    const root = await createTemporaryDirectory();
    const sourcePath = join(root, 'source.csv');
    const linkPath = join(root, 'linked.csv');
    await writeFile(sourcePath, 'Synthetic demo data,value\n');
    await symlink(sourcePath, linkPath);
    const linkedResult = await createDocumentIntake({ managedRoot: join(root, 'linked-managed') })
      .importFiles([linkPath]);
    expect(linkedResult[0]).toMatchObject({ processingStatus: 'failed', errorCode: 'SYMLINK_NOT_ALLOWED' });

    const invalidIdResult = await createDocumentIntake({
      managedRoot: join(root, 'invalid-managed'),
      createId: () => '../outside',
    }).importFiles([sourcePath]);
    expect(invalidIdResult[0]).toMatchObject({ processingStatus: 'failed', errorCode: 'INVALID_MANAGED_ID' });
  });
});