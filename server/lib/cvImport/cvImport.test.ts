import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { CvTextError, extractCvText } from './extractText';
import { aiCvSchema, toDraft } from './draft';

const fixture = (name: string) => new Uint8Array(readFileSync(resolve(__dirname, '__fixtures__', name)));

describe('extractCvText', () => {
  it('reads text from a PDF', async () => {
    const text = await extractCvText(fixture('cv.pdf'), 'application/pdf');
    expect(text).toContain('Kansanshi Mining PLC');
    expect(text).toContain('PLC troubleshooting');
  });

  it('reads text from a Word document', async () => {
    const text = await extractCvText(fixture('cv.docx'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    expect(text).toContain('Northern Technical College');
  });

  it('says a scanned PDF has no text instead of guessing', async () => {
    await expect(extractCvText(fixture('scanned.pdf'), 'application/pdf')).rejects.toMatchObject({ code: 'NO_TEXT' });
  });

  it('rejects a file whose contents do not match its declared type', async () => {
    await expect(extractCvText(fixture('cv.docx'), 'application/pdf')).rejects.toBeInstanceOf(CvTextError);
    await expect(extractCvText(fixture('cv.pdf'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'))
      .rejects.toMatchObject({ code: 'WRONG_TYPE' });
  });

  it('rejects files over the size limit', async () => {
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set([0x25, 0x50, 0x44, 0x46]);
    await expect(extractCvText(big, 'application/pdf')).rejects.toMatchObject({ code: 'TOO_LARGE' });
  });
});

describe('toDraft', () => {
  const ai = aiCvSchema.parse({
    headline: 'Electrician, industrial wiring',
    summary: 'I maintain motor control circuits.',
    skills: ['PLC troubleshooting', 'plc troubleshooting', ' Fault finding ', ''],
    province: 'north western',
    town: 'Solwezi',
    seniority: 'Mid',
    languages: ['english', 'Bemba', 'Klingon'],
    experience: [
      { title: 'Electrical Technician', organisation: 'Kansanshi Mining PLC', startYear: '2019', endYear: null, isCurrent: true, description: 'Maintained PLC panels.' },
      { title: 'Apprentice', organisation: 'CEC', startYear: 2019, endYear: 2016, isCurrent: false },
      { title: 'X', organisation: 'Too short title' },
      { title: 'Time traveller', organisation: 'Future Ltd', startYear: 2099 },
    ],
    education: [{ institution: 'NORTEC', qualification: 'Craft Certificate', startYear: 2014, endYear: '2016' }],
  });
  const draft = toDraft(ai, 2026);

  it('maps free text onto Levav lists and drops anything that does not fit', () => {
    expect(draft.province).toBe('North-Western');
    expect(draft.seniority).toBe('mid');
    expect(draft.languages).toEqual(['English', 'Bemba']);
    expect(draft.skills).toEqual(['PLC troubleshooting', 'Fault finding']);
  });

  it('keeps entries with sane years and blanks years that cannot be right', () => {
    expect(draft.experience).toHaveLength(3);
    expect(draft.experience[0]).toMatchObject({ startYear: 2019, endYear: null, isCurrent: true });
    expect(draft.experience[1]).toMatchObject({ startYear: 2019, endYear: null });
    expect(draft.experience[2]).toMatchObject({ title: 'Time traveller', startYear: null });
    expect(draft.education[0]).toMatchObject({ startYear: 2014, endYear: 2016, fieldOfStudy: null });
  });
});

describe('extractCvText limits', () => {
  it('refuses a Word file that would inflate past the limit, without inflating it', async () => {
    const started = Date.now();
    await expect(extractCvText(fixture('bomb.docx'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'))
      .rejects.toMatchObject({ code: 'TOO_LARGE' });
    expect(Date.now() - started).toBeLessThan(500);
  });
});

/** A .docx whose document.xml inflates to `realBytes` while the zip claims 5,000. */
function forgedDocx(realBytes: number): Uint8Array {
  const name = Buffer.from('word/document.xml');
  const data = deflateRawSync(Buffer.alloc(realBytes, 0x20), { level: 9 });
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8);
  local.writeUInt32LE(data.length, 18); local.writeUInt32LE(5000, 22); local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20); central.writeUInt32LE(5000, 24); central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(0, 42);
  const cdOffset = local.length + name.length + data.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length + name.length, 12); eocd.writeUInt32LE(cdOffset, 16);
  return new Uint8Array(Buffer.concat([local, name, data, central, name, eocd]));
}

describe('extractCvText ignores forged zip sizes', () => {
  it('stops inflating at the cap even when the zip lies about the size', async () => {
    const docx = forgedDocx(200 * 1024 * 1024);
    expect(docx.byteLength).toBeLessThan(2 * 1024 * 1024);
    const before = process.memoryUsage().rss;
    await expect(extractCvText(docx, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'))
      .rejects.toMatchObject({ code: 'TOO_LARGE' });
    expect(process.memoryUsage().rss - before).toBeLessThan(100 * 1024 * 1024);
  });
});
