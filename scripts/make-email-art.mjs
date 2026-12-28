// Draws the two pictures in Levav's emails (PDR-0062). Mail apps need plain PNG and JPEG at fixed addresses.
// Run after changing the logo or the cover: node scripts/make-email-art.mjs
import { readFileSync } from 'node:fs';
import sharp from 'sharp';

const logo = readFileSync('src/components/brand/LevavLogo.tsx', 'utf8');
const path = (name) => logo.match(new RegExp(`const ${name} =\\s*"([^"]+)"`))[1];
const PAPER = '#F3EFE7';
const MALACHITE = '#0E5A47';

await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1819 529" width="440" height="128" fill="${PAPER}" fill-rule="evenodd"><path d="${path('MARK')}"/><path transform="translate(0 58)" d="${path('WORDMARK')}"/></svg>`))
  .png({ compressionLevel: 9 }).toFile('public/email/levav-logo.png');

// The site's own panel shape: two wide corners, two small ones, on the green the email uses around it.
const [w, h, wide, small] = [1104, 600, 150, 32];
const shape = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><path fill="#fff" d="M${small} 0H${w - wide}A${wide} ${wide} 0 0 1 ${w} ${wide}V${h - small}A${small} ${small} 0 0 1 ${w - small} ${h}H${wide}A${wide} ${wide} 0 0 1 0 ${h - wide}V${small}A${small} ${small} 0 0 1 ${small} 0Z"/></svg>`;
const photo = await sharp('src/assets/people/phone-desk-1200.webp').resize(w, Math.round(w * 2 / 3)).extract({ left: 0, top: 40, width: w, height: h }).composite([{ input: Buffer.from(shape), blend: 'dest-in' }]).png().toBuffer();
await sharp(photo).flatten({ background: MALACHITE }).jpeg({ quality: 80, mozjpeg: true }).toFile('public/email/cover.jpg');
