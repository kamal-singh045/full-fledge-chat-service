import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
  UPLOAD_MAX_BYTES: z.coerce.number().int().positive().default(50 * 1024 * 1024),
  UPLOAD_TMP_DIR: z.string().min(1).default('./tmp'),
  AUTH_SERVICE_BASE_URL: z.string().url().default('http://localhost:3000')
});

export const appEnv = envSchema.parse(process.env);
