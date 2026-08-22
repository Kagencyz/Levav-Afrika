import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  SUPABASE_URL: z.string().url('SUPABASE_URL must be a valid URL'),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1, 'SUPABASE_PUBLISHABLE_KEY is required'),
  // Server-only credential used for private object storage. Optional at
  // process startup so typecheck/build never need production secrets; the
  // upload procedure refuses the request when it is not configured.
  SUPABASE_SECRET_KEY: z.string().min(1).optional(),
  JWT_SECRET: z.string().min(1).optional(),
  CORS_ORIGIN: z.string().min(1, 'CORS_ORIGIN is required'),
});

function loadEnv() {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    console.error('Invalid environment configuration:');
    console.error(parsed.error.flatten().fieldErrors);
    throw new Error(
      'Server refused to start: invalid environment configuration. See errors above.'
    );
  }

  const data = parsed.data;
  let jwtSecret = data.JWT_SECRET;

  if (!jwtSecret) {
    if (data.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET is required outside development.');
    }
    jwtSecret = crypto.randomUUID() + crypto.randomUUID();
    console.warn(
      '[env] JWT_SECRET not set — generated an ephemeral development-only secret. ' +
        'Sessions will not survive a server restart. Set JWT_SECRET in .env for stable sessions.'
    );
  }

  return {
    NODE_ENV: data.NODE_ENV,
    PORT: data.PORT,
    DATABASE_URL: data.DATABASE_URL,
    SUPABASE_URL: data.SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: data.SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY: data.SUPABASE_SECRET_KEY,
    JWT_SECRET: jwtSecret,
    CORS_ORIGINS: data.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean),
  };
}

export const env = loadEnv();
