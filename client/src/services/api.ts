import type {
  AgentLog,
  AiStatusState,
  AssistantResponse,
  DashboardSummary,
  Order,
  PaymentStatus,
  Product,
  Quotation,
  StockMovement,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || 
                 (typeof window !== 'undefined' ? window.location.origin.replace(/\/$/, '') + '/api' : '/api');

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, status: number, code: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = payload?.error;
    throw new ApiClientError(
      err?.message || `Request failed with status ${res.status}`,
      res.status,
      err?.code || 'REQUEST_FAILED',
      err?.details,
    );
  }

  return payload as T;
}

export const api = {
  getHealth: () =>
    request<{ status: string; ai: AiStatusState }>('/health'),

  getAiStatus: (verify = false) =>
    request<{ ai: AiStatusState }>(`/assistant/status${verify ? '?verify=true' : ''}`),

  getDashboardSummary: () =>
    request<{ summary: DashboardSummary }>('/dashboard/summary'),

  getProducts: (params?: { search?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ products: Product[] }>(`/products${suffix}`);
  },

  createProduct: (data: {
    name: string;
    aliases: string[];
    unit: string;
    priceNaira: number;
    stockQty: number;
    lowStockLimit: number;
  }) =>
    request<{ product: Product }>('/products', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateProduct: (
    id: number,
    data: {
      name?: string;
      aliases?: string[];
      unit?: string;
      lowStockLimit?: number;
      stockQty?: number;
      adjustmentNote?: string;
    },
  ) =>
    request<{ product: Product }>(`/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  updateProductPrice: (id: number, priceNaira: number) =>
    request<{ product: Product }>(`/products/${id}/price`, {
      method: 'PATCH',
      body: JSON.stringify({ priceNaira }),
    }),

  restockProduct: (id: number, quantity: number, note?: string) =>
    request<{ product: Product }>(`/products/${id}/restock`, {
      method: 'POST',
      body: JSON.stringify({ quantity, note }),
    }),

  getStockMovements: (productId?: number) =>
    request<{ movements: StockMovement[] }>(
      productId ? `/products/${productId}/movements` : '/products/movements',
    ),

  sendAssistantMessage: (data: { customerName?: string; message: string }) =>
    request<AssistantResponse>('/assistant/message', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getQuotations: () => request<{ quotations: Quotation[] }>('/quotations'),

  createQuotation: (data: {
    customerName?: string;
    customerMessage?: string;
    items: Array<{ productId: number; quantity: number }>;
    source?: 'MANUAL' | 'AI';
  }) =>
    request<{ quotation: Quotation }>('/quotations', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  rejectQuotation: (id: string) =>
    request<{ quotation: Quotation }>(`/quotations/${id}/reject`, {
      method: 'PATCH',
    }),

  getOrders: (paymentStatus?: PaymentStatus) =>
    request<{ orders: Order[] }>(
      paymentStatus ? `/orders?paymentStatus=${paymentStatus}` : '/orders',
    ),

  createOrder: (data: {
    customerName?: string;
    customerPhone?: string;
    paymentStatus: PaymentStatus;
    quotationId?: string;
    items?: Array<{ productId: number; quantity: number }>;
    idempotencyKey: string;
  }) =>
    request<{ order: Order; idempotentReplay: boolean }>('/orders', {
      method: 'POST',
      headers: {
        'Idempotency-Key': data.idempotencyKey,
      },
      body: JSON.stringify(data),
    }),

  markOrderPaid: (id: number) =>
    request<{ order: Order }>(`/orders/${id}/mark-paid`, {
      method: 'PATCH',
    }),

  getAgentLogs: (params?: { startDate?: string; endDate?: string }) => {
    const qs = new URLSearchParams();
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ logs: AgentLog[] }>(`/agent-logs${suffix}`);
  },
  
  exportSalesReport: (startDate?: string, endDate?: string) => {
    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    return fetch(`${API_BASE}/export/sales-report.csv${queryString}`, {
      method: 'GET',
    });
  },
};
