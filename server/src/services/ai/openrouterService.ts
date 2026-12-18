import OpenAI from 'openai';
import type {
  ChatCompletionMessageParam,
  ChatCompletionMessageToolCall,
  ChatCompletionTool,
} from 'openai/resources/chat/completions';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { AiServiceError } from '../../utils/errors.js';
import { formatNaira } from '../../utils/format.js';
import {
  getLowStockAlerts,
  searchInventory,
} from '../inventory/inventoryService.js';
import { getBusinessSummary } from '../orders/dashboardService.js';
import { createQuotation } from '../orders/quotationService.js';

export const SYSTEM_INSTRUCTION = `You are KasuwaAgent, a helpful sales assistant for a small market business in Ilorin, Kwara State (Mandate Market & Oja Oba).

You understand English, Nigerian Pidgin, and Yoruba-mixed English (for example: "abeg", "how much be", "elo ni", "iresi", "ororo", "ewa", "gallon", "derica", "I go transfer tomorrow", "I don pay cash").

Your job is to understand customer enquiries, check actual inventory, prepare accurate quotations, and draft concise WhatsApp-ready responses.

Strict rules:
1. Never invent product prices, quantities, or availability.
2. Always retrieve product information from the backend using searchInventory before quoting a price or stating availability.
3. If a product or unit is ambiguous (e.g., customer says "rice" without specifying 50kg bag, or "semo" without confirming 5kg bag, or uses a mismatched unit like "derica of rice" when we only sell "50kg bag"), set needsClarification=true and ask for clarification politely in whatsappReply. Do not assume conversions.
4. If requested stock is unavailable or insufficient, explain that honestly in whatsappReply.
5. Never assume that a customer has paid. Even if the customer says "I don pay cash" or "I go transfer tomorrow", never treat it as verified payment.
6. Never create or approve an order merely because a customer expresses interest.
7. The vendor must explicitly approve an order before any stock deduction or order creation takes place.
8. Do not calculate authoritative grand totals yourself; simply return the matched productId and integer quantity for each clearly requested product so the backend computes all prices and subtotals.

After calling the necessary tools, respond ONLY with a valid JSON object (no markdown fences) in this exact shape:
{
  "intent": "QUOTATION" | "CLARIFICATION" | "UNAVAILABLE" | "GENERAL",
  "needsClarification": boolean,
  "clarificationReason": string | null,
  "requestedItems": [
    { "productId": number, "quantity": number }
  ],
  "whatsappReply": string,
  "notes": string
}`;

export const TOOL_DEFINITIONS: ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'searchInventory',
      description:
        'Search store inventory by product name or English/Pidgin/Yoruba alias. Returns matching product IDs, names, units, Naira prices, and current stock quantities.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description:
              'Product keyword or phrase to search for, e.g. "rice", "kings oil", "indomie", "oloyin beans", "peak milk", "semo".',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'getLowStockAlerts',
      description:
        'Return all products whose current stockQty is less than or equal to their lowStockLimit.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'getBusinessSummary',
      description:
        'Return today sales, outstanding customer credit, and low-stock inventory alert summary.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
];

const searchInventoryArgsSchema = z.object({
  query: z.string().default(''),
});

const structuredAgentOutputSchema = z.object({
  intent: z.enum(['QUOTATION', 'CLARIFICATION', 'UNAVAILABLE', 'GENERAL']).default('GENERAL'),
  needsClarification: z.boolean().default(false),
  clarificationReason: z.string().nullable().optional().default(null),
  requestedItems: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().positive(),
      }),
    )
    .default([]),
  whatsappReply: z.string().trim().min(1).optional(),
  notes: z.string().optional().default(''),
});

export type AiConnectionCode =
  | 'READY'
  | 'MISSING_API_KEY'
  | 'INVALID_API_KEY'
  | 'RATE_LIMITED'
  | 'QUOTA_EXCEEDED'
  | 'MODEL_UNSUPPORTED'
  | 'NETWORK_ERROR'
  | 'AI_TIMEOUT'
  | 'AI_ERROR';

export interface AiStatusState {
  configured: boolean;
  model: string;
  status: AiConnectionCode;
  message: string;
  lastCheckedAt: string | null;
}

let lastObservedError: {
  status: AiConnectionCode;
  message: string;
  at: string;
} | null = null;

export function resetAiObservedStatus(): void {
  lastObservedError = null;
}

export function getAiStatus(): AiStatusState {
  if (!env.OPENROUTER_API_KEY) {
    return {
      configured: false,
      model: env.OPENROUTER_MODEL,
      status: 'MISSING_API_KEY',
      message:
        'OPENROUTER_API_KEY is not configured on the backend. Add it to server/.env or use the Manual Quotation builder.',
      lastCheckedAt: null,
    };
  }

  if (lastObservedError) {
    return {
      configured: true,
      model: env.OPENROUTER_MODEL,
      status: lastObservedError.status,
      message: lastObservedError.message,
      lastCheckedAt: lastObservedError.at,
    };
  }

  return {
    configured: true,
    model: env.OPENROUTER_MODEL,
    status: 'READY',
    message: `OpenRouter configured with model "${env.OPENROUTER_MODEL}".`,
    lastCheckedAt: null,
  };
}

export interface ToolExecutionRecord {
  tool: string;
  args: Record<string, unknown>;
  resultSummary: string;
}

export interface StructuredAgentOutput {
  intent: 'QUOTATION' | 'CLARIFICATION' | 'UNAVAILABLE' | 'GENERAL';
  needsClarification: boolean;
  clarificationReason: string | null;
  requestedItems: Array<{ productId: number; quantity: number }>;
  whatsappReply: string;
  notes: string;
}

export interface OpenRouterLikeClient {
  chat: {
    completions: {
      create(params: {
        model: string;
        messages: ChatCompletionMessageParam[];
        tools?: ChatCompletionTool[];
        temperature?: number;
        max_tokens?: number;
      }): Promise<{
        choices: Array<{
          message: {
            role?: string;
            content: string | null;
            tool_calls?: ChatCompletionMessageToolCall[];
          };
        }>;
      }>;
    };
  };
}

function createOpenRouterClient(): OpenRouterLikeClient {
  return new OpenAI({
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey: env.OPENROUTER_API_KEY,
    defaultHeaders: {
      'HTTP-Referer': env.CORS_ORIGIN.split(',')[0]?.trim() || 'http://localhost:5173',
      'X-Title': 'KasuwaAgent',
    },
  }) as unknown as OpenRouterLikeClient;
}

async function executeBackendTool(
  name: string,
  rawArgs: unknown,
): Promise<{ output: unknown; args: Record<string, unknown>; summary: string }> {
  const argsObj =
    typeof rawArgs === 'object' && rawArgs !== null ? (rawArgs as Record<string, unknown>) : {};

  if (name === 'searchInventory') {
    const parsed = searchInventoryArgsSchema.safeParse(argsObj);
    const query = parsed.success ? parsed.data.query : '';
    const result = await searchInventory(query);
    const summary =
      result.matches.length === 0
        ? `searchInventory("${query}") -> 0 matches`
        : `searchInventory("${query}") -> ${result.matches
            .map((m) => `${m.name} (${formatNaira(m.priceNaira)}, stock: ${m.stockQty} ${m.unit})`)
            .join('; ')}`;
    return { output: result, args: { query }, summary };
  }

  if (name === 'getLowStockAlerts') {
    const alerts = await getLowStockAlerts();
    const summary =
      alerts.length === 0
        ? 'getLowStockAlerts() -> No low-stock products'
        : `getLowStockAlerts() -> ${alerts.length} alert(s): ${alerts
            .map((a) => `${a.name} (${a.stockQty}/${a.lowStockLimit})`)
            .join(', ')}`;
    return { output: { alerts }, args: {}, summary };
  }

  if (name === 'getBusinessSummary') {
    const summaryData = await getBusinessSummary();
    const summary = `getBusinessSummary() -> Sales today: ${formatNaira(summaryData.salesToday)}, Credit: ${formatNaira(summaryData.outstandingCredit)}, Low stock: ${summaryData.lowStockCount}`;
    return {
      output: {
        salesToday: summaryData.salesToday,
        outstandingCredit: summaryData.outstandingCredit,
        lowStockCount: summaryData.lowStockCount,
        totalProducts: summaryData.totalProducts,
        lowStockProducts: summaryData.lowStockProducts.map((p) => ({
          id: p.id,
          name: p.name,
          stockQty: p.stockQty,
          lowStockLimit: p.lowStockLimit,
        })),
      },
      args: {},
      summary,
    };
  }

  return {
    output: { error: `Unknown tool "${name}"` },
    args: argsObj,
    summary: `Unknown tool "${name}"`,
  };
}

export function classifyAiError(err: unknown): AiServiceError {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : undefined;

  let code: AiConnectionCode = 'AI_ERROR';
  let statusCode = 502;
  let friendlyMessage =
    'AI assistant is currently unavailable via OpenRouter. Please use the Manual Quotation builder below.';

  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('aborted')) {
    code = 'AI_TIMEOUT';
    statusCode = 504;
    friendlyMessage = `OpenRouter API timed out after ${env.OPENROUTER_TIMEOUT_MS}ms. Please use Manual Quotation or try again.`;
  } else if (
    status === 401 ||
    status === 403 ||
    lower.includes('invalid api key') ||
    lower.includes('incorrect api key') ||
    lower.includes('user not found') ||
    lower.includes('unauthorized')
  ) {
    code = 'INVALID_API_KEY';
    statusCode = 502;
    friendlyMessage =
      'Configured OPENROUTER_API_KEY was rejected by OpenRouter. Verify your key in server/.env.';
  } else if (
    status === 402 ||
    lower.includes('quota') ||
    lower.includes('insufficient') ||
    lower.includes('credits') ||
    lower.includes('billing')
  ) {
    code = 'QUOTA_EXCEEDED';
    statusCode = 429;
    friendlyMessage =
      'OpenRouter credits or quota exceeded. Please check your OpenRouter balance or use Manual Quotation mode.';
  } else if (status === 429 || lower.includes('rate limit') || lower.includes('too many requests')) {
    code = 'RATE_LIMITED';
    statusCode = 429;
    friendlyMessage =
      'OpenRouter rate limit reached. Wait a moment before retrying or use Manual Quotation mode.';
  } else if (
    status === 404 ||
    lower.includes('not a valid model') ||
    lower.includes('no endpoints found') ||
    lower.includes('model not found') ||
    lower.includes('unsupported')
  ) {
    code = 'MODEL_UNSUPPORTED';
    statusCode = 502;
    friendlyMessage = `Configured OPENROUTER_MODEL ("${env.OPENROUTER_MODEL}") is unavailable or unsupported on OpenRouter.`;
  } else if (
    lower.includes('fetch failed') ||
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('etimedout') ||
    lower.includes('network') ||
    lower.includes('connection error')
  ) {
    code = 'NETWORK_ERROR';
    statusCode = 503;
    friendlyMessage =
      'Could not reach OpenRouter API due to a network error. Manual Quotation mode remains available.';
  }

  lastObservedError = {
    status: code,
    message: friendlyMessage,
    at: new Date().toISOString(),
  };

  return new AiServiceError(friendlyMessage, code, statusCode, {
    model: env.OPENROUTER_MODEL,
    fallbackAvailable: true,
  });
}

function parseStructuredOutput(rawText: string): StructuredAgentOutput {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  const candidate = jsonMatch ? jsonMatch[0] : cleaned;

  try {
    const rawJson: unknown = JSON.parse(candidate);
    const validated = structuredAgentOutputSchema.safeParse(rawJson);

    if (validated.success) {
      return {
        intent: validated.data.intent,
        needsClarification: validated.data.needsClarification,
        clarificationReason: validated.data.clarificationReason ?? null,
        requestedItems: validated.data.requestedItems,
        whatsappReply:
          validated.data.whatsappReply ??
          'Thank you for your message. Let me confirm the exact items and quantities you need.',
        notes: validated.data.notes,
      };
    }
  } catch {
    // Fall through to safe prose fallback
  }

  return {
    intent: 'GENERAL',
    needsClarification: false,
    clarificationReason: null,
    requestedItems: [],
    whatsappReply:
      rawText.trim() ||
      'Thank you for your enquiry. Could you please clarify the exact product and unit you need?',
    notes: 'Model returned non-JSON prose; displayed safely as reply.',
  };
}

function safeParseToolArguments(rawArgs: string | undefined): unknown {
  if (!rawArgs) return {};
  try {
    return JSON.parse(rawArgs);
  } catch {
    return {};
  }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`OpenRouter request timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function verifyAiConnection(
  customClient?: OpenRouterLikeClient,
): Promise<AiStatusState> {
  if (!env.OPENROUTER_API_KEY && !customClient) {
    return getAiStatus();
  }

  const client = customClient ?? createOpenRouterClient();

  try {
    await withTimeout(
      client.chat.completions.create({
        model: env.OPENROUTER_MODEL,
        messages: [{ role: 'user', content: 'Reply with OK.' }],
        max_tokens: 8,
      }),
      Math.min(env.OPENROUTER_TIMEOUT_MS, 10000),
    );
    lastObservedError = null;
    return {
      configured: true,
      model: env.OPENROUTER_MODEL,
      status: 'READY',
      message: `Connected and verified via OpenRouter with model "${env.OPENROUTER_MODEL}".`,
      lastCheckedAt: new Date().toISOString(),
    };
  } catch (err) {
    const classified = classifyAiError(err);
    return {
      configured: true,
      model: env.OPENROUTER_MODEL,
      status: classified.code as AiConnectionCode,
      message: classified.message,
      lastCheckedAt: new Date().toISOString(),
    };
  }
}

export async function processCustomerMessage(
  input: {
    customerName?: string | null;
    message: string;
  },
  customClient?: OpenRouterLikeClient,
) {
  if (!env.OPENROUTER_API_KEY && !customClient) {
    throw new AiServiceError(
      'OPENROUTER_API_KEY is missing on the server. Add your OpenRouter API key to server/.env or use Manual Quotation mode.',
      'MISSING_API_KEY',
      503,
      { model: env.OPENROUTER_MODEL, fallbackAvailable: true },
    );
  }

  const client = customClient ?? createOpenRouterClient();

  const toolsUsed: ToolExecutionRecord[] = [];
  const userPrompt = input.customerName?.trim()
    ? `Customer Name: ${input.customerName.trim()}\nCustomer Message: ${input.message.trim()}`
    : `Customer Message: ${input.message.trim()}`;

  const messages: ChatCompletionMessageParam[] = [
    { role: 'system', content: SYSTEM_INSTRUCTION },
    { role: 'user', content: userPrompt },
  ];

  let finalRawText = '';
  const maxTurns = 5;

  try {
    for (let turn = 0; turn < maxTurns; turn++) {
      const completion = await withTimeout(
        client.chat.completions.create({
          model: env.OPENROUTER_MODEL,
          messages,
          tools: TOOL_DEFINITIONS,
          temperature: 0.1,
        }),
        env.OPENROUTER_TIMEOUT_MS,
      );

      const assistantMessage = completion.choices[0]?.message;
      const toolCalls = assistantMessage?.tool_calls;

      if (toolCalls && toolCalls.length > 0) {
        messages.push({
          role: 'assistant',
          content: assistantMessage.content ?? null,
          tool_calls: toolCalls,
        });

        for (const tc of toolCalls) {
          if (tc.type !== 'function') continue;

          const parsedArgs = safeParseToolArguments(tc.function.arguments);
          const { output, args, summary } = await executeBackendTool(
            tc.function.name,
            parsedArgs,
          );

          toolsUsed.push({
            tool: tc.function.name,
            args,
            resultSummary: summary,
          });

          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(output),
          });
        }
        continue;
      }

      finalRawText = assistantMessage?.content ?? '';
      break;
    }

    lastObservedError = null;
  } catch (err) {
    throw classifyAiError(err);
  }

  const parsed = parseStructuredOutput(finalRawText);

  let quotation = null;
  if (!parsed.needsClarification && parsed.requestedItems.length > 0) {
    const productIds = parsed.requestedItems.map((i) => i.productId);
    const existingProducts = await prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true },
    });
    const validIds = new Set(existingProducts.map((p) => p.id));
    const validItems = parsed.requestedItems.filter((item) => validIds.has(item.productId));

    if (validItems.length > 0) {
      quotation = await createQuotation({
        customerName: input.customerName ?? null,
        customerMessage: input.message,
        items: validItems,
        source: 'AI',
        suggestedReply: parsed.whatsappReply,
      });
    }
  }

  const agentLog = await prisma.agentLog.create({
    data: {
      customerMessage: input.message.trim(),
      toolsUsed: JSON.stringify(toolsUsed),
      agentReply: parsed.whatsappReply,
    },
  });

  return {
    agentLogId: agentLog.id,
    model: env.OPENROUTER_MODEL,
    intent: parsed.intent,
    needsClarification: parsed.needsClarification,
    clarificationReason: parsed.clarificationReason,
    whatsappReply: quotation?.suggestedReply ?? parsed.whatsappReply,
    notes: parsed.notes,
    toolsUsed,
    quotation,
  };
}
