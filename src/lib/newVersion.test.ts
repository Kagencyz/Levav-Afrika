import { expect, it, vi } from 'vitest';
import { entryOf, newerVersion } from './newVersion';

const page = (name: string) => `<script type="module" crossorigin src="/assets/index-${name}.js"></script>`;
const serve = (html: string, status = 200) => vi.fn(async () => new Response(html, { status })) as unknown as typeof fetch;

it('notices a newer version, and only then', async () => {
  const running = entryOf(page('AAA_1-x'))!;
  expect(running).toBe('/assets/index-AAA_1-x.js');
  expect(await newerVersion(running, serve(page('BBB')))).toBe('/assets/index-BBB.js');
  expect(await newerVersion(running, serve(page('AAA_1-x')))).toBeNull();
  expect(await newerVersion(running, serve('an error page'))).toBeNull();
  expect(await newerVersion(running, serve(page('BBB'), 500))).toBeNull();
  expect(await newerVersion(null, serve(page('BBB')))).toBeNull();
  expect(await newerVersion(running, vi.fn(async () => { throw new TypeError('offline'); }) as unknown as typeof fetch)).toBeNull();
});
