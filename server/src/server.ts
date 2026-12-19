import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { createApp } from './app.js';

const app = createApp();

// Bind to 0.0.0.0 for Render deployment
const server = app.listen(env.PORT, '0.0.0.0', () => {
  console.log(`KasuwaAgent API running on http://0.0.0.0:${env.PORT}`);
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
