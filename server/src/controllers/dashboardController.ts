import type { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { getBusinessSummary } from '../services/orders/dashboardService.js';

export async function handleGetDashboardSummary(_req: Request, res: Response): Promise<void> {
  const summary = await getBusinessSummary();
  res.json({ summary });
}

export async function handleGetAgentLogs(req: Request, res: Response): Promise<void> {
  const limit = req.query.limit ? Math.min(Math.max(Number(req.query.limit), 1), 100) : 25;
  const logs = await prisma.agentLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: Number.isInteger(limit) ? limit : 25,
  });

  res.json({
    logs: logs.map((log) => ({
      ...log,
      toolsUsed: (() => {
        try {
          return JSON.parse(log.toolsUsed);
        } catch {
          return [];
        }
      })(),
    })),
  });
}
