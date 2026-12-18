import type { Request, Response } from 'express';
import { PaymentStatus } from '@prisma/client';
import { z } from 'zod';
import { createOrder, listOrders, markOrderPaid } from '../services/orders/orderService.js';

export const createOrderSchema = z
  .object({
    customerName: z.string().trim().max(120).optional().nullable(),
    customerPhone: z.string().trim().max(40).optional().nullable(),
    paymentStatus: z.enum(['PAID', 'CREDIT']),
    quotationId: z.string().trim().min(1).optional().nullable(),
    idempotencyKey: z.string().trim().min(4).max(128).optional().nullable(),
    items: z
      .array(
        z.object({
          productId: z.number().int().positive(),
          quantity: z.number().int().positive(),
        }),
      )
      .optional(),
  })
  .refine(
    (data) => Boolean(data.quotationId) || (Array.isArray(data.items) && data.items.length > 0),
    {
      message: 'Either quotationId or at least one item is required.',
    },
  );

export async function handleListOrders(req: Request, res: Response): Promise<void> {
  const rawStatus =
    typeof req.query.paymentStatus === 'string' ? req.query.paymentStatus.toUpperCase() : undefined;
  const paymentStatus =
    rawStatus === 'PAID'
      ? PaymentStatus.PAID
      : rawStatus === 'CREDIT'
        ? PaymentStatus.CREDIT
        : undefined;

  const orders = await listOrders({ paymentStatus });
  res.json({ orders });
}

export async function handleCreateOrder(req: Request, res: Response): Promise<void> {
  const body = createOrderSchema.parse(req.body);
  const headerIdempotencyKey =
    typeof req.headers['idempotency-key'] === 'string'
      ? req.headers['idempotency-key']
      : undefined;

  const result = await createOrder({
    customerName: body.customerName,
    customerPhone: body.customerPhone,
    paymentStatus: body.paymentStatus as PaymentStatus,
    quotationId: body.quotationId,
    items: body.items,
    idempotencyKey: body.idempotencyKey ?? headerIdempotencyKey,
  });

  res.status(result.idempotentReplay ? 200 : 201).json(result);
}

export async function handleMarkOrderPaid(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const order = await markOrderPaid(id);
  res.json({ order });
}
