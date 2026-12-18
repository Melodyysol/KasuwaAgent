import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '..', '..');
const repoRoot = path.resolve(serverRoot, '..');

// Load server/.env first, then fallback to root .env without overriding already-set vars
dotenv.config({ path: path.join(serverRoot, '.env') });
dotenv.config({ path: path.join(repoRoot, '.env') });

export const env = {
  PORT: Number(process.env.PORT ?? 4000),
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  DATABASE_URL: process.env.DATABASE_URL ?? 'file:./dev.db',
  OPENROUTER_API_KEY: (process.env.OPENROUTER_API_KEY ?? '').trim(),
  OPENROUTER_MODEL: (process.env.OPENROUTER_MODEL ?? 'google/gemini-2.5-flash').trim(),
  OPENROUTER_TIMEOUT_MS: Number(process.env.OPENROUTER_TIMEOUT_MS ?? 20000),
} as const;
