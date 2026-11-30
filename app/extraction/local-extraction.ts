import { createReadStream, promises as fs } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, extname, join, sep } from 'node:path';
import { parse as createCsvParser } from 'csv-parse';
import * as mammoth from 'mammoth';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas } from '@napi-rs/canvas';

export type ExtractionStatus = 'readable' | 'unreadable' | 'unsupported';
export type ExtractionMethod = 'native_text' | 'ocr' | 'manual_only' | 'not_processed';

export interface ExtractedTextPage {
  pageNumber: number | null;
  sourceUnit: 'page' | 'row' | 'document';
  text: string;
}

export interface ExtractionResult {
  status: ExtractionStatus;
  method: ExtractionMethod;
  syntheticSuggestion: true;
  pages: ExtractedTextPage[];
  errorCode?: string;
}

export interface ExtractionInput {
  filePath: string;
  fileName: string;
  mediaType: string;
}

export interface ExtractionLimits {
  maxFileBytes: number;
  maxPdfPages: number;
  maxCsvRows: number;
  maxTextCharacters: number;
  maxRasterPixels: number;
  timeoutMs: number;
}

type CsvRecords = readonly (readonly string[])[];
type CsvParser = (filePath: string, signal: AbortSignal) => Promise<CsvRecords>;
type ImageRecognizer = (image: Buffer, signal: AbortSignal) => Promise<string>;

const defaultLimits: ExtractionLimits = {
  maxFileBytes: 20 * 1024 * 1024,
  maxPdfPages: 100,
  maxCsvRows: 10_000,
  maxTextCharacters: 1_000_000,
  maxRasterPixels: 10_000_000,
  timeoutMs: 30_000,
};

const supportedFormats = new Set(['.csv', '.pdf', '.docx', '.jpg', '.jpeg', '.png']);
const require = createRequire(import.meta.url);
const tesseract = require('tesseract.js') as {
  createWorker: (language: string, oem: number, options: {
    corePath: string;
    langPath: string;
    gzip: boolean;
    cacheMethod: string;
    logger: () => void;
  }) => Promise<{
    recognize: (image: Buffer) => Promise<{ data: { text: string } }>;
    terminate: () => Promise<unknown>;
  }>;
};
const englishData = require('@tesseract.js-data/eng') as { langPath: string };

async function recognizeImageLocally(image: Buffer, signal: AbortSignal): Promise<string> {
  const corePath = dirname(require.resolve('tesseract.js-core'));
  const worker = await tesseract.createWorker('eng', 1, {
    corePath,
    langPath: englishData.langPath,
    gzip: true,
    cacheMethod: 'none',
    logger: () => undefined,
  });
  const terminate = () => { void worker.terminate(); };
  signal.addEventListener('abort', terminate, { once: true });
  try {
    if (signal.aborted) throw new Error('PROCESSING_TIMEOUT');
    const recognized = await worker.recognize(image);
    return recognized.data.text;
  } finally {
    signal.removeEventListener('abort', terminate);
    await worker.terminate();
  }
}

function result(
  status: ExtractionStatus,
  method: ExtractionMethod,
  pages: ExtractedTextPage[] = [],
  errorCode?: string,
): ExtractionResult {
  return { status, method, syntheticSuggestion: true, pages, errorCode };
}

function withinTimeout<T>(operation: Promise<T>, timeoutMs: number, controller: AbortController): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      controller.abort();
      reject(new Error('PROCESSING_TIMEOUT'));
    }, timeoutMs);
    operation.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function parseCsvFile(filePath: string, signal: AbortSignal): Promise<CsvRecords> {
  const parser = createReadStream(filePath, { signal }).pipe(createCsvParser({
    bom: true,
    skip_empty_lines: true,
    relax_column_count: false,
    max_record_size: 64 * 1024,
  }));
  const records: string[][] = [];
  for await (const record of parser) {
    records.push((record as string[]).map((value) => String(value)));
  }
  return records;
}

function csvRowText(row: readonly string[]): string {
  return row.map((value) => value.replace(/\s+/g, ' ').trim()).join(' | ');
}

async function extractCsv(
  filePath: string,
  limits: ExtractionLimits,
  parseCsv: CsvParser,
  controller: AbortController,
): Promise<ExtractionResult> {
  const records = await withinTimeout(parseCsv(filePath, controller.signal), limits.timeoutMs, controller);
  if (records.length > limits.maxCsvRows) return result('unreadable', 'manual_only', [], 'ROW_LIMIT_EXCEEDED');

  const pages: ExtractedTextPage[] = [];
  let totalCharacters = 0;
  for (const [index, record] of records.entries()) {
    const text = csvRowText(record);
    if (totalCharacters + text.length > limits.maxTextCharacters) {
      return result('unreadable', 'manual_only', [], 'TEXT_LIMIT_EXCEEDED');
    }
    totalCharacters += text.length;
    pages.push({ pageNumber: index + 1, sourceUnit: 'row', text });
  }
  return result('readable', 'native_text', pages);
}

async function extractPdf(
  filePath: string,
  limits: ExtractionLimits,
  controller: AbortController,
  recognizeImage: ImageRecognizer,
): Promise<ExtractionResult> {
  const data = await fs.readFile(filePath);
  if (data.length > limits.maxFileBytes) return result('unreadable', 'manual_only', [], 'FILE_TOO_LARGE');
  const loadingTask = getDocument({
    data: new Uint8Array(data),
    useSystemFonts: false,
    stopAtErrors: true,
    standardFontDataUrl: `${join(process.cwd(), 'node_modules', 'pdfjs-dist', 'standard_fonts')}${sep}`.replace(/\\/g, '/'),
  });
  let document: Awaited<typeof loadingTask.promise> | undefined;
  const deadline = Date.now() + limits.timeoutMs;
  try {
    document = await withinTimeout(loadingTask.promise, Math.max(0, deadline - Date.now()), controller);
    if (document.numPages > limits.maxPdfPages) {
      return result('unreadable', 'manual_only', [], 'PAGE_LIMIT_EXCEEDED');
    }

    const pages: ExtractedTextPage[] = [];
    let totalCharacters = 0;
    let method: ExtractionMethod = 'native_text';
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      if (controller.signal.aborted) return result('unreadable', 'manual_only', [], 'PROCESSING_TIMEOUT');
      const remainingTime = Math.max(0, deadline - Date.now());
      const page = await withinTimeout(document.getPage(pageNumber), remainingTime, controller);
      const content = await withinTimeout(page.getTextContent(), Math.max(0, deadline - Date.now()), controller);
      let text = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .filter(Boolean)
        .join(' ')
        .slice(0, Math.max(0, limits.maxTextCharacters - totalCharacters));
      if (!text.trim()) {
        const viewport = page.getViewport({ scale: 1.5 });
        const width = Math.ceil(viewport.width);
        const height = Math.ceil(viewport.height);
        if (width * height > limits.maxRasterPixels) {
          return result('unreadable', 'manual_only', [], 'RASTER_LIMIT_EXCEEDED');
        }
        const canvas = createCanvas(width, height);
        const context = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
        await withinTimeout(page.render({
          canvas: canvas as unknown as HTMLCanvasElement,
          canvasContext: context,
          viewport,
        }).promise, Math.max(0, deadline - Date.now()), controller);
        try {
          text = await withinTimeout(
            recognizeImage(canvas.toBuffer('image/png'), controller.signal),
            Math.max(0, deadline - Date.now()),
            controller,
          );
        } catch (error) {
          if (error instanceof Error && error.message === 'PROCESSING_TIMEOUT') throw error;
          return result('unreadable', 'manual_only', [], 'OCR_FAILED');
        }
        if (!text.trim()) return result('unreadable', 'manual_only', [], 'OCR_NO_TEXT');
        method = 'ocr';
      }
      text = text.slice(0, Math.max(0, limits.maxTextCharacters - totalCharacters));
      totalCharacters += text.length;
      pages.push({ pageNumber, sourceUnit: 'page', text });
      page.cleanup();
      if (totalCharacters >= limits.maxTextCharacters) break;
    }

    return result('readable', method, pages);
  } finally {
    await loadingTask.destroy();
  }
}

async function extractDocx(filePath: string, limits: ExtractionLimits): Promise<ExtractionResult> {
  const extracted = await mammoth.extractRawText({ path: filePath });
  const text = extracted.value.slice(0, limits.maxTextCharacters).trim();
  if (!text) return result('unreadable', 'manual_only', [], 'NO_TEXT_FOUND');
  return result('readable', 'native_text', [{ pageNumber: null, sourceUnit: 'document', text }]);
}

export function createLocalExtractor(options: {
  limits?: Partial<ExtractionLimits>;
  parseCsv?: CsvParser;
  recognizeImage?: ImageRecognizer;
} = {}) {
  const limits = { ...defaultLimits, ...options.limits };
  const parseCsv = options.parseCsv ?? parseCsvFile;
  const recognizeImage = options.recognizeImage ?? recognizeImageLocally;

  return {
    async extract(input: ExtractionInput): Promise<ExtractionResult> {
      const extension = extname(input.fileName).toLowerCase();
      if (!supportedFormats.has(extension)) {
        return result('unsupported', 'not_processed', [], 'UNSUPPORTED_FORMAT');
      }

      try {
        const fileInfo = await fs.stat(input.filePath);
        if (!fileInfo.isFile()) return result('unreadable', 'manual_only', [], 'NOT_A_REGULAR_FILE');
        if (fileInfo.size > limits.maxFileBytes) return result('unreadable', 'manual_only', [], 'FILE_TOO_LARGE');
        if (basename(input.filePath) !== input.fileName) return result('unreadable', 'manual_only', [], 'INVALID_SOURCE_NAME');

        const controller = new AbortController();
        if (extension === '.csv' && input.mediaType === 'text/csv') {
          return await extractCsv(input.filePath, limits, parseCsv, controller);
        }
        if (extension === '.pdf' && input.mediaType === 'application/pdf') {
          return await extractPdf(input.filePath, limits, controller, recognizeImage);
        }
        if (extension === '.docx' && input.mediaType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
          return await withinTimeout(extractDocx(input.filePath, limits), limits.timeoutMs, controller);
        }
        if (['.jpg', '.jpeg', '.png'].includes(extension)
          && ['image/jpeg', 'image/png'].includes(input.mediaType)) {
          try {
            const image = await fs.readFile(input.filePath);
            const text = await withinTimeout(recognizeImage(image, controller.signal), limits.timeoutMs, controller);
            if (!text.trim()) return result('unreadable', 'manual_only', [], 'OCR_NO_TEXT');
            return result('readable', 'ocr', [{ pageNumber: null, sourceUnit: 'document', text: text.slice(0, limits.maxTextCharacters) }]);
          } catch (error) {
            if (error instanceof Error && error.message === 'PROCESSING_TIMEOUT') {
              return result('unreadable', 'manual_only', [], 'PROCESSING_TIMEOUT');
            }
            return result('unreadable', 'manual_only', [], 'OCR_FAILED');
          }
        }
        return result('unsupported', 'not_processed', [], 'FILE_TYPE_MISMATCH');
      } catch (error) {
        const errorCode = error instanceof Error && error.message === 'PROCESSING_TIMEOUT'
          ? 'PROCESSING_TIMEOUT'
          : 'PARSE_FAILED';
        return result('unreadable', 'manual_only', [], errorCode);
      }
    },
  };
}