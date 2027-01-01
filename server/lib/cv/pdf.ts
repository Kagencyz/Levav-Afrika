/**
 * The member's CV and cover letter as A4 PDFs, drawn by the server so that a sent application only ever carries a
 * CV made from their own profile (PDR-0052). Real text in reading order, so hiring software can read it. Both are
 * set on the same paper (PDR-0070).
 * The same details and date always give the same bytes, which lets a retry repeat exactly the same email.
 */
import { readFileSync } from 'node:fs';
import { word } from './words.js';
import type { CvDetails } from './cvData.js';

const INK = '#14120F';
const SOFT = '#4B4740';
const COPPER = '#8A4316';
const RULE = '#A8541F';
const MARGIN = 48;
/** The column that carries section names. */
const SIDE = 122;

// Written out in full so the deployment finds and carries each file.
const font = { regular: () => readFileSync(new URL('../../assets/fonts/Inter-Regular.ttf', import.meta.url)), strong: () => readFileSync(new URL('../../assets/fonts/Inter-SemiBold.ttf', import.meta.url)), display: () => readFileSync(new URL('../../assets/fonts/InterTight-SemiBold.ttf', import.meta.url)) };

/** A full stop after one of these does not end a sentence. */
const SHORT = /(?:^|\s|\()(?:dr|mr|mrs|ms|st|no|prof|rev|ltd|co|inc|etc|vs|eng|hon|jr|sr|fr|sgt|approx|dept|[A-Z]|(?:[A-Z]{1,3}\.)+[A-Z]{1,3})\.$/i;
/** One sentence or line per entry. src/lib/letterWords.ts does the same, and its test holds the two together. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split('\n')) {
    let held = '';
    for (const piece of line.split(/([.!?]\s+)(?=[A-Z])/)) {
      held += piece;
      if (/[.!?]\s+$/.test(piece) && !SHORT.test(held.trim())) { out.push(held.trim()); held = ''; }
    }
    if (held.trim()) out.push(held.trim());
  }
  return out.filter(Boolean);
}

/** "Bachelor of Business, Business" says it twice. Whole words only: "IT" is not in "Hospitality". */
export function studied(qualification: string, field: string | null | undefined): string {
  if (!field?.trim()) return qualification;
  const words = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  return words(qualification).includes(words(field)) ? qualification : `${qualification}, ${field}`;
}
const lines = (text: string | null) => sentences(text ?? '').map((line) => line.replace(/^\s*[-•*·]\s*/, '').trim()).filter(Boolean);

function years(start: number | null, end: number | null, current = false): string {
  if (current) return `${start ?? ''} – ${word('cv.present')}`;
  if (start && end && start !== end) return `${start} – ${end}`;
  return String(end ?? start ?? '');
}

/** The copper seal from the site, drawn as vectors: rosette rim, malachite face, white tick. */
function seal(doc: PDFKit.PDFDocument, x: number, y: number, size: number) {
  const point = (radius: number, angle: number) => `${(50 + radius * Math.cos(angle)).toFixed(2)} ${(50 + radius * Math.sin(angle)).toFixed(2)}`;
  const step = (2 * Math.PI) / 20;
  let rim = `M${point(44, -step / 2)}`;
  for (let i = 0; i < 20; i += 1) rim += `Q${point(51.5, i * step)} ${point(44, (i + 0.5) * step)}`;
  const copper = doc.linearGradient(10, 0, 90, 100).stop(0, '#F3C59E').stop(0.28, '#C8713A').stop(0.52, '#8A4316').stop(0.74, '#D98A50').stop(1, '#7A3A12');
  doc.save().translate(x, y).scale(size / 100);
  doc.path(`${rim}Z`).fill(copper);
  doc.circle(50, 50, 36).fill('#0E5A47');
  doc.path('M33.5 51.5 45 63 67.5 38.5').lineWidth(9).lineCap('round').lineJoin('round').stroke('#FFFFFF');
  doc.restore();
}

/** The CV font has no emoji, tabs or control characters; they would print as empty boxes. A word with no end is given places to break. */
const printable = <T,>(value: T): T => {
  if (typeof value === 'string') return value.replace(/\r\n?/g, '\n').replace(/[\t\u000b\u000c\u0085\u00a0\u2028\u2029]/g, ' ').replace(/[\p{Emoji_Presentation}\p{Cf}\uFE0F]|[^\P{Cc}\n]/gu, '').replace(/ {2,}/g, ' ').replace(/\S{400}(?=\S)/gu, '$& ') as T;
  if (Array.isArray(value)) return value.map(printable) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, printable(item)])) as T;
  return value;
};

type Doc = PDFKit.PDFDocument;
/** Who the paper is from: the same head on the CV and the letter, so they arrive as one set. */
type Sender = Pick<CvDetails, 'name' | 'headline' | 'location' | 'phone' | 'email' | 'checked'>;

/** A sheet of the member's paper: fonts, margins and the copper edge. Everything drawn on it is `printable`. */
async function paper(title: string, author: string, madeAt: Date): Promise<{ doc: Doc; finish: () => Promise<Buffer> }> {
  // Loaded on first use, so a fault in the PDF library can never take down the rest of the API.
  const { default: PDFDocument } = await import('pdfkit');
  const doc = new PDFDocument({
    size: 'A4', bufferPages: true, font: null as unknown as string, lang: 'en-ZM',
    margins: { top: MARGIN + 10, bottom: MARGIN + 14, left: MARGIN, right: MARGIN },
    info: { Title: title, Author: author, Creator: 'Levav', Producer: 'Levav', CreationDate: madeAt, ModDate: madeAt },
  });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => { doc.on('data', (chunk: Buffer) => chunks.push(chunk)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
  doc.registerFont('regular', font.regular());
  doc.registerFont('strong', font.strong());
  doc.registerFont('display', font.display());
  const finish = () => {
    const { count } = doc.bufferedPageRange();
    for (let page = 0; page < count; page += 1) {
      doc.switchToPage(page);
      // The copper edge, lit the way the site's buttons are.
      const edge = doc.linearGradient(0, 0, doc.page.width, 0).stop(0, '#7A3A12').stop(0.3, '#C8713A').stop(0.46, '#F3C59E').stop(0.6, '#B8632C').stop(1, '#7A3A12');
      doc.rect(0, 0, doc.page.width, page === 0 ? 7 : 3).fill(edge);
      if (count === 1) continue;
      // Writing below the margin would otherwise start a new page.
      doc.page.margins.bottom = 0;
      doc.font('regular').fontSize(8).fillColor(SOFT);
      doc.text(author, MARGIN, doc.page.height - 34, { width: 300, lineBreak: false });
      doc.text(`${page + 1} / ${count}`, doc.page.width - MARGIN - 60, doc.page.height - 34, { width: 60, align: 'right', lineBreak: false });
    }
    doc.end();
    return finished;
  };
  return { doc, finish };
}

/** Name, work, ways to reach them, and the Levav ID for a checked profile. Leaves the pen under the rule. */
function head(doc: Doc, who: Sender) {
  const width = doc.page.width - MARGIN * 2;
  const idWidth = who.checked ? 128 : 0;
  const top = MARGIN + 2;
  let size = 34;
  // A long name steps down in size before it breaks.
  while (size > 24 && doc.font('display').fontSize(size).widthOfString(who.name, { characterSpacing: -size * 0.028 }) > width - idWidth) size -= 1;
  doc.font('display').fontSize(size).fillColor(INK).text(who.name, MARGIN, top, { width: width - idWidth, characterSpacing: -size * 0.028, lineGap: -2 });
  if (who.headline) doc.moveDown(0.1).font('strong').fontSize(12).fillColor(COPPER).text(who.headline, MARGIN, doc.y, { width: width - idWidth });
  let low = doc.y;
  if (who.checked) {
    seal(doc, MARGIN + width - 40, top + 3, 40);
    doc.font('strong').fontSize(9.5).fillColor('#0E5A47').text(word('cv.levavId'), MARGIN + width - idWidth, top + 11, { width: idWidth - 48, align: 'right' });
    doc.font('regular').fontSize(8).fillColor(SOFT).text(word('id.card.checked'), MARGIN + width - idWidth, doc.y + 1, { width: idWidth - 48, align: 'right' });
    low = Math.max(low, top + 46);
  }
  doc.y = low + 12;
  doc.moveTo(MARGIN, doc.y).lineTo(MARGIN + width, doc.y).lineWidth(0.9).strokeColor(INK).stroke();
  const contact = [who.location, who.phone, who.email].filter(Boolean).join('   |   ');
  doc.font('regular').fontSize(9.5).fillColor(INK).text(contact, MARGIN, doc.y + 8, { width });
}

export async function cvPdf(details: CvDetails, madeAt: Date): Promise<Buffer> {
  const cv = printable(details);
  const { doc, finish } = await paper(`${cv.name} CV`, cv.name, madeAt);
  const width = doc.page.width - MARGIN * 2;
  const left = MARGIN + SIDE;
  const column = width - SIDE;
  const bottom = () => doc.page.height - doc.page.margins.bottom;
  const room = (height: number) => { if (doc.y + height > bottom()) doc.addPage(); };

  head(doc, cv);

  /** The section's name stands in the side column, beside a hairline that runs the full width. */
  const section = (name: string, least: number) => {
    doc.y += 16;
    room(least + 20);
    const top = doc.y;
    doc.moveTo(MARGIN, top).lineTo(MARGIN + width, top).lineWidth(0.5).strokeColor('#D9D2C5').stroke();
    doc.font('display').fontSize(11.5).fillColor(COPPER).text(name, MARGIN, top + 11, { width: SIDE - 16 });
    doc.y = top + 11;
  };
  /** What it was, when, and where. */
  const entry = (title: string, place: string, when: string) => {
    const top = doc.y;
    const side = 92;
    doc.font('strong').fontSize(11).fillColor(INK).text(title, left, top, { width: column - side - 8, lineGap: 1 });
    const under = doc.y;
    doc.font('regular').fontSize(9.5).fillColor(SOFT).text(when, left + column - side, top + 1, { width: side, align: 'right' });
    doc.font('regular').fontSize(10).fillColor(SOFT).text(place, left, under + 1, { width: column, lineGap: 1 });
  };

  if (cv.summary) {
    section(word('cv.section.summary'), 40);
    doc.font('regular').fontSize(11).fillColor(INK).text(cv.summary, left, doc.y, { width: column, lineGap: 3.5 });
  }
  if (cv.experience.length) {
    section(word('cv.section.experience'), 60);
    cv.experience.forEach((job, index) => {
      if (index) doc.y += 13;
      room(54);
      entry(job.title, job.organisationName, years(job.startYear, job.endYear, job.isCurrent));
      doc.y += 3;
      for (const line of lines(job.description)) {
        doc.font('regular').fontSize(10);
        // A line stays whole on one page unless it is longer than a page.
        const height = doc.heightOfString(line, { width: column - 14, lineGap: 2.5 }) + 4;
        room(height < 400 ? height : 16);
        const top = doc.y + 2;
        doc.fillColor(RULE).text('•', left, top, { width: 10 });
        doc.fillColor(INK).text(line, left + 14, top, { width: column - 14, lineGap: 2.5 });
      }
    });
  }
  if (cv.education.length) {
    section(word('cv.section.education'), 40);
    cv.education.forEach((item, index) => {
      if (index) doc.y += 9;
      room(34);
      entry(studied(item.qualification, item.fieldOfStudy), item.institution, years(item.startYear, item.endYear));
      if (item.certificateSeen) doc.font('regular').fontSize(8.5).fillColor('#0E5A47').text(word('cert.seen.cv'), left, doc.y + 1, { width: column });
    });
  }
  if (cv.skills.length) {
    section(word('cv.section.skills'), 34);
    const half = (column - 24) / 2;
    // Written left to right, so software reads them in the member's own order.
    for (let i = 0; i < cv.skills.length; i += 2) {
      const pair = cv.skills.slice(i, i + 2);
      doc.font('regular').fontSize(10);
      const height = Math.max(...pair.map((skill) => doc.heightOfString(skill, { width: half })));
      room(height + 5);
      const top = doc.y;
      pair.forEach((skill, side) => doc.fillColor(INK).text(skill, left + side * (half + 24), top, { width: half }));
      doc.y = top + height + 5;
    }
    doc.y -= 5;
  }
  if (cv.languages.length) {
    section(word('cv.section.languages'), 20);
    doc.font('regular').fontSize(10).fillColor(INK).text(cv.languages.join(', '), left, doc.y, { width: column, lineGap: 2.5 });
  }
  // The note on the seal stays with this section, so it never stands alone on a page.
  section(word('cv.section.references'), cv.checked ? 70 : 16);
  doc.font('regular').fontSize(10).fillColor(INK).text(word('cv.references'), left, doc.y, { width: column });
  if (cv.checked) {
    // What the seal means, and what it does not, on the same paper as the seal.
    doc.y += 22;
    room(24);
    doc.font('regular').fontSize(8).fillColor(SOFT).text(word('id.card.checked.help'), MARGIN, doc.y, { width, lineGap: 1.5 });
  }
  return finish();
}

/** The letter's first lines repeat the name and contacts. On paper the head already carries them, so they go, but only when they are exactly that. */
export function letterBody(letter: string, who: Sender): string[] {
  const parts = letter.replace(/\r\n?/g, '\n').trim().split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);
  const own = new Set([who.name, who.location, who.phone, who.email].filter(Boolean).map((line) => line!.trim().toLowerCase()));
  const first = parts[0]?.split('\n').map((line) => line.trim().toLowerCase()) ?? [];
  return first[0] === who.name.trim().toLowerCase() && first.every((line) => own.has(line)) && parts.length > 1 ? parts.slice(1) : parts;
}

/** The cover letter on the same paper as the CV. It keeps to one page for as long as the type stays easy to read. */
export async function letterPdf(text: string, details: Sender, madeAt: Date): Promise<Buffer> {
  const who = printable(details);
  const { doc, finish } = await paper(`${who.name} cover letter`, who.name, madeAt);
  head(doc, who);
  const parts = letterBody(printable(text), who);
  const width = doc.page.width - MARGIN * 2;
  doc.y += 26;
  const space = doc.page.height - doc.page.margins.bottom - doc.y;
  const sizes = [11, 10.5, 10];
  const gap = (size: number) => size * 0.95;
  const tall = (text: string, size: number) => doc.font('regular').fontSize(size).heightOfString(text, { width, lineGap: size * 0.42 });
  // The name under "Yours faithfully," is set like the name at the top.
  const ending = parts.at(-1)?.split('\n') ?? [];
  const signed = ending.length > 1 && ending.at(-1)!.trim() === who.name;
  // Only the short lines just above the name belong to it. A letter typed with no blank lines is otherwise all "ending".
  let from = ending.length - 1;
  while (signed && from > 0 && ending.length - 1 - from < 2 && ending[from - 1]!.length <= 60) from -= 1;
  const closing = ending.slice(from, -1).join('\n');
  const paragraphs = signed ? [...parts.slice(0, -1), ...(from > 0 ? [ending.slice(0, from).join('\n')] : [])] : parts;
  const signature = (size: number) => (signed ? gap(size) + (closing ? tall(closing, size) : 0) + 26 : 0);
  const height = (size: number) => paragraphs.reduce((sum, part, i) => sum + tall(part, size) + (i ? gap(size) : 0), 0) + signature(size);
  const fits = sizes.find((option) => height(option) <= space);
  const size = fits ?? 10.5;
  // On two pages a very tall last paragraph gives up its last sentences, so some of the letter goes over with the name.
  const tail = signed && !fits ? paragraphs.at(-1) : undefined;
  if (tail && tall(tail, size) >= 320) {
    const cut = Math.max(tail.lastIndexOf('. ', tail.length - 160), tail.lastIndexOf('\n', tail.length - 160));
    if (cut > 0) paragraphs.splice(-1, 1, tail.slice(0, cut + 1).trimEnd(), tail.slice(cut + 1).trimStart());
  }
  const low = () => doc.page.height - doc.page.margins.bottom;
  const write = (text: string) => doc.font('regular').fontSize(size).fillColor(INK).text(text, MARGIN, doc.y, { width, lineGap: size * 0.42 });
  paragraphs.forEach((part, index) => {
    if (index) doc.y += gap(size);
    // On a two-page letter the last paragraph goes over with the signature, which never stands alone.
    const own = tall(part, size);
    if (signed && index === paragraphs.length - 1 && own < 320 && doc.y + own + signature(size) > low()) doc.addPage();
    write(part);
  });
  if (signed) {
    doc.y += gap(size);
    if (doc.y + signature(size) - gap(size) > low() + 1) doc.addPage();
    if (closing) write(closing);
    doc.font('display').fontSize(15).fillColor(INK).text(who.name, MARGIN, doc.y + 6, { width, characterSpacing: -0.3 });
  }
  return finish();
}

/** "Mutinta-Phiri-CV.pdf": letters, digits and dashes only, so it is safe in a header and on any phone. */
const safeName = (name: string) => name.replace(/[łŁøØđĐ]/g, (letter) => ({ ł: 'l', Ł: 'L', ø: 'o', Ø: 'O', đ: 'd', Đ: 'D' })[letter]!).normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'Levav';
export const cvFileName = (name: string) => `${safeName(name)}-CV.pdf`;
export const letterFileName = (name: string) => `${safeName(name)}-Cover-letter.pdf`;
