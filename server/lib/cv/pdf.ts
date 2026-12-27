/**
 * The member's CV as an A4 PDF, drawn by the server so that a sent application only ever carries a CV
 * made from their own profile (PDR-0052). Real text, one column, plain headings: hiring software can read it.
 * The same details and date always give the same bytes, which lets a retry repeat exactly the same email.
 */
import { readFileSync } from 'node:fs';
import { word } from './words.js';
import type { CvDetails } from './cvData.js';

const INK = '#14120F';
const SOFT = '#4B4740';
const COPPER = '#8A4316';
const RULE = '#A8541F';
const MARGIN = 54;

// Written out in full so the deployment finds and carries both files.
const font = { regular: () => readFileSync(new URL('../../assets/fonts/Inter-Regular.ttf', import.meta.url)), strong: () => readFileSync(new URL('../../assets/fonts/Inter-SemiBold.ttf', import.meta.url)) };

const lines = (text: string | null) => (text ?? '').split('\n').map((line) => line.replace(/^\s*[-•*·]\s*/, '').trim()).filter(Boolean);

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

/** The CV font has no emoji; they would print as empty boxes. */
const printable = <T,>(value: T): T => {
  if (typeof value === 'string') return value.replace(/[\p{Emoji_Presentation}\p{Cf}\uFE0F]/gu, '').replace(/[ \t]{2,}/g, ' ') as T;
  if (Array.isArray(value)) return value.map(printable) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, printable(item)])) as T;
  return value;
};

export async function cvPdf(details: CvDetails, madeAt: Date): Promise<Buffer> {
  const cv = printable(details);
  // Loaded on first use, so a fault in the PDF library can never take down the rest of the API.
  const { default: PDFDocument } = await import('pdfkit');
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
    font: null as unknown as string,
    lang: 'en-ZM',
    info: { Title: `${cv.name} CV`, Author: cv.name, Creator: 'Levav', Producer: 'Levav', CreationDate: madeAt, ModDate: madeAt },
  });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => { doc.on('data', (chunk: Buffer) => chunks.push(chunk)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
  doc.registerFont('regular', font.regular());
  doc.registerFont('strong', font.strong());

  const width = doc.page.width - MARGIN * 2;
  const bottom = () => doc.page.height - MARGIN;
  const room = (height: number) => { if (doc.y + height > bottom()) doc.addPage(); };
  const body = (text: string, options: PDFKit.Mixins.TextOptions = {}) => doc.font('regular').fontSize(10).fillColor(INK).text(text, MARGIN, doc.y, { width, lineGap: 2.5, ...options });
  const heading = (text: string) => {
    room(60);
    doc.moveDown(1.1).font('strong').fontSize(11).fillColor(COPPER).text(text, MARGIN, doc.y, { width });
    doc.moveDown(0.35);
  };
  /** A bold line with its years set at the right edge. */
  const entry = (strong: string, rest: string, when: string) => {
    const top = doc.y;
    const side = 90;
    doc.font('regular').fontSize(9.5).fillColor(SOFT).text(when, MARGIN + width - side, top + 0.5, { width: side, align: 'right' });
    doc.font('strong').fontSize(10).fillColor(INK).text(strong, MARGIN, top, { width: width - side - 10, continued: Boolean(rest), lineGap: 2 });
    if (rest) doc.font('regular').text(` · ${rest}`);
  };

  doc.font('strong').fontSize(24).fillColor(INK).text(cv.name, MARGIN, MARGIN, { width });
  if (cv.headline) doc.moveDown(0.15).font('strong').fontSize(11).fillColor(COPPER).text(cv.headline, { width });
  const contact = [cv.location, cv.phone, cv.email].filter(Boolean).join('  ·  ');
  doc.moveDown(0.35).font('regular').fontSize(9.5).fillColor(SOFT).text(contact, { width });
  if (cv.checked) {
    const top = doc.y + 9;
    seal(doc, MARGIN, top, 26);
    doc.font('strong').fontSize(9.5).fillColor('#0E5A47').text(`${word('cv.levavId')} · ${word('id.card.checked')}`, MARGIN + 34, top + 1, { width: width - 34 });
    doc.font('regular').fontSize(8).fillColor(SOFT).text(word('id.card.checked.help'), MARGIN + 34, doc.y + 1, { width: width - 34 });
    doc.y = Math.max(doc.y, top + 26);
  }
  doc.moveTo(MARGIN, doc.y + 10).lineTo(MARGIN + width, doc.y + 10).lineWidth(0.8).strokeColor(RULE).stroke();
  doc.y += 8;

  if (cv.summary) { heading(word('cv.section.summary')); body(cv.summary); }
  if (cv.experience.length) {
    heading(word('cv.section.experience'));
    cv.experience.forEach((job, index) => {
      if (index) doc.moveDown(0.7);
      room(48);
      entry(job.title, job.organisationName, years(job.startYear, job.endYear, job.isCurrent));
      for (const line of lines(job.description)) {
        doc.font('regular').fontSize(10);
        // A line stays whole on one page unless it is longer than a page.
        const height = doc.heightOfString(line, { width: width - 16, lineGap: 2 }) + 4;
        room(height < 400 ? height : 16);
        const top = doc.y + 1.5;
        doc.font('regular').fontSize(10).fillColor(INK).text('•', MARGIN + 4, top, { width: 10 });
        doc.text(line, MARGIN + 16, top, { width: width - 16, lineGap: 2 });
      }
    });
  }
  if (cv.education.length) {
    heading(word('cv.section.education'));
    cv.education.forEach((item, index) => {
      if (index) doc.moveDown(0.4);
      room(28);
      entry([item.qualification, item.fieldOfStudy].filter(Boolean).join(', '), item.institution, years(item.startYear, item.endYear));
      if (item.certificateSeen) doc.font('regular').fontSize(8.5).fillColor('#0E5A47').text(word('cert.seen.cv'), MARGIN, doc.y + 1, { width });
    });
  }
  if (cv.skills.length) { heading(word('cv.section.skills')); body(cv.skills.join(', ')); }
  if (cv.languages.length) { heading(word('cv.section.languages')); body(cv.languages.join(', ')); }
  room(30);
  doc.moveDown(1.2).font('regular').fontSize(9).fillColor(SOFT).text(word('cv.references'), MARGIN, doc.y, { width });
  doc.end();
  return finished;
}

/** "Mutinta-Phiri-CV.pdf": letters, digits and dashes only, so it is safe in a header and on any phone. */
export const cvFileName = (name: string) => `${name.replace(/[łŁøØđĐ]/g, (letter) => ({ ł: 'l', Ł: 'L', ø: 'o', Ø: 'O', đ: 'd', Đ: 'D' })[letter]!).normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'Levav'}-CV.pdf`;
