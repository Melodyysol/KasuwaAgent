import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { createApp } from './app.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`KasuwaAgent API running on http://localhost:${env.PORT}`);
  console.log(`OpenRouter model configured: ${env.OPENROUTER_MODEL}`);
  console.log(
    `OpenRouter API key status: ${env.OPENROUTER_API_KEY ? 'configured' : 'missing (manual fallback active)'}`,
  );
});

async function shutdown(signal: string) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
