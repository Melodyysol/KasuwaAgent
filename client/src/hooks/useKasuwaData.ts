import { useCallback, useEffect, useState } from 'react';
import { api, ApiClientError } from '../services/api';
import type {
  AgentLog,
  AiStatusState,
  DashboardSummary,
  Order,
  Product,
  Quotation,
  StockMovement,
} from '../types';

export function useKasuwaData() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [agentLogs, setAgentLogs] = useState<AgentLog[]>([]);
  const [aiStatus, setAiStatus] = useState<AiStatusState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshAll = useCallback(async (dateRange?: { startDate?: string; endDate?: string }) => {
    try {
      setError(null);
      const [sumRes, prodRes, ordRes, quotRes, moveRes, logRes, aiRes] = await Promise.all([
        api.getDashboardSummary(),
        api.getProducts(),
        api.getOrders(),
        api.getQuotations(),
        api.getStockMovements(),
        api.getAgentLogs(dateRange),
        api.getAiStatus(false),
      ]);
      setSummary(sumRes.summary);
      setProducts(prodRes.products);
      setOrders(ordRes.orders);
      setQuotations(quotRes.quotations);
      setMovements(moveRes.movements);
      setAgentLogs(logRes.logs);
      setAiStatus(aiRes.ai);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to reach KasuwaAgent backend API.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const verifyAi = useCallback(async () => {
    const res = await api.getAiStatus(true);
    setAiStatus(res.ai);
    return res.ai;
  }, []);

  return {
    summary,
    products,
    orders,
    quotations,
    movements,
    agentLogs,
    aiStatus,
    setAiStatus,
    loading,
    error,
    refreshAll,
    verifyAi,
  };
}
