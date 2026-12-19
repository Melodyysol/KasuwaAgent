import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '..', '..');
const repoRoot = path.resolve(serverRoot, '..');

// Load server/.env first, then fallback to root .env without overriding already-set vars
dotenv.config({ path: path.join(serverRoot, '.env') });
dotenv.config({ path: path.join(repoRoot, '.env') });

// Determine database path - use Render persistent disk if available, otherwise use default
let databasePath = './dev.db'; // default for development

if (process.env.NODE_ENV === 'production') {
  // In production, use RENDER_DISK_PATH if available
  if (process.env.RENDER_DISK_PATH) {
    const dbDir = path.join(process.env.RENDER_DISK_PATH, 'database');
    // Ensure the directory exists
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }
    databasePath = path.join(dbDir, 'prod.db');
  } else if (process.env.DATABASE_URL) {
    // If DATABASE_URL is explicitly provided, use it as-is
    // This allows manual override without directory creation
  } else {
    // Production but no persistent storage configured - this is an error condition
    console.warn('WARNING: Production environment without RENDER_DISK_PATH or DATABASE_URL configured!');
    console.warn('Database will be stored in ephemeral filesystem and will be lost on restart.');
  }
} else {
  // Development environment - keep existing behavior
  databasePath = './dev.db';
}

export const env = {
  PORT: Number(process.env.PORT ?? 4000),
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  CORS_ORIGIN: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  DATABASE_URL: process.env.DATABASE_URL ?? `file:${databasePath}`,
  OPENROUTER_API_KEY: (process.env.OPENROUTER_API_KEY ?? '').trim(),
  OPENROUTER_MODEL: (process.env.OPENROUTER_MODEL ?? 'google/gemini-2.5-flash').trim(),
  OPENROUTER_TIMEOUT_MS: Number(process.env.OPENROUTER_TIMEOUT_MS ?? 20000),
} as const;
