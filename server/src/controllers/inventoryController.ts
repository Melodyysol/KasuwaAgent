import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  createProduct,
  getLowStockAlerts,
  getProductById,
  listProducts,
  listStockMovements,
  restockProduct,
  searchInventory,
  updateProduct,
  updateProductPrice,
} from '../services/inventory/inventoryService.js';

export const createProductSchema = z.object({
  name: z.string().trim().min(2, 'Product name must be at least 2 characters').max(120),
  aliases: z.array(z.string().trim().min(1)).default([]),
  unit: z.string().trim().min(1, 'Unit is required').max(60),
  priceNaira: z.number().int('Price must be an integer in Naira').positive('Price must be positive'),
  stockQty: z.number().int('Stock quantity must be an integer').min(0, 'Stock cannot be negative'),
  lowStockLimit: z.number().int().min(0, 'Low stock threshold cannot be negative').default(5),
});

export const updateProductSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    aliases: z.array(z.string().trim().min(1)).optional(),
    unit: z.string().trim().min(1).max(60).optional(),
    lowStockLimit: z.number().int().min(0).optional(),
    stockQty: z.number().int().min(0).optional(),
    adjustmentNote: z.string().trim().max(250).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update.',
  });

export const updatePriceSchema = z.object({
  priceNaira: z.number().int('Price must be an integer in Naira').positive('Price must be positive'),
});

export const restockSchema = z.object({
  quantity: z.number().int('Restock quantity must be an integer').positive('Quantity must be greater than 0'),
  note: z.string().trim().max(250).optional(),
});

export async function handleListProducts(req: Request, res: Response): Promise<void> {
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  const rawStatus = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : 'ALL';
  const status =
    rawStatus === 'LOW_STOCK' || rawStatus === 'OUT_OF_STOCK' || rawStatus === 'IN_STOCK'
      ? rawStatus
      : 'ALL';

  const products = await listProducts({ search, status });
  res.json({ products });
}

export async function handleSearchProducts(req: Request, res: Response): Promise<void> {
  const query = typeof req.query.q === 'string' ? req.query.q : '';
  const result = await searchInventory(query);
  res.json(result);
}

export async function handleGetLowStock(_req: Request, res: Response): Promise<void> {
  const alerts = await getLowStockAlerts();
  res.json({ alerts });
}

export async function handleGetProduct(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const product = await getProductById(id);
  res.json({ product });
}

export async function handleCreateProduct(req: Request, res: Response): Promise<void> {
  const body = createProductSchema.parse(req.body);
  const product = await createProduct(body);
  res.status(201).json({ product });
}

export async function handleUpdateProduct(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const body = updateProductSchema.parse(req.body);
  const product = await updateProduct(id, body);
  res.json({ product });
}

export async function handleUpdateProductPrice(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const body = updatePriceSchema.parse(req.body);
  const product = await updateProductPrice(id, body.priceNaira);
  res.json({ product });
}

export async function handleRestockProduct(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const body = restockSchema.parse(req.body);
  const product = await restockProduct(id, body.quantity, body.note);
  res.json({ product });
}

export async function handleListStockMovements(req: Request, res: Response): Promise<void> {
  const productIdParam = req.params.id ?? req.query.productId;
  const productId = productIdParam ? Number(productIdParam) : undefined;
  const limit = req.query.limit ? Number(req.query.limit) : 50;

  const movements = await listStockMovements({
    productId: productId && Number.isInteger(productId) && productId > 0 ? productId : undefined,
    limit: Number.isInteger(limit) ? limit : 50,
  });

  res.json({ movements });
}
