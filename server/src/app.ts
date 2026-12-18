import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import assistantRoutes from './routes/assistantRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import quotationRoutes from './routes/quotationRoutes.js';
import { getAiStatus } from './services/ai/openrouterService.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
      credentials: false,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ok',
      service: 'kasuwa-agent-api',
      timestamp: new Date().toISOString(),
      ai: getAiStatus(),
    });
  });

  app.use('/api/products', inventoryRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/quotations', quotationRoutes);
  app.use('/api/assistant', assistantRoutes);
  app.use('/api', dashboardRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
