import { waitUntil } from '@vercel/functions';
import { processEvents } from './pipeline.js';

/**
 * Drains the outbox after the response has been sent (Evidence Graph §8
 * rule 5: never inline). On Vercel, waitUntil keeps the function alive until
 * the promise settles; elsewhere the promise simply runs in the process.
 */
export function scheduleDrain(subjectUserId?: string) {
  const work = processEvents(25, undefined, { subjectUserId }).catch((error) => {
    console.error(JSON.stringify({ msg: 'evidence.drain.failed', error: String(error?.message ?? error) }));
  });
  waitUntil(work);
  return work;
}
