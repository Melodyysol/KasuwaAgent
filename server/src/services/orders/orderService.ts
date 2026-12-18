import { PaymentStatus, QuotationStatus, StockMovementType } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import {
  ConflictError,
  InsufficientStockError,
  NotFoundError,
  ValidationError,
} from '../../utils/errors.js';

export interface OrderItemInput {
  productId: number;
  quantity: number;
}

export interface CreateOrderInput {
  customerName?: string | null;
  customerPhone?: string | null;
  items?: OrderItemInput[];
  paymentStatus: PaymentStatus;
  quotationId?: string | null;
  idempotencyKey?: string | null;
}

function mergeOrderItems(items: OrderItemInput[]): OrderItemInput[] {
  const quantities = new Map<number, number>();
  for (const item of items) {
    if (!Number.isInteger(item.productId) || item.productId <= 0) {
      throw new ValidationError('Each order item must have a valid positive integer productId.');
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new ValidationError('Each order item quantity must be a positive integer.');
    }
    quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
  }
  return Array.from(quantities.entries()).map(([productId, quantity]) => ({
    productId,
    quantity,
  }));
}

const orderInclude = {
  customer: true,
  items: {
    include: {
      product: {
        select: {
          id: true,
          name: true,
          unit: true,
          stockQty: true,
          lowStockLimit: true,
        },
      },
    },
  },
} as const;

export async function createOrder(input: CreateOrderInput) {
  if (input.paymentStatus !== PaymentStatus.PAID && input.paymentStatus !== PaymentStatus.CREDIT) {
    throw new ValidationError('paymentStatus must be either PAID or CREDIT.');
  }

  const trimmedKey = input.idempotencyKey?.trim() || null;
  if (trimmedKey) {
    const existingReplay = await prisma.order.findUnique({
      where: { idempotencyKey: trimmedKey },
      include: orderInclude,
    });
    if (existingReplay) {
      return {
        order: existingReplay,
        idempotentReplay: true,
      };
    }
  }

  const order = await prisma.$transaction(async (tx) => {
    let resolvedItems: OrderItemInput[] = [];
    let resolvedCustomerName = input.customerName?.trim() || '';

    if (input.quotationId) {
      const quotation = await tx.quotation.findUnique({
        where: { id: input.quotationId },
        include: { items: true },
      });

      if (!quotation) {
        throw new NotFoundError(`Quotation "${input.quotationId}" was not found.`);
      }

      if (quotation.status === QuotationStatus.APPROVED) {
        throw new ConflictError('This quotation has already been approved into an order.');
      }
      if (quotation.status === QuotationStatus.REJECTED) {
        throw new ConflictError('This quotation has been rejected and cannot be approved.');
      }
      if (quotation.status === QuotationStatus.EXPIRED || quotation.expiresAt < new Date()) {
        await tx.quotation.update({
          where: { id: quotation.id },
          data: { status: QuotationStatus.EXPIRED },
        });
        throw new ConflictError('This quotation has expired. Please generate a fresh quotation.');
      }

      resolvedItems = quotation.items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
      }));

      if (!resolvedCustomerName && quotation.customerName) {
        resolvedCustomerName = quotation.customerName;
      }
    } else if (Array.isArray(input.items) && input.items.length > 0) {
      resolvedItems = input.items;
    }

    if (resolvedItems.length === 0) {
      throw new ValidationError('At least one product item or a valid quotationId is required.');
    }

    const mergedItems = mergeOrderItems(resolvedItems);
    const productIds = mergedItems.map((i) => i.productId);

    const products = await tx.product.findMany({
      where: { id: { in: productIds } },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    for (const item of mergedItems) {
      if (!productMap.has(item.productId)) {
        throw new NotFoundError(`Product with ID ${item.productId} does not exist.`);
      }
    }

    // Atomically deduct stock per item with conditional guard to prevent negative stock and race conditions
    const computedLineItems: Array<{
      productId: number;
      quantity: number;
      unitPrice: number;
      subtotal: number;
      productName: string;
    }> = [];

    for (const item of mergedItems) {
      const product = productMap.get(item.productId)!;

      const updatedCount = await tx.product.updateMany({
        where: {
          id: item.productId,
          stockQty: { gte: item.quantity },
        },
        data: {
          stockQty: { decrement: item.quantity },
        },
      });

      if (updatedCount.count === 0) {
        throw new InsufficientStockError(
          `Insufficient stock for "${product.name}". Requested ${item.quantity} ${product.unit}(s), but only ${product.stockQty} available.`,
          {
            productId: product.id,
            productName: product.name,
            requestedQty: item.quantity,
            availableStock: product.stockQty,
          },
        );
      }

      const unitPrice = product.priceNaira;
      const subtotal = unitPrice * item.quantity;

      computedLineItems.push({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice,
        subtotal,
        productName: product.name,
      });
    }

    const totalAmount = computedLineItems.reduce((sum, item) => sum + item.subtotal, 0);

    const customerName = resolvedCustomerName || 'Walk-in Customer';
    const customerPhone = input.customerPhone?.trim() || null;

    let customer = await tx.customer.findFirst({
      where: { name: customerName },
    });

    if (!customer) {
      customer = await tx.customer.create({
        data: {
          name: customerName,
          phone: customerPhone,
        },
      });
    } else if (customerPhone && !customer.phone) {
      customer = await tx.customer.update({
        where: { id: customer.id },
        data: { phone: customerPhone },
      });
    }

    const createdOrder = await tx.order.create({
      data: {
        customerId: customer.id,
        totalAmount,
        paymentStatus: input.paymentStatus,
        idempotencyKey: trimmedKey,
        quotationId: input.quotationId ?? null,
        items: {
          create: computedLineItems.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            subtotal: item.subtotal,
          })),
        },
      },
      include: orderInclude,
    });

    for (const item of computedLineItems) {
      await tx.stockMovement.create({
        data: {
          productId: item.productId,
          type: StockMovementType.SALE,
          quantity: -item.quantity,
          note: `Order #${createdOrder.id} (${input.paymentStatus}) - ${customer.name}`,
        },
      });
    }

    if (input.quotationId) {
      await tx.quotation.update({
        where: { id: input.quotationId },
        data: { status: QuotationStatus.APPROVED },
      });
    }

    return createdOrder;
  });

  return {
    order,
    idempotentReplay: false,
  };
}

export async function listOrders(filters?: { paymentStatus?: PaymentStatus }) {
  return prisma.order.findMany({
    where: filters?.paymentStatus ? { paymentStatus: filters.paymentStatus } : undefined,
    include: orderInclude,
    orderBy: { createdAt: 'desc' },
  });
}

export async function markOrderPaid(orderId: number) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({
      where: { id: orderId },
      include: orderInclude,
    });

    if (!existing) {
      throw new NotFoundError(`Order #${orderId} was not found.`);
    }

    if (existing.paymentStatus === PaymentStatus.PAID) {
      throw new ConflictError(`Order #${orderId} is already marked as PAID.`);
    }

    // Conditional update prevents concurrent duplicate payment transitions
    const updateResult = await tx.order.updateMany({
      where: {
        id: orderId,
        paymentStatus: PaymentStatus.CREDIT,
      },
      data: {
        paymentStatus: PaymentStatus.PAID,
      },
    });

    if (updateResult.count === 0) {
      throw new ConflictError(`Order #${orderId} could not be updated because it is already PAID.`);
    }

    return tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: orderInclude,
    });
  });
}
