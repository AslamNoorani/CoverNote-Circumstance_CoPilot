import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { afterEach, describe, expect, it } from 'vitest';
import { createLocalExtractor } from '../../app/extraction/local-extraction';

const temporaryDirectories: string[] = [];

async function createFixture(fileName: string, content: string | Buffer): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'covernote-extraction-'));
  temporaryDirectories.push(directory);
  const filePath = join(directory, fileName);
  await writeFile(filePath, content);
  return filePath;
}

function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZip(entries: Array<{ name: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name);
    const content = Buffer.from(entry.content);
    const checksum = crc32(content);
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(content.length, 18);
    localHeader.writeUInt32LE(content.length, 22);
    localHeader.writeUInt16LE(name.length, 26);
    localParts.push(localHeader, name, content);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(content.length, 20);
    centralHeader.writeUInt32LE(content.length, 24);
    centralHeader.writeUInt16LE(name.length, 28);
    centralHeader.writeUInt32LE(localOffset, 42);
    centralParts.push(centralHeader, name);
    localOffset += localHeader.length + name.length + content.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(entries.length, 8);
  endRecord.writeUInt16LE(entries.length, 10);
  endRecord.writeUInt32LE(centralDirectory.length, 12);
  endRecord.writeUInt32LE(localOffset, 16);
  return Buffer.concat([...localParts, centralDirectory, endRecord]);
}

function createPdf(text: string): Buffer {
  const escapedText = text.replace(/[()\\]/g, '\\$&');
  const stream = `BT /F1 12 Tf 20 100 Td (${escapedText}) Tj ET\n`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
  ];
  let document = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(document));
    document += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(document);
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) document += `${String(offset).padStart(10, '0')} 00000 n \n`;
  document += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(document);
}

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe('local extraction adapters', () => {
  it('extracts CSV rows deterministically and records row-level source provenance', async () => {
    const filePath = await createFixture(
      'synthetic.csv',
      'Synthetic demo data,annual payroll\nExample Fabrication Ltd.,184000\n',
    );
    const original = await import('node:fs/promises').then(({ readFile }) => readFile(filePath));

    const result = await createLocalExtractor().extract({
      filePath,
      mediaType: 'text/csv',
      fileName: 'synthetic.csv',
    });

    expect(result).toMatchObject({ status: 'readable', method: 'native_text', syntheticSuggestion: true });
    expect(result.pages).toHaveLength(2);
    expect(result.pages[1]).toMatchObject({ pageNumber: 2, sourceUnit: 'row' });
    expect(result.pages[1].text).toContain('Example Fabrication Ltd.');
    expect(result.pages[1].text).toContain('184000');
    expect(await import('node:fs/promises').then(({ readFile }) => readFile(filePath))).toEqual(original);
  });

  it('extracts selectable PDF text with page provenance', async () => {
    const filePath = await createFixture('synthetic.pdf', createPdf('Synthetic demo data Copper Kettle'));

    const result = await createLocalExtractor().extract({
      filePath,
      mediaType: 'application/pdf',
      fileName: 'synthetic.pdf',
    });

    expect(result).toMatchObject({ status: 'readable', method: 'native_text', syntheticSuggestion: true });
    expect(result.pages).toHaveLength(1);
    expect(result.pages[0]).toMatchObject({ pageNumber: 1, sourceUnit: 'page' });
    expect(result.pages[0].text).toContain('Synthetic demo data Copper Kettle');
  });

  it('extracts raw DOCX text as a document-level suggestion', async () => {
    const documentXml = '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Synthetic demo data Copper Kettle</w:t></w:r></w:p></w:body></w:document>';
    const contentTypes = '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
    const relationships = '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
    const filePath = await createFixture('synthetic.docx', createZip([
      { name: '[Content_Types].xml', content: contentTypes },
      { name: '_rels/.rels', content: relationships },
      { name: 'word/document.xml', content: documentXml },
    ]));

    const result = await createLocalExtractor().extract({
      filePath,
      mediaType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      fileName: 'synthetic.docx',
    });

    expect(result).toMatchObject({ status: 'readable', method: 'native_text', syntheticSuggestion: true });
    expect(result.pages).toEqual([
      { pageNumber: null, sourceUnit: 'document', text: 'Synthetic demo data Copper Kettle' },
    ]);
  });

  it('does not treat a scanned-style PDF with no text as readable evidence', async () => {
    const filePath = await createFixture('scanned.pdf', createPdf(''));

    const result = await createLocalExtractor({ recognizeImage: async () => 'Synthetic scanned text' }).extract({
      filePath,
      mediaType: 'application/pdf',
      fileName: 'scanned.pdf',
    });

    expect(result).toMatchObject({
      status: 'readable',
      method: 'ocr',
      syntheticSuggestion: true,
    });
    expect(result.pages).toEqual([
      { pageNumber: 1, sourceUnit: 'page', text: 'Synthetic scanned text' },
    ]);
  });

  it('uses the OCR adapter for an image and records document provenance', async () => {
    const imageBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lJcAAAAASUVORK5CYII=', 'base64');
    const filePath = await createFixture('synthetic.png', imageBytes);
    let receivedImage: Buffer | undefined;

    const result = await createLocalExtractor({
      recognizeImage: async (bytes) => {
        receivedImage = bytes;
        return 'Synthetic image text';
      },
    }).extract({ filePath, mediaType: 'image/png', fileName: 'synthetic.png' });

    expect(receivedImage).toEqual(imageBytes);
    expect(result).toMatchObject({ status: 'readable', method: 'ocr', syntheticSuggestion: true });
    expect(result.pages).toEqual([
      { pageNumber: null, sourceUnit: 'document', text: 'Synthetic image text' },
    ]);
  });

  it('runs the local Tesseract worker with packaged English data and keeps blank images in manual review', async () => {
    const imageBytes = createCanvas(32, 32).toBuffer('image/png');
    const filePath = await createFixture('blank.png', imageBytes);
    const result = await createLocalExtractor({ limits: { timeoutMs: 20_000 } }).extract({
      filePath,
      mediaType: 'image/png',
      fileName: 'blank.png',
    });

    expect(result).toMatchObject({
      status: 'unreadable',
      method: 'manual_only',
      syntheticSuggestion: true,
      errorCode: 'OCR_NO_TEXT',
      pages: [],
    });
  }, 30_000);

  it('returns an OCR failure code when the local recognizer fails', async () => {
    const imageBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lJcAAAAASUVORK5CYII=', 'base64');
    const filePath = await createFixture('failure.png', imageBytes);
    const result = await createLocalExtractor({ recognizeImage: async () => { throw new Error('test adapter failure'); } }).extract({
      filePath,
      mediaType: 'image/png',
      fileName: 'failure.png',
    });

    expect(result).toMatchObject({
      status: 'unreadable',
      method: 'manual_only',
      syntheticSuggestion: true,
      errorCode: 'OCR_FAILED',
      pages: [],
    });
  });

  it('returns an explicit unsupported outcome without inferring evidence', async () => {
    const filePath = await createFixture('unknown.bin', Buffer.from([0, 1, 2, 3]));

    const result = await createLocalExtractor().extract({
      filePath,
      mediaType: 'application/octet-stream',
      fileName: 'unknown.bin',
    });

    expect(result).toMatchObject({
      status: 'unsupported',
      method: 'not_processed',
      syntheticSuggestion: true,
      errorCode: 'UNSUPPORTED_FORMAT',
      pages: [],
    });
  });

  it('marks malformed CSV as unreadable and never returns partial rows', async () => {
    const filePath = await createFixture('malformed.csv', 'Synthetic demo data,"unterminated\n');

    const result = await createLocalExtractor().extract({
      filePath,
      mediaType: 'text/csv',
      fileName: 'malformed.csv',
    });

    expect(result).toMatchObject({
      status: 'unreadable',
      method: 'manual_only',
      syntheticSuggestion: true,
      errorCode: 'PARSE_FAILED',
      pages: [],
    });
  });

  it('rejects a file that exceeds the configured extraction byte cap before parsing', async () => {
    const filePath = await createFixture('large.csv', 'Synthetic demo data,annual payroll\nExample Ltd.,120000\n');

    const result = await createLocalExtractor({ limits: { maxFileBytes: 8 } }).extract({
      filePath,
      mediaType: 'text/csv',
      fileName: 'large.csv',
    });

    expect(result).toMatchObject({
      status: 'unreadable',
      method: 'manual_only',
      syntheticSuggestion: true,
      errorCode: 'FILE_TOO_LARGE',
      pages: [],
    });
  });

  it('rejects CSV output that exceeds the total extracted-text cap without returning partial rows', async () => {
    const filePath = await createFixture('bounded.csv', 'Synthetic demo data,first row\nSynthetic demo data,second row\n');

    const result = await createLocalExtractor({ limits: { maxTextCharacters: 20 } }).extract({
      filePath,
      mediaType: 'text/csv',
      fileName: 'bounded.csv',
    });

    expect(result).toMatchObject({
      status: 'unreadable',
      method: 'manual_only',
      errorCode: 'TEXT_LIMIT_EXCEEDED',
      pages: [],
    });
  });

  it('times out a blocked parser and returns a manual-review state', async () => {
    const filePath = await createFixture('slow.csv', 'Synthetic demo data,annual payroll\nExample Ltd.,120000\n');
    const extractor = createLocalExtractor({
      limits: { timeoutMs: 5 },
      parseCsv: () => new Promise(() => undefined),
    });

    const result = await extractor.extract({
      filePath,
      mediaType: 'text/csv',
      fileName: 'slow.csv',
    });

    expect(result).toMatchObject({
      status: 'unreadable',
      method: 'manual_only',
      syntheticSuggestion: true,
      errorCode: 'PROCESSING_TIMEOUT',
      pages: [],
    });
  });
});