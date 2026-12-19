import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../config/prisma.js';
import { createApp } from '../app.js';
import { seedDatabase } from '../../prisma/seed.js';
import { searchInventory, getLowStockAlerts } from '../services/inventory/inventoryService.js';
import {
  classifyAiError,
  getAiStatus,
  processCustomerMessage,
  resetAiObservedStatus,
  type OpenRouterLikeClient,
} from '../services/ai/openrouterService.js';

const app = createApp();

async function resetAndSeed() {
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.quotationItem.deleteMany();
  await prisma.quotation.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.agentLog.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.product.deleteMany();
  await seedDatabase(prisma);
  resetAiObservedStatus();
}

describe('KasuwaAgent Backend & Critical Workflows', () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    await resetAndSeed();
  });

  it('1. Successful inventory lookup across English, Pidgin, and Yoruba aliases', async () => {
    const riceLookup = await searchInventory('iresi');
    expect(riceLookup.matches.length).toBeGreaterThan(0);
    expect(riceLookup.matches[0].name).toBe('50kg Mama Gold Rice');
    expect(riceLookup.matches[0].priceNaira).toBe(78000);

    const oilLookup = await searchInventory('gallon of kings oil');
    expect(oilLookup.matches[0].name).toBe('5L Kings Vegetable Oil');
    expect(oilLookup.matches[0].priceNaira).toBe(14500);

    const beansLookup = await searchInventory('ewa oloyin');
    expect(beansLookup.matches[0].name).toBe('Derica Tin Beans Oloyin');
    expect(beansLookup.matches[0].priceNaira).toBe(1800);
  });

  it('2. Unknown product handling returns empty matches without hallucinating', async () => {
    const unknown = await searchInventory('iPhone 16 Pro Max');
    expect(unknown.matches).toHaveLength(0);
    expect(unknown.message).toContain('No product in inventory matched');

    const mockClient: OpenRouterLikeClient = {
      chat: {
        completions: {
          async create({ messages }) {
            const isSecondTurn = messages.length > 2;
            if (!isSecondTurn) {
              return {
                choices: [
                  {
                    message: {
                      role: 'assistant',
                      content: null,
                      tool_calls: [
                        {
                          id: 'tc-1',
                          type: 'function',
                          function: {
                            name: 'searchInventory',
                            arguments: JSON.stringify({ query: 'garri ijebu' }),
                          },
                        },
                      ],
                    },
                  },
                ],
              };
            }
            return {
              choices: [
                {
                  message: {
                    role: 'assistant',
                    content: JSON.stringify({
                      intent: 'UNAVAILABLE',
                      needsClarification: false,
                      clarificationReason: null,
                      requestedItems: [],
                      whatsappReply: 'Sorry, we do not currently have Garri Ijebu in stock.',
                      notes: 'Not in catalog',
                    }),
                  },
                },
              ],
            };
          },
        },
      },
    };

    const result = await processCustomerMessage(
      { customerName: 'Kemi', message: 'Do you sell garri ijebu?' },
      mockClient,
    );

    expect(result.toolsUsed).toHaveLength(1);
    expect(result.toolsUsed[0].tool).toBe('searchInventory');
    expect(result.quotation).toBeNull();
    expect(result.whatsappReply).toContain('do not currently have Garri Ijebu');
  });

  it('3. Multiple product quotations calculate exact integer Naira totals on backend', async () => {
    const productsRes = await request(app).get('/api/products');
    const products = productsRes.body.products as Array<{ id: number; name: string; priceNaira: number }>;
    const rice = products.find((p) => p.name === '50kg Mama Gold Rice')!;
    const oil = products.find((p) => p.name === '5L Kings Vegetable Oil')!;

    const quoteRes = await request(app)
      .post('/api/quotations')
      .send({
        customerName: 'Alhaja Sadiat',
        source: 'MANUAL',
        items: [
          { productId: oil.id, quantity: 2 },
          { productId: rice.id, quantity: 1 },
        ],
      });

    expect(quoteRes.status).toBe(201);
    expect(quoteRes.body.quotation.grandTotal).toBe(2 * 14500 + 1 * 78000); // 107,000
    expect(quoteRes.body.quotation.availabilityStatus).toBe('AVAILABLE');
    expect(quoteRes.body.quotation.status).toBe('PENDING');
  });

  it('4. Insufficient stock flags quotation and blocks order creation cleanly', async () => {
    const productsRes = await request(app).get('/api/products');
    const peakMilk = productsRes.body.products.find(
      (p: { name: string }) => p.name === 'Peak Milk Refill 400g',
    );
    expect(peakMilk.stockQty).toBe(3);

    const quoteRes = await request(app)
      .post('/api/quotations')
      .send({
        customerName: 'Seyi',
        items: [{ productId: peakMilk.id, quantity: 10 }],
      });

    expect(quoteRes.status).toBe(201);
    expect(quoteRes.body.quotation.availabilityStatus).toBe('UNAVAILABLE');
    expect(quoteRes.body.quotation.items[0].availabilityStatus).toBe('INSUFFICIENT_STOCK');

    const orderRes = await request(app)
      .post('/api/orders')
      .send({
        quotationId: quoteRes.body.quotation.id,
        paymentStatus: 'PAID',
        idempotencyKey: 'test-insufficient-1',
      });

    expect(orderRes.status).toBe(409);
    expect(orderRes.body.error.code).toBe('INSUFFICIENT_STOCK');

    // Confirm stock did not change
    const afterMilk = await prisma.product.findUniqueOrThrow({ where: { id: peakMilk.id } });
    expect(afterMilk.stockQty).toBe(3);
  });

  it('5. Ambiguous product units trigger clarification without creating a quotation or order', async () => {
    const ambiguitySearch = await searchInventory('bag');
    expect(ambiguitySearch.ambiguous).toBe(true);
    expect(ambiguitySearch.matches.length).toBeGreaterThanOrEqual(2);

    const mockClient: OpenRouterLikeClient = {
      chat: {
        completions: {
          async create({ messages }) {
            if (messages.length === 2) {
              return {
                choices: [
                  {
                    message: {
                      role: 'assistant',
                      content: null,
                      tool_calls: [
                        {
                          id: 'tc-amb',
                          type: 'function',
                          function: {
                            name: 'searchInventory',
                            arguments: JSON.stringify({ query: 'semo' }),
                          },
                        },
                      ],
                    },
                  },
                ],
              };
            }
            return {
              choices: [
                {
                  message: {
                    role: 'assistant',
                    content: JSON.stringify({
                      intent: 'CLARIFICATION',
                      needsClarification: true,
                      clarificationReason: 'Customer did not specify quantity for 5kg Semovita bag.',
                      requestedItems: [],
                      whatsappReply:
                        'Yes, we have Golden Penny Semovita 5kg bag at ₦8,000 each (10 bags in stock). How many 5kg bags would you like?',
                      notes: 'Clarify quantity before quoting',
                    }),
                  },
                },
              ],
            };
          },
        },
      },
    };

    const res = await processCustomerMessage(
      { customerName: 'Tunde', message: 'Do you have semo in stock?' },
      mockClient,
    );

    expect(res.needsClarification).toBe(true);
    expect(res.quotation).toBeNull();
    expect(await prisma.order.count()).toBe(0);
  });

  it('6 & 7. Vendor-approved order creation deducts stock, logs StockMovement, and honors idempotency', async () => {
    const indomie = await prisma.product.findUniqueOrThrow({
      where: { name: '1 Carton Indomie Bellefull' },
    });
    expect(indomie.stockQty).toBe(8);

    const quoteRes = await request(app)
      .post('/api/quotations')
      .send({
        customerName: 'Amina',
        items: [{ productId: indomie.id, quantity: 3 }],
      });

    const quotationId = quoteRes.body.quotation.id as string;
    const idempotencyKey = 'idem-order-indomie-3';

    const firstApproval = await request(app)
      .post('/api/orders')
      .send({
        quotationId,
        paymentStatus: 'PAID',
        idempotencyKey,
      });

    expect(firstApproval.status).toBe(201);
    expect(firstApproval.body.idempotentReplay).toBe(false);
    expect(firstApproval.body.order.totalAmount).toBe(3 * 9200);

    // Duplicate retry with same idempotencyKey must NOT deduct stock a second time
    const replayApproval = await request(app)
      .post('/api/orders')
      .send({
        quotationId,
        paymentStatus: 'PAID',
        idempotencyKey,
      });

    expect(replayApproval.status).toBe(200);
    expect(replayApproval.body.idempotentReplay).toBe(true);
    expect(replayApproval.body.order.id).toBe(firstApproval.body.order.id);

    const updatedIndomie = await prisma.product.findUniqueOrThrow({
      where: { id: indomie.id },
    });
    expect(updatedIndomie.stockQty).toBe(5);

    const movements = await prisma.stockMovement.findMany({
      where: { productId: indomie.id, type: 'SALE' },
    });
    expect(movements).toHaveLength(1);
    expect(movements[0].quantity).toBe(-3);
  });

  it('8 & 9. Credit order creation updates dashboard and marking credit as paid prevents duplicates', async () => {
    const beans = await prisma.product.findUniqueOrThrow({
      where: { name: 'Derica Tin Beans Oloyin' },
    });

    const orderRes = await request(app)
      .post('/api/orders')
      .send({
        customerName: 'Iya Risi',
        paymentStatus: 'CREDIT',
        items: [{ productId: beans.id, quantity: 5 }],
        idempotencyKey: 'credit-beans-5',
      });

    expect(orderRes.status).toBe(201);
    expect(orderRes.body.order.totalAmount).toBe(9000);
    expect(orderRes.body.order.paymentStatus).toBe('CREDIT');

    const dashBefore = await request(app).get('/api/dashboard/summary');
    expect(dashBefore.body.summary.outstandingCredit).toBe(9000);
    expect(dashBefore.body.summary.outstandingCreditCount).toBe(1);

    const markPaidRes = await request(app).patch(
      `/api/orders/${orderRes.body.order.id}/mark-paid`,
    );
    expect(markPaidRes.status).toBe(200);
    expect(markPaidRes.body.order.paymentStatus).toBe('PAID');

    // Duplicate mark-paid must fail with 409 Conflict
    const duplicateMarkPaid = await request(app).patch(
      `/api/orders/${orderRes.body.order.id}/mark-paid`,
    );
    expect(duplicateMarkPaid.status).toBe(409);

    const dashAfter = await request(app).get('/api/dashboard/summary');
    expect(dashAfter.body.summary.outstandingCredit).toBe(0);
    expect(dashAfter.body.summary.outstandingCreditCount).toBe(0);
  });

  it('10. Low-stock alerts trigger accurately and clear after restocking', async () => {
    const alertsBefore = await getLowStockAlerts();
    // Peak Milk starts at stockQty 3 <= lowStockLimit 5
    expect(alertsBefore.some((a) => a.name === 'Peak Milk Refill 400g')).toBe(true);

    const peakMilk = alertsBefore.find((a) => a.name === 'Peak Milk Refill 400g')!;
    const restockRes = await request(app)
      .post(`/api/products/${peakMilk.id}/restock`)
      .send({ quantity: 10, note: 'Supplier delivery' });

    expect(restockRes.status).toBe(200);
    expect(restockRes.body.product.stockQty).toBe(13);
    expect(restockRes.body.product.isLowStock).toBe(false);

    const alertsAfter = await getLowStockAlerts();
    expect(alertsAfter.some((a) => a.name === 'Peak Milk Refill 400g')).toBe(false);
  });

  it('11. OpenRouter API failure handling covers missing key, invalid key, rate limits, quota, model unsupported, and timeout', async () => {
    // Missing key on live endpoint
    const assistantRes = await request(app)
      .post('/api/assistant/message')
      .send({ message: 'Abeg how much be rice?' });
    expect(assistantRes.status).toBe(503);
    expect(assistantRes.body.error.code).toBe('MISSING_API_KEY');

    const status = getAiStatus();
    expect(status.status).toBe('MISSING_API_KEY');

    // Classify all failure modes cleanly without exposing secrets
    const invalidKeyErr = classifyAiError(
      Object.assign(new Error('Incorrect API key provided'), { status: 401 }),
    );
    expect(invalidKeyErr.code).toBe('INVALID_API_KEY');

    const rateLimitErr = classifyAiError(
      Object.assign(new Error('Too many requests / rate limit'), { status: 429 }),
    );
    expect(rateLimitErr.code).toBe('RATE_LIMITED');

    const quotaErr = classifyAiError(
      Object.assign(new Error('Insufficient credits for OpenRouter request'), { status: 402 }),
    );
    expect(quotaErr.code).toBe('QUOTA_EXCEEDED');

    const modelErr = classifyAiError(
      Object.assign(new Error('Model google/invalid-model is not a valid model ID'), { status: 404 }),
    );
    expect(modelErr.code).toBe('MODEL_UNSUPPORTED');

    const timeoutErr = classifyAiError(new Error('OpenRouter request timed out after 20000ms'));
    expect(timeoutErr.code).toBe('AI_TIMEOUT');
  });

  it('12. Database transaction rollback leaves zero partial stock deductions or orders when a later line item fails', async () => {
    const rice = await prisma.product.findUniqueOrThrow({
      where: { name: '50kg Mama Gold Rice' },
    });
    const peakMilk = await prisma.product.findUniqueOrThrow({
      where: { name: 'Peak Milk Refill 400g' },
    });

    const initialRiceQty = rice.stockQty; // 12
    const initialMilkQty = peakMilk.stockQty; // 3

    // Item 1 (2 bags rice) is in stock, Item 2 (10 Peak Milk) is insufficient -> entire transaction must roll back!
    const res = await request(app)
      .post('/api/orders')
      .send({
        customerName: 'Rollback Check',
        paymentStatus: 'PAID',
        idempotencyKey: 'rollback-check-1',
        items: [
          { productId: rice.id, quantity: 2 },
          { productId: peakMilk.id, quantity: 10 },
        ],
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');

    const riceAfter = await prisma.product.findUniqueOrThrow({ where: { id: rice.id } });
    const milkAfter = await prisma.product.findUniqueOrThrow({ where: { id: peakMilk.id } });
    expect(riceAfter.stockQty).toBe(initialRiceQty);
    expect(milkAfter.stockQty).toBe(initialMilkQty);
    expect(await prisma.order.count()).toBe(0);
    expect(await prisma.orderItem.count()).toBe(0);
    expect(await prisma.stockMovement.count({ where: { type: 'SALE' } })).toBe(0);
  });

  it('14. CSV sales report export generates valid downloadable report', async () => {
    // Create some test orders first
    const productsRes = await request(app).get('/api/products');
    const products = productsRes.body.products as Array<{ id: number; name: string; priceNaira: number }>;
    const rice = products.find((p) => p.name === '50kg Mama Gold Rice')!;
    const oil = products.find((p) => p.name === '5L Kings Vegetable Oil')!;
    
    // Create a test order
    const orderRes = await request(app)
      .post('/api/orders')
      .send({
        customerName: 'Test Customer',
        paymentStatus: 'PAID',
        items: [
          { productId: rice.id, quantity: 1 },
          { productId: oil.id, quantity: 2 }
        ],
        idempotencyKey: 'csv-test-order-1',
      });
    
    expect(orderRes.status).toBe(201);
    
    // Test CSV export endpoint
    const csvRes = await request(app)
      .get('/api/export/sales-report.csv');
    
    expect(csvRes.status).toBe(200);
    expect(csvRes.header['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('Order ID');
    expect(csvRes.text).toContain('Test Customer');
    expect(csvRes.text).toContain('50kg Mama Gold Rice');
    expect(csvRes.text).toContain('5L Kings Vegetable Oil');
  });

  it('15. Enhanced product creation handles duplicate detection with normalized names and price comparison', async () => {
    // Test exact duplicate name with same price
    const createRes1 = await request(app)
      .post('/api/products')
      .send({
        name: 'Dangote Sugar 50kg',
        aliases: ['sugar', 'suga'],
        unit: '50kg bag',
        priceNaira: 82000,
        stockQty: 6,
        lowStockLimit: 2,
      });
    
    expect(createRes1.status).toBe(201);
    const productId = createRes1.body.product.id;

    // Test duplicate with same name (different case) and same price
    const createRes2 = await request(app)
      .post('/api/products')
      .send({
        name: 'dangote sugar 50kg',
        aliases: ['sugar', 'suga'],
        unit: '50kg bag',
        priceNaira: 82000,
        stockQty: 6,
        lowStockLimit: 2,
      });
    
    expect(createRes2.status).toBe(409);
    expect(createRes2.body.error.code).toBe('CONFLICT');
    expect(createRes2.body.error.details.action).toBe('USE_EXISTING');
    expect(createRes2.body.error.details.existingProductName).toBe('Dangote Sugar 50kg');

    // Test duplicate with same name and different price
    const createRes3 = await request(app)
      .post('/api/products')
      .send({
        name: 'DANGOTE SUGAR 50KG',
        aliases: ['sugar'],
        unit: '50kg bag',
        priceNaira: 84000,
        stockQty: 6,
        lowStockLimit: 2,
      });
    
    expect(createRes3.status).toBe(409);
    expect(createRes3.body.error.code).toBe('CONFLICT');
    expect(createRes3.body.error.details.action).toBe('PRICE_CONFLICT');
    expect(createRes3.body.error.details.existingPrice).toBe(82000);
    expect(createRes3.body.error.details.proposedPrice).toBe(84000);

    // Test genuinely new product
    const createRes4 = await request(app)
      .post('/api/products')
      .send({
        name: 'Golden Penny Semovita 10kg',
        aliases: ['semo'],
        unit: '10kg bag',
        priceNaira: 15000,
        stockQty: 12,
        lowStockLimit: 3,
      });
    
    expect(createRes4.status).toBe(201);
    expect(createRes4.body.product.name).toBe('Golden Penny Semovita 10kg');
  });

  it('16. Price update preserves existing product details without changing stock', async () => {
    // Create a product first
    const createRes = await request(app)
      .post('/api/products')
      .send({
        name: 'Test Product For Price Update',
        aliases: ['test'],
        unit: 'unit',
        priceNaira: 10000,
        stockQty: 5,
        lowStockLimit: 2,
      });
    
    expect(createRes.status).toBe(201);
    const productId = createRes.body.product.id;
    const originalStock = createRes.body.product.stockQty;

    // Update the price using the price update endpoint
    const updateRes = await request(app)
      .patch(`/api/products/${productId}/price`)
      .send({ priceNaira: 12000 });
    
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.product.priceNaira).toBe(12000);
    expect(updateRes.body.product.stockQty).toBe(originalStock); // Stock should remain unchanged
    expect(updateRes.body.product.name).toBe('Test Product For Price Update'); // Name should remain unchanged
  });

  it('18. Customer conversation history displays agent logs with tools and relationships', async () => {
    // Create some test agent logs by simulating AI interactions
    const log1 = await prisma.agentLog.create({
      data: {
        customerMessage: 'Abeg how much be 2 carton of Indomie?',
        toolsUsed: JSON.stringify([
          {
            tool: 'searchInventory',
            args: { query: 'indomie' },
            resultSummary: 'searchInventory("indomie") -> 1 Carton Indomie Bellefull (₦9,200, stock: 8 50kg bag)'
          }
        ]),
        agentReply: 'Hello! 2 cartons of Indomie Bellefull will cost ₦18,400. We have 8 cartons in stock.'
      }
    });

    const log2 = await prisma.agentLog.create({
      data: {
        customerMessage: 'I wan buy 50kg Mama Gold Rice',
        toolsUsed: JSON.stringify([
          {
            tool: 'searchInventory',
            args: { query: 'rice' },
            resultSummary: 'searchInventory("rice") -> 1 50kg Mama Gold Rice (₦78,000, stock: 12 50kg bag)'
          }
        ]),
        agentReply: 'We have 50kg Mama Gold Rice at ₦78,000 per bag. How many bags would you like?'
      }
    });

    // Test the agent logs endpoint
    const logsRes = await request(app).get('/api/agent-logs');
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.logs).toHaveLength(2);
    
    // Verify log structure
    const firstLog = logsRes.body.logs.find((log: any) => log.id === log1.id);
    expect(firstLog).toBeDefined();
    expect(firstLog.customerMessage).toBe('Abeg how much be 2 carton of Indomie?');
    expect(firstLog.agentReply).toBe('Hello! 2 cartons of Indomie Bellefull will cost ₦18,400. We have 8 cartons in stock.');
    expect(firstLog.toolsUsed).toHaveLength(1);
    expect(firstLog.toolsUsed[0].tool).toBe('searchInventory');
    
    // Verify ordering (most recent first)
    expect(logsRes.body.logs[0].id).toBe(log2.id);
  });

  it('20. Customer history date filtering works correctly', async () => {
    // Create test agent logs with different dates
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const lastWeek = new Date(today);
    lastWeek.setDate(lastWeek.getDate() - 7);
    
    const log1 = await prisma.agentLog.create({
      data: {
        customerMessage: 'Hello, I want to buy rice today',
        toolsUsed: JSON.stringify([]),
        agentReply: 'Hello! We have several rice options.',
        createdAt: today
      }
    });
    
    const log2 = await prisma.agentLog.create({
      data: {
        customerMessage: 'I wanted rice yesterday',
        toolsUsed: JSON.stringify([]),
        agentReply: 'Yesterday we had rice available.',
        createdAt: yesterday
      }
    });
    
    const log3 = await prisma.agentLog.create({
      data: {
        customerMessage: 'I wanted rice last week',
        toolsUsed: JSON.stringify([]),
        agentReply: 'Last week we had rice available.',
        createdAt: lastWeek
      }
    });

    // Test the agent logs endpoint
    const logsRes = await request(app).get('/api/agent-logs');
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.logs).toHaveLength(3);
    
    // Test date filtering with start and end dates
    const todayStr = today.toISOString().split('T')[0];
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];
    
    const todayLogsRes = await request(app).get(`/api/agent-logs?startDate=${todayStr}&endDate=${tomorrowStr}`);
    expect(todayLogsRes.status).toBe(200);
    // Should include today's log
    expect(todayLogsRes.body.logs.some((log: any) => log.id === log1.id)).toBe(true);
  });
});
