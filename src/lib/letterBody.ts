/**
 * A letter's first lines repeat the name and contacts, which the head of the paper already carries. They are left
 * out only when they are exactly that, so nothing the member wrote is ever dropped. The server does the same
 * (server/lib/cv/pdf.ts); letterBody.test.ts holds the two together.
 */
export function letterBody(letter: string, who: { name: string; location?: string | null; phone?: string | null; email?: string | null }): string[] {
  const parts = letter.replace(/\r\n?/g, '\n').trim().split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);
  const own = new Set([who.name, who.location, who.phone, who.email].filter(Boolean).map((line) => line!.trim().toLowerCase()));
  const first = parts[0]?.split('\n').map((line) => line.trim().toLowerCase()) ?? [];
  return first[0] === who.name.trim().toLowerCase() && first.every((line) => own.has(line)) && parts.length > 1 ? parts.slice(1) : parts;
}
