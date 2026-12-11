/**
 * Pull plain text out of an uploaded CV, entirely on Levav's server. The file
 * itself is never stored and never sent to the AI provider; only redacted
 * text is (see server/lib/ai/kimi.ts).
 */
import { inflateRawSync } from 'node:zlib';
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

/** A CV is a few pages; more is not a CV and costs time to parse. */
export const CV_MAX_PDF_PAGES = 15;
/** Hard cap on the inflated size of word/document.xml, enforced by zlib itself. */
const DOCX_MAX_XML_BYTES = 8 * 1024 * 1024;

/**
 * Read word/document.xml out of a .docx without a zip library. The sizes a
 * zip declares can be forged, so they are not trusted: inflation stops at
 * DOCX_MAX_XML_BYTES whatever the file claims (zlib maxOutputLength).
 */
function docxDocumentXml(bytes: Uint8Array): string {
  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new CvTextError('UNREADABLE');
  const entries = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < entries && n < 4000; n += 1) {
    if (offset + 46 > buf.length || buf.readUInt32LE(offset) !== 0x02014b50) throw new CvTextError('UNREADABLE');
    const method = buf.readUInt16LE(offset + 10);
    const compressedSize = buf.readUInt32LE(offset + 20);
    const nameLength = buf.readUInt16LE(offset + 28);
    const extraLength = buf.readUInt16LE(offset + 30);
    const commentLength = buf.readUInt16LE(offset + 32);
    const localOffset = buf.readUInt32LE(offset + 42);
    const name = buf.toString('utf8', offset + 46, offset + 46 + nameLength);
    if (name === 'word/document.xml') {
      if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) throw new CvTextError('UNREADABLE');
      const start = localOffset + 30 + buf.readUInt16LE(localOffset + 26) + buf.readUInt16LE(localOffset + 28);
      const end = start + compressedSize;
      if (compressedSize === 0xffffffff || end > buf.length) throw new CvTextError('UNREADABLE');
      const data = buf.subarray(start, end);
      if (method === 0) {
        if (data.length > DOCX_MAX_XML_BYTES) throw new CvTextError('TOO_LARGE');
        return data.toString('utf8');
      }
      if (method !== 8) throw new CvTextError('UNREADABLE');
      try {
        return inflateRawSync(data, { maxOutputLength: DOCX_MAX_XML_BYTES }).toString('utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE') throw new CvTextError('TOO_LARGE');
        throw new CvTextError('UNREADABLE');
      }
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  throw new CvTextError('UNREADABLE');
}

const XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const decodeEntities = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, code: string) => {
    if (code[0] === '#') {
      const n = code[1]?.toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    }
    return XML_ENTITIES[code] ?? m;
  });

/** Text of a WordprocessingML body: text runs, tabs, line breaks and paragraph ends, in order. */
function docxText(xml: string): string {
  const parts: string[] = [];
  const token = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\b[^>]*\/>|<w:(?:br|cr)\b[^>]*\/>|<\/w:p>/g;
  for (const match of xml.matchAll(token)) {
    if (match[1] !== undefined) parts.push(decodeEntities(match[1]));
    else if (match[0].startsWith('<w:tab')) parts.push('\t');
    else parts.push('\n');
  }
  return parts.join('');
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
      text = docxText(docxDocumentXml(bytes));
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
