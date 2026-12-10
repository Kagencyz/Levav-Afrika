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
      const { extractText } = await import('unpdf');
      const result = await extractText(new Uint8Array(bytes), { mergePages: true });
      text = Array.isArray(result.text) ? result.text.join('\n') : result.text;
    } else if (mime === 'text/plain') {
      text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    } else {
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
      text = result.value;
    }
  } catch {
    throw new CvTextError('UNREADABLE');
  }

  const cleaned = text.replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  // A scanned PDF has no text layer; say so rather than guess.
  if (cleaned.replace(/\s/g, '').length < 120) throw new CvTextError('NO_TEXT');
  return cleaned.slice(0, CV_MAX_CHARS);
}
