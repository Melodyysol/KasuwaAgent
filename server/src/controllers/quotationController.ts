import type { Request, Response } from 'express';
import { QuotationStatus } from '@prisma/client';
import { z } from 'zod';
import {
  createQuotation,
  getQuotationById,
  listQuotations,
  rejectQuotation,
} from '../services/orders/quotationService.js';

export const createQuotationSchema = z.object({
  customerName: z.string().trim().max(120).optional().nullable(),
  customerMessage: z.string().trim().max(2000).optional().nullable(),
  source: z.enum(['AI', 'MANUAL']).default('MANUAL'),
  suggestedReply: z.string().trim().max(3000).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().positive(),
      }),
    )
    .min(1, 'At least one item is required'),
});

export async function handleCreateQuotation(req: Request, res: Response): Promise<void> {
  const body = createQuotationSchema.parse(req.body);
  const quotation = await createQuotation(body);
  res.status(201).json({ quotation });
}

export async function handleListQuotations(req: Request, res: Response): Promise<void> {
  const rawStatus = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : undefined;
  const status =
    rawStatus && Object.values(QuotationStatus).includes(rawStatus as QuotationStatus)
      ? (rawStatus as QuotationStatus)
      : undefined;

  const quotations = await listQuotations(status);
  res.json({ quotations });
}

export async function handleGetQuotation(req: Request, res: Response): Promise<void> {
  const quotation = await getQuotationById(String(req.params.id));
  res.json({ quotation });
}

export async function handleRejectQuotation(req: Request, res: Response): Promise<void> {
  const quotation = await rejectQuotation(String(req.params.id));
  res.json({ quotation });
}
