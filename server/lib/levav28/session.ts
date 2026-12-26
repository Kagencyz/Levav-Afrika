// Runs database work for one verified person. The user id is set for this transaction only, so the
// row-level policies (migration 0022) allow that person's rows and nothing else. The id must come from
// the verified session (the route's ctx.user), never from a request body.
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import type { db as connectedDb } from '../../../db/connection.js';

type Db = typeof connectedDb;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export async function withVerifiedUser<T>(db: Db, verifiedUserId: string, work: (tx: Tx) => Promise<T>): Promise<T> {
  const userId = z.string().uuid().parse(verifiedUserId);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    return work(tx);
  });
}
