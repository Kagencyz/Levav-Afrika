/** "- text", "-text", "• text" or "1. text". */
const ITEM = /^(?:[-•]\s*(?=[A-Za-z(“"])|[-•]\s+|\d{1,2}[.)]\s+)/;

/** An advert's text: short lines ending in a colon before a list become headings, and list lines real lists. */
export function JobText({ text }: { text: string }) {
  type Block = { kind: 'p' | 'h'; text: string } | { kind: 'ul'; items: string[] };
  const blocks: Block[] = [];
  const rows = text.split('\n').map((row) => row.trim());
  rows.forEach((row, index) => {
    if (!row) return;
    const last = blocks[blocks.length - 1];
    if (ITEM.test(row)) {
      const item = row.replace(ITEM, '');
      if (last?.kind === 'ul') last.items.push(item);
      else blocks.push({ kind: 'ul', items: [item] });
    } else if (row.length <= 60 && row.endsWith(':') && ITEM.test(rows.slice(index + 1).find(Boolean) ?? '')) blocks.push({ kind: 'h', text: row.slice(0, -1) });
    else blocks.push({ kind: 'p', text: row });
  });
  return (
    <div className="mt-3 max-w-prose space-y-3 break-words text-base leading-relaxed text-ink/75">
      {blocks.map((block, index) => block.kind === 'ul'
        ? <ul key={index} className="list-disc space-y-2 pl-5 marker:text-copper">{block.items.map((item, n) => <li key={n}>{item}</li>)}</ul>
        : block.kind === 'h' ? <h3 key={index} className="pt-3 font-semibold text-ink">{block.text}</h3> : <p key={index}>{block.text}</p>)}
    </div>
  );
}
