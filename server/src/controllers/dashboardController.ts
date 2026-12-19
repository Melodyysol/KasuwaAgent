import type { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { getBusinessSummary } from '../services/orders/dashboardService.js';

export async function handleGetDashboardSummary(_req: Request, res: Response): Promise<void> {
  const summary = await getBusinessSummary();
  res.json({ summary });
}

export async function handleGetAgentLogs(req: Request, res: Response): Promise<void> {
  const limit = req.query.limit ? Math.min(Math.max(Number(req.query.limit), 1), 100) : 100;
  
  // Handle date filtering
  let whereClause = {};
  if (req.query.startDate || req.query.endDate) {
    const startDate = req.query.startDate ? new Date(req.query.startDate as string) : null;
    const endDate = req.query.endDate ? new Date(req.query.endDate as string) : null;
    
    if (startDate || endDate) {
      whereClause = {
        createdAt: {
          ...(startDate && { gte: startDate }),
          ...(endDate && { lte: endDate })
        }
      };
    }
  }
  
  const logs = await prisma.agentLog.findMany({
    where: whereClause,
    orderBy: { createdAt: 'desc' },
    take: Number.isInteger(limit) ? limit : 100,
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

export async function handleExportSalesReport(req: Request, res: Response): Promise<void> {
  const { startDate, endDate } = req.query;
  
  // Parse dates or use defaults (last 30 days)
  const end = endDate ? new Date(endDate as string) : new Date();
  const start = startDate ? new Date(startDate as string) : new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
  
  // Validate dates
  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    res.status(400).json({ error: { message: 'Invalid date format. Use YYYY-MM-DD' } });
    return;
  }
  
  // Ensure end date is not before start date
  if (start > end) {
    res.status(400).json({ error: { message: 'Start date cannot be after end date' } });
    return;
  }

  try {
    // Get orders within date range
    const orders = await prisma.order.findMany({
      where: {
        createdAt: {
          gte: start,
          lte: end,
        },
      },
      include: {
        customer: {
          select: {
            name: true,
            phone: true,
          },
        },
        items: {
          include: {
            product: {
              select: {
                name: true,
                unit: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // Generate CSV content
    const headers = [
      'Order ID',
      'Customer Name',
      'Customer Phone',
      'Payment Status',
      'Total Amount (₦)',
      'Date Created',
      'Items Count',
      'Items Details'
    ].join(',') + '\n';

    const rows = orders.map(order => {
      const itemsDetails = order.items.map(item => 
        `${item.quantity}x ${item.product.name} (${item.product.unit}) @ ₦${item.unitPrice} = ₦${item.subtotal}`
      ).join('; ');
      
      return [
        order.id,
        `"${order.customer.name || 'N/A'}"`,
        `"${order.customer.phone || 'N/A'}"`,
        order.paymentStatus,
        order.totalAmount,
        order.createdAt.toISOString().split('T')[0],
        order.items.length,
        `"${itemsDetails.replace(/"/g, '""')}"`
      ].join(',');
    }).join('\n');

    const csvContent = headers + rows;

    // Set headers for CSV download
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="kasuwa-sales-report-${start.toISOString().split('T')[0]}-to-${end.toISOString().split('T')[0]}.csv"`);
    
    res.send(csvContent);
  } catch (error) {
    console.error('CSV Export Error:', error);
    res.status(500).json({ error: { message: 'Failed to generate sales report' } });
  }
}
