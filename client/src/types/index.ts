export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
export type PaymentStatus = 'PAID' | 'CREDIT';
export type QuotationStatus = 'PENDING' | 'APPROVED' | 'EXPIRED' | 'REJECTED';
export type AvailabilityStatus = 'AVAILABLE' | 'PARTIAL' | 'UNAVAILABLE';
export type ItemAvailabilityStatus =
  | 'IN_STOCK'
  | 'LOW_STOCK'
  | 'INSUFFICIENT_STOCK'
  | 'OUT_OF_STOCK';

export interface Product {
  id: number;
  name: string;
  aliases: string[];
  unit: string;
  priceNaira: number;
  stockQty: number;
  lowStockLimit: number;
  stockStatus: StockStatus;
  isLowStock: boolean;
  isOutOfStock: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: number;
  productId: number;
  type: 'SALE' | 'RESTOCK' | 'ADJUSTMENT';
  quantity: number;
  note: string;
  createdAt: string;
  product: {
    id: number;
    name: string;
    unit: string;
  };
}

export interface QuotationItem {
  id: number;
  productId: number;
  productName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  currentPrice: number;
  subtotal: number;
  currentStock: number;
  availabilityStatus: ItemAvailabilityStatus;
}

export interface Quotation {
  id: string;
  customerName: string | null;
  customerMessage: string | null;
  grandTotal: number;
  availabilityStatus: AvailabilityStatus;
  status: QuotationStatus;
  source: 'AI' | 'MANUAL';
  suggestedReply: string | null;
  createdAt: string;
  expiresAt: string;
  updatedAt: string;
  items: QuotationItem[];
}

export interface OrderItem {
  id: number;
  orderId: number;
  productId: number;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  product: {
    id: number;
    name: string;
    unit: string;
    stockQty: number;
    lowStockLimit: number;
  };
}

export interface Order {
  id: number;
  customerId: number;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  quotationId: string | null;
  createdAt: string;
  updatedAt: string;
  customer: {
    id: number;
    name: string;
    phone: string | null;
  };
  items: OrderItem[];
}

export interface AiStatusState {
  configured: boolean;
  model: string;
  status:
    | 'READY'
    | 'MISSING_API_KEY'
    | 'INVALID_API_KEY'
    | 'RATE_LIMITED'
    | 'QUOTA_EXCEEDED'
    | 'MODEL_UNSUPPORTED'
    | 'NETWORK_ERROR'
    | 'AI_TIMEOUT'
    | 'AI_ERROR';
  message: string;
  lastCheckedAt: string | null;
}

export interface ToolExecutionRecord {
  tool: string;
  args: Record<string, unknown>;
  resultSummary: string;
}

export interface AssistantResponse {
  agentLogId: number;
  model: string;
  intent: 'QUOTATION' | 'CLARIFICATION' | 'UNAVAILABLE' | 'GENERAL';
  needsClarification: boolean;
  clarificationReason: string | null;
  whatsappReply: string;
  notes: string;
  toolsUsed: ToolExecutionRecord[];
  quotation: Quotation | null;
}

export interface BestSellingProduct {
  productId: number;
  name: string;
  unit: string;
  totalQtySold: number;
  totalRevenue: number;
}

export interface ActivityItem {
  id: string;
  kind: 'ORDER' | 'STOCK' | 'AI';
  title: string;
  subtitle: string;
  amountNaira?: number;
  badge?: string;
  createdAt: string;
}

export interface DashboardSummary {
  salesToday: number;
  paidSalesToday: number;
  creditSalesToday: number;
  salesThisWeek: number;
  ordersTodayCount: number;
  totalOrdersCount: number;
  outstandingCredit: number;
  outstandingCreditCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalProducts: number;
  lowStockProducts: Product[];
  bestSellingProducts: BestSellingProduct[];
  recentActivity: ActivityItem[];
}

export interface AgentLog {
  id: number;
  customerMessage: string;
  toolsUsed: ToolExecutionRecord[];
  agentReply: string;
  createdAt: string;
}
