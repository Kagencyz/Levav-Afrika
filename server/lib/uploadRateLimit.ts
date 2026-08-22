import { sql } from 'drizzle-orm';
import { TRPCError } from '@trpc/server';
import { db } from '../../db/connection.js';

export const MAX_PROFILE_UPLOADS_PER_HOUR = 12;

/**
 * Atomically consumes one shared, per-user upload slot in Postgres. The
 * conflict condition makes the limit durable across serverless instances and
 * prevents concurrent requests from exceeding the allowance.
 */
export async function consumeProfileUpload(userId: string) {
  const result = await db.execute<{ allowed: boolean }>(sql`
    INSERT INTO profile_upload_limits (user_id, window_started_at, upload_count)
    VALUES (${userId}::uuid, now(), 1)
    ON CONFLICT (user_id) DO UPDATE SET
      upload_count = CASE
        WHEN profile_upload_limits.window_started_at <= now() - interval '1 hour' THEN 1
        ELSE profile_upload_limits.upload_count + 1
      END,
      window_started_at = CASE
        WHEN profile_upload_limits.window_started_at <= now() - interval '1 hour' THEN now()
        ELSE profile_upload_limits.window_started_at
      END
    WHERE profile_upload_limits.window_started_at <= now() - interval '1 hour'
       OR profile_upload_limits.upload_count < ${MAX_PROFILE_UPLOADS_PER_HOUR}
    RETURNING true AS allowed
  `);

  if (!result.rows[0]?.allowed) {
    throw new TRPCError({
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many profile image uploads. Try again later.',
    });
  }
}
