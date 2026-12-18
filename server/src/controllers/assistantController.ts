import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  getAiStatus,
  processCustomerMessage,
  verifyAiConnection,
} from '../services/ai/openrouterService.js';

export const assistantMessageSchema = z.object({
  customerName: z.string().trim().max(120).optional().nullable(),
  message: z.string().trim().min(2, 'Customer message is required').max(2000),
});

export async function handleAssistantMessage(req: Request, res: Response): Promise<void> {
  const body = assistantMessageSchema.parse(req.body);
  const result = await processCustomerMessage({
    customerName: body.customerName,
    message: body.message,
  });
  res.json(result);
}

export async function handleAssistantStatus(req: Request, res: Response): Promise<void> {
  const verify = req.query.verify === 'true';
  const ai = verify ? await verifyAiConnection() : getAiStatus();
  res.json({ ai });
}
