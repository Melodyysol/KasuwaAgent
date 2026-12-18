import { QuotationStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { ConflictError, NotFoundError, ValidationError } from '../../utils/errors.js';
import { formatNaira } from '../../utils/format.js';

export type ItemAvailabilityStatus =
  | 'IN_STOCK'
  | 'LOW_STOCK'
  | 'INSUFFICIENT_STOCK'
  | 'OUT_OF_STOCK';

export type OverallAvailabilityStatus = 'AVAILABLE' | 'PARTIAL' | 'UNAVAILABLE';

export interface QuotationItemInput {
  productId: number;
  quantity: number;
}

export interface CreateQuotationInput {
  customerName?: string | null;
  customerMessage?: string | null;
  items: QuotationItemInput[];
  source?: 'AI' | 'MANUAL';
  suggestedReply?: string | null;
  expiryHours?: number;
}

function mergeItemQuantities(items: QuotationItemInput[]): QuotationItemInput[] {
  const map = new Map<number, number>();
  for (const item of items) {
    if (!Number.isInteger(item.productId) || item.productId <= 0) {
      throw new ValidationError('Each item must have a valid positive integer productId.');
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new ValidationError('Each item quantity must be a positive integer.');
    }
    map.set(item.productId, (map.get(item.productId) ?? 0) + item.quantity);
  }
  return Array.from(map.entries()).map(([productId, quantity]) => ({
    productId,
    quantity,
  }));
}

function buildDefaultWhatsappReply(
  customerName: string | null | undefined,
  lineItems: Array<{
    name: string;
    unit: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
    availableStock: number;
    availabilityStatus: ItemAvailabilityStatus;
  }>,
  grandTotal: number,
): string {
  const greeting = customerName?.trim()
    ? `Hello ${customerName.trim()},`
    : 'Hello customer,';

  const lines = lineItems.map((item) => {
    const base = `- ${item.quantity}x ${item.name} (${item.unit}) @ ${formatNaira(item.unitPrice)} = ${formatNaira(item.subtotal)}`;
    if (item.availabilityStatus === 'OUT_OF_STOCK') {
      return `${base} [Out of stock right now]`;
    }
    if (item.availabilityStatus === 'INSUFFICIENT_STOCK') {
      return `${base} [Only ${item.availableStock} left in stock]`;
    }
    return base;
  });

  const hasShortage = lineItems.some(
    (i) =>
      i.availabilityStatus === 'OUT_OF_STOCK' ||
      i.availabilityStatus === 'INSUFFICIENT_STOCK',
  );

  const footer = hasShortage
    ? 'Please let us know how you would like to proceed with the available stock.'
    : 'Please confirm if we should pack your order for pickup or delivery.';

  return [
    `${greeting} thank you for contacting our store.`,
    ...lines,
    `Total: ${formatNaira(grandTotal)}`,
    footer,
  ].join('\n');
}

export async function createQuotation(input: CreateQuotationInput) {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new ValidationError('At least one product item is required to create a quotation.');
  }

  const mergedItems = mergeItemQuantities(input.items);
  const productIds = mergedItems.map((i) => i.productId);

  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
  });
  const productMap = new Map(products.map((p) => [p.id, p]));

  for (const item of mergedItems) {
    if (!productMap.has(item.productId)) {
      throw new NotFoundError(`Product with ID ${item.productId} does not exist.`);
    }
  }

  const computedItems = mergedItems.map((item) => {
    const product = productMap.get(item.productId)!;
    const unitPrice = product.priceNaira;
    const subtotal = unitPrice * item.quantity;

    let availabilityStatus: ItemAvailabilityStatus = 'IN_STOCK';
    if (product.stockQty <= 0) {
      availabilityStatus = 'OUT_OF_STOCK';
    } else if (product.stockQty < item.quantity) {
      availabilityStatus = 'INSUFFICIENT_STOCK';
    } else if (product.stockQty <= product.lowStockLimit) {
      availabilityStatus = 'LOW_STOCK';
    }

    return {
      productId: product.id,
      name: product.name,
      unit: product.unit,
      quantity: item.quantity,
      unitPrice,
      subtotal,
      availableStock: product.stockQty,
      availabilityStatus,
    };
  });

  const grandTotal = computedItems.reduce((sum, item) => sum + item.subtotal, 0);

  const availableCount = computedItems.filter(
    (i) => i.availabilityStatus === 'IN_STOCK' || i.availabilityStatus === 'LOW_STOCK',
  ).length;

  let availabilityStatus: OverallAvailabilityStatus = 'UNAVAILABLE';
  if (availableCount === computedItems.length) {
    availabilityStatus = 'AVAILABLE';
  } else if (availableCount > 0) {
    availabilityStatus = 'PARTIAL';
  }

  const expiryHours = input.expiryHours ?? 24;
  const expiresAt = new Date(Date.now() + expiryHours * 60 * 60 * 1000);

  const suggestedReply =
    input.suggestedReply?.trim() ||
    buildDefaultWhatsappReply(input.customerName, computedItems, grandTotal);

  const created = await prisma.quotation.create({
    data: {
      customerName: input.customerName?.trim() || null,
      customerMessage: input.customerMessage?.trim() || null,
      grandTotal,
      availabilityStatus,
      status: QuotationStatus.PENDING,
      source: input.source ?? 'MANUAL',
      suggestedReply,
      expiresAt,
      items: {
        create: computedItems.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          subtotal: item.subtotal,
          availabilityStatus: item.availabilityStatus,
        })),
      },
    },
    include: {
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              unit: true,
              priceNaira: true,
              stockQty: true,
              lowStockLimit: true,
            },
          },
        },
      },
    },
  });

  return formatQuotationResponse(created);
}

export function formatQuotationResponse(q: {
  id: string;
  customerName: string | null;
  customerMessage: string | null;
  grandTotal: number;
  availabilityStatus: string;
  status: QuotationStatus;
  source: string;
  suggestedReply: string | null;
  createdAt: Date;
  expiresAt: Date;
  updatedAt: Date;
  items: Array<{
    id: number;
    productId: number;
    quantity: number;
    unitPrice: number;
    subtotal: number;
    availabilityStatus: string;
    product: {
      id: number;
      name: string;
      unit: string;
      priceNaira: number;
      stockQty: number;
      lowStockLimit: number;
    };
  }>;
}) {
  return {
    id: q.id,
    customerName: q.customerName,
    customerMessage: q.customerMessage,
    grandTotal: q.grandTotal,
    availabilityStatus: q.availabilityStatus,
    status: q.status,
    source: q.source,
    suggestedReply: q.suggestedReply,
    createdAt: q.createdAt,
    expiresAt: q.expiresAt,
    updatedAt: q.updatedAt,
    items: q.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.product.name,
      unit: item.product.unit,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      currentPrice: item.product.priceNaira,
      subtotal: item.subtotal,
      currentStock: item.product.stockQty,
      availabilityStatus: item.availabilityStatus,
    })),
  };
}

export async function expireOutdatedQuotations() {
  await prisma.quotation.updateMany({
    where: {
      status: QuotationStatus.PENDING,
      expiresAt: { lt: new Date() },
    },
    data: {
      status: QuotationStatus.EXPIRED,
    },
  });
}

export async function listQuotations(status?: QuotationStatus) {
  await expireOutdatedQuotations();
  const rows = await prisma.quotation.findMany({
    where: status ? { status } : undefined,
    include: {
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              unit: true,
              priceNaira: true,
              stockQty: true,
              lowStockLimit: true,
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 30,
  });

  return rows.map(formatQuotationResponse);
}

export async function getQuotationById(id: string) {
  await expireOutdatedQuotations();
  const row = await prisma.quotation.findUnique({
    where: { id },
    include: {
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              unit: true,
              priceNaira: true,
              stockQty: true,
              lowStockLimit: true,
            },
          },
        },
      },
    },
  });

  if (!row) {
    throw new NotFoundError(`Quotation "${id}" was not found.`);
  }

  return formatQuotationResponse(row);
}

export async function rejectQuotation(id: string) {
  const existing = await prisma.quotation.findUnique({ where: { id } });
  if (!existing) {
    throw new NotFoundError(`Quotation "${id}" was not found.`);
  }
  if (existing.status !== QuotationStatus.PENDING) {
    throw new ConflictError(`Quotation cannot be rejected because its status is ${existing.status}.`);
  }

  const updated = await prisma.quotation.update({
    where: { id },
    data: { status: QuotationStatus.REJECTED },
    include: {
      items: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              unit: true,
              priceNaira: true,
              stockQty: true,
              lowStockLimit: true,
            },
          },
        },
      },
    },
  });

  return formatQuotationResponse(updated);
}
