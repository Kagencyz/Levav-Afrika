/**
 * Pull plain text out of an uploaded CV, entirely on Levav's server. The file
 * itself is never stored and never sent to the AI provider; only redacted
 * text is (see server/lib/ai/kimi.ts).
 */
export const CV_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
] as const;
export type CvMimeType = (typeof CV_MIME_TYPES)[number];

export const CV_MAX_BYTES = 2 * 1024 * 1024;
/** Enough for a long CV; keeps every AI call small and predictable in cost. */
export const CV_MAX_CHARS = 24_000;

export class CvTextError extends Error {
  constructor(readonly code: 'TOO_LARGE' | 'WRONG_TYPE' | 'NO_TEXT' | 'UNREADABLE') {
    super(code);
    this.name = 'CvTextError';
  }
}

/** Word files are zip archives. Read the sizes from the zip's own directory, without inflating anything. */
const DOCX_MAX_ENTRY_BYTES = 10 * 1024 * 1024;
const DOCX_MAX_TOTAL_BYTES = 30 * 1024 * 1024;
const DOCX_MAX_ENTRIES = 2000;
/** A CV is a few pages; more is not a CV and costs time to parse. */
export const CV_MAX_PDF_PAGES = 15;

function zipWithinLimits(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // End-of-central-directory record: at most 22 + 65535 bytes from the end.
  let eocd = -1;
  for (let i = bytes.byteLength - 22; i >= Math.max(0, bytes.byteLength - 22 - 65535); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return false;
  const entries = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  if (entries === 0xffff || offset === 0xffffffff || entries > DOCX_MAX_ENTRIES) return false; // ZIP64 or absurd
  let total = 0;
  for (let n = 0; n < entries; n += 1) {
    if (offset + 46 > bytes.byteLength || view.getUint32(offset, true) !== 0x02014b50) return false;
    const uncompressed = view.getUint32(offset + 24, true);
    if (uncompressed === 0xffffffff || uncompressed > DOCX_MAX_ENTRY_BYTES) return false;
    total += uncompressed;
    if (total > DOCX_MAX_TOTAL_BYTES) return false;
    offset += 46 + view.getUint16(offset + 28, true) + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
  }
  return true;
}

function looksLike(bytes: Uint8Array, mime: CvMimeType) {
  if (mime === 'application/pdf') return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
  if (mime === 'text/plain') return !bytes.subarray(0, 512).includes(0);
  return bytes[0] === 0x50 && bytes[1] === 0x4b; // PK (zip container)
}

export async function extractCvText(bytes: Uint8Array, mime: CvMimeType): Promise<string> {
  if (bytes.byteLength > CV_MAX_BYTES) throw new CvTextError('TOO_LARGE');
  if (!looksLike(bytes, mime)) throw new CvTextError('WRONG_TYPE');

  let text: string;
  try {
    if (mime === 'application/pdf') {
      const { getDocumentProxy } = await import('unpdf');
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      const pages: string[] = [];
      for (let n = 1; n <= Math.min(pdf.numPages, CV_MAX_PDF_PAGES); n += 1) {
        const content = await (await pdf.getPage(n)).getTextContent();
        pages.push(content.items.map((item) => ('str' in item ? `${item.str}${item.hasEOL ? '\n' : ' '}` : '')).join(''));
      }
      text = pages.join('\n');
    } else if (mime === 'text/plain') {
      text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    } else {
      // Refuse zip bombs before inflating a single byte.
      if (!zipWithinLimits(bytes)) throw new CvTextError('TOO_LARGE');
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
      text = result.value;
    }
  } catch (error) {
    if (error instanceof CvTextError) throw error;
    throw new CvTextError('UNREADABLE');
  }

  const cleaned = text.replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  // A scanned PDF has no text layer; say so rather than guess.
  if (cleaned.replace(/\s/g, '').length < 120) throw new CvTextError('NO_TEXT');
  return cleaned.slice(0, CV_MAX_CHARS);
}
