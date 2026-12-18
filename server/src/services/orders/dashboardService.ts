import { PaymentStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { getLowStockAlerts } from '../inventory/inventoryService.js';

export interface ActivityItem {
  id: string;
  kind: 'ORDER' | 'STOCK' | 'AI';
  title: string;
  subtitle: string;
  amountNaira?: number;
  badge?: string;
  createdAt: Date;
}

export async function getBusinessSummary() {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const startOfWeek = new Date(startOfToday);
  startOfWeek.setDate(startOfWeek.getDate() - 6);

  const [
    todayOrders,
    weekOrders,
    creditOrders,
    totalOrdersCount,
    totalProducts,
    lowStockProducts,
    orderItems,
    recentOrders,
    recentMovements,
    recentAgentLogs,
  ] = await Promise.all([
    prisma.order.findMany({
      where: { createdAt: { gte: startOfToday } },
      select: { totalAmount: true, paymentStatus: true },
    }),
    prisma.order.findMany({
      where: { createdAt: { gte: startOfWeek } },
      select: { totalAmount: true },
    }),
    prisma.order.findMany({
      where: { paymentStatus: PaymentStatus.CREDIT },
      select: { totalAmount: true },
    }),
    prisma.order.count(),
    prisma.product.count(),
    getLowStockAlerts(),
    prisma.orderItem.findMany({
      include: {
        product: {
          select: { id: true, name: true, unit: true },
        },
      },
    }),
    prisma.order.findMany({
      include: {
        customer: { select: { name: true } },
        items: {
          include: { product: { select: { name: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.stockMovement.findMany({
      include: {
        product: { select: { name: true, unit: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.agentLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
  ]);

  const salesToday = todayOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const paidSalesToday = todayOrders
    .filter((o) => o.paymentStatus === PaymentStatus.PAID)
    .reduce((sum, o) => sum + o.totalAmount, 0);
  const creditSalesToday = todayOrders
    .filter((o) => o.paymentStatus === PaymentStatus.CREDIT)
    .reduce((sum, o) => sum + o.totalAmount, 0);

  const salesThisWeek = weekOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const outstandingCredit = creditOrders.reduce((sum, o) => sum + o.totalAmount, 0);

  // Aggregate best-selling products from real OrderItem rows
  const productSalesMap = new Map<
    number,
    { productId: number; name: string; unit: string; totalQtySold: number; totalRevenue: number }
  >();

  for (const item of orderItems) {
    const existing = productSalesMap.get(item.productId);
    if (existing) {
      existing.totalQtySold += item.quantity;
      existing.totalRevenue += item.subtotal;
    } else {
      productSalesMap.set(item.productId, {
        productId: item.productId,
        name: item.product.name,
        unit: item.product.unit,
        totalQtySold: item.quantity,
        totalRevenue: item.subtotal,
      });
    }
  }

  const bestSellingProducts = Array.from(productSalesMap.values())
    .sort((a, b) => b.totalRevenue - a.totalRevenue || b.totalQtySold - a.totalQtySold)
    .slice(0, 5);

  const activity: ActivityItem[] = [
    ...recentOrders.map((order) => ({
      id: `order-${order.id}`,
      kind: 'ORDER' as const,
      title: `Order #${order.id} — ${order.customer.name}`,
      subtitle: order.items.map((i) => `${i.quantity}x ${i.product.name}`).join(', '),
      amountNaira: order.totalAmount,
      badge: order.paymentStatus,
      createdAt: order.createdAt,
    })),
    ...recentMovements.map((move) => ({
      id: `stock-${move.id}`,
      kind: 'STOCK' as const,
      title: `${move.type}: ${move.product.name}`,
      subtitle: `${move.quantity > 0 ? `+${move.quantity}` : move.quantity} ${move.product.unit} — ${move.note}`,
      badge: move.type,
      createdAt: move.createdAt,
    })),
    ...recentAgentLogs.map((log) => ({
      id: `ai-${log.id}`,
      kind: 'AI' as const,
      title: 'AI Assistant Enquiry',
      subtitle:
        log.customerMessage.length > 90
          ? `${log.customerMessage.slice(0, 90)}...`
          : log.customerMessage,
      badge: 'AGENT',
      createdAt: log.createdAt,
    })),
  ]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 15);

  return {
    salesToday,
    paidSalesToday,
    creditSalesToday,
    salesThisWeek,
    ordersTodayCount: todayOrders.length,
    totalOrdersCount,
    outstandingCredit,
    outstandingCreditCount: creditOrders.length,
    lowStockCount: lowStockProducts.length,
    outOfStockCount: lowStockProducts.filter((p) => p.stockQty <= 0).length,
    totalProducts,
    lowStockProducts,
    bestSellingProducts,
    recentActivity: activity,
  };
}
