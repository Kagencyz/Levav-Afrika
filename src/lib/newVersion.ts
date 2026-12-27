// An open tab keeps the version it started with. This notices when a newer one has been published.
const ENTRY = /\/assets\/index-[\w-]+\.js/;
export const entryOf = (html: string): string | null => html.match(ENTRY)?.[0] ?? null;

export const runningEntry = (): string | null => {
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]');
  return script ? entryOf(script.src) : null;
};

/** The published version when it is not the one running, else null. Never throws: being offline is normal. */
export async function newerVersion(running: string | null, fetchPage: typeof fetch = fetch): Promise<string | null> {
  if (!running) return null;
  try {
    const response = await fetchPage(`/?v=${Date.now()}`, { cache: 'no-store', headers: { Accept: 'text/html' } });
    const published = response.ok ? entryOf(await response.text()) : null;
    return published && published !== running ? published : null;
  } catch {
    return null;
  }
}

/** Sent when Levav changes text the member has not saved, such as a polished letter, so an update asks first. */
export const EDITED = 'levav:edited';
