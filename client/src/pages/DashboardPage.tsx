import { useState } from 'react';
import { BarChart3, Bot, Package, Receipt } from 'lucide-react';
import { ToastBanner, type ToastMessage } from '../components/ToastBanner';
import { AiAssistantPanel } from '../features/assistant/AiAssistantPanel';
import { CustomerStorefrontChat } from '../features/assistant/CustomerStorefrontChat';
import { BusinessInsights } from '../features/dashboard/BusinessInsights';
import { CustomerHistory } from '../features/dashboard/CustomerHistory';
import { DashboardHeader, type AppViewMode } from '../features/dashboard/DashboardHeader';
import { InventorySection } from '../features/inventory/InventorySection';
import { OrdersLedgerSection } from '../features/orders/OrdersLedgerSection';
import { useKasuwaData } from '../hooks/useKasuwaData';
import { api, ApiClientError } from '../services/api';
import type { AssistantResponse, Order, PaymentStatus, Quotation } from '../types';

type ActiveTab = 'assistant' | 'inventory' | 'orders' | 'insights' | 'history';

export function DashboardPage() {
  const {
    summary,
    products,
    orders,
    quotations,
    movements,
    agentLogs,
    aiStatus,
    loading,
    error,
    refreshAll,
    verifyAi,
  } = useKasuwaData();

  const [viewMode, setViewMode] = useState<AppViewMode>('vendor');
  const [activeTab, setActiveTab] = useState<ActiveTab>('assistant');
  const [activeQuotation, setActiveQuotation] = useState<Quotation | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [lastAssistantResult, setLastAssistantResult] = useState<AssistantResponse | null>(null);

  const [processingAi, setProcessingAi] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [verifyingAi, setVerifyingAi] = useState(false);
  const [aiErrorMessage, setAiErrorMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (type: ToastMessage['type'], message: string) => {
    setToast({ id: String(Date.now()), type, message });
  };

  const handleVerifyAi = async () => {
    setVerifyingAi(true);
    try {
      const status = await verifyAi();
      showToast(
        status.status === 'READY' ? 'success' : 'info',
        status.message,
      );
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'AI verification failed.';
      showToast('error', msg);
    } finally {
      setVerifyingAi(false);
    }
  };

  const handleProcessMessage = async (data: { customerName?: string; message: string }) => {
    setProcessingAi(true);
    setAiErrorMessage(null);
    setConfirmedOrder(null);
    try {
      const res = await api.sendAssistantMessage(data);
      setLastAssistantResult(res);
      if (res.quotation) {
        setActiveQuotation(res.quotation);
      }
      await refreshAll();
      showToast(
        'success',
        res.quotation
          ? 'Quotation prepared from live inventory.'
          : 'AI response ready (no quotation created yet).',
      );
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : 'AI request failed. Use Manual Quotation below.';
      setAiErrorMessage(msg);
      showToast('error', msg);
      await refreshAll();
    } finally {
      setProcessingAi(false);
    }
  };

  const handleCreateManualQuotation = async (data: {
    customerName?: string;
    items: Array<{ productId: number; quantity: number }>;
  }) => {
    setSubmittingOrder(true);
    setConfirmedOrder(null);
    try {
      const res = await api.createQuotation({
        customerName: data.customerName,
        items: data.items,
        source: 'MANUAL',
      });
      setActiveQuotation(res.quotation);
      await refreshAll();
      showToast('success', 'Manual quotation generated with verified backend prices.');
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Could not create quotation.';
      showToast('error', msg);
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleApproveOrder = async (params: {
    quotationId: string;
    customerName?: string;
    customerPhone?: string;
    paymentStatus: PaymentStatus;
    idempotencyKey: string;
  }) => {
    setSubmittingOrder(true);
    try {
      const res = await api.createOrder(params);
      setConfirmedOrder(res.order);
      setActiveQuotation((prev) =>
        prev && prev.id === params.quotationId ? { ...prev, status: 'APPROVED' } : prev,
      );
      await refreshAll();
      showToast(
        'success',
        `Order #${res.order.id} approved (${res.order.paymentStatus}) and inventory updated.`,
      );
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to approve order.';
      showToast('error', msg);
      await refreshAll();
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleRejectQuotation = async (quotationId: string) => {
    setSubmittingOrder(true);
    try {
      const res = await api.rejectQuotation(quotationId);
      setActiveQuotation(res.quotation);
      await refreshAll();
      showToast('info', 'Quotation rejected. No stock was deducted.');
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Could not reject quotation.';
      showToast('error', msg);
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCreateProduct = async (data: {
    name: string;
    aliases: string[];
    unit: string;
    priceNaira: number;
    stockQty: number;
    lowStockLimit: number;
  }) => {
    try {
      const res = await api.createProduct(data);
      await refreshAll();
      showToast('success', `Added "${res.product.name}" to inventory.`);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to create product.';
      showToast('error', msg);
      throw err;
    }
  };

  const handleUpdateProduct = async (
    id: number,
    data: {
      name?: string;
      aliases?: string[];
      unit?: string;
      lowStockLimit?: number;
      stockQty?: number;
      adjustmentNote?: string;
    },
  ) => {
    try {
      const res = await api.updateProduct(id, data);
      await refreshAll();
      showToast('success', `Updated "${res.product.name}".`);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to update product.';
      showToast('error', msg);
      throw err;
    }
  };

  const handleUpdatePrice = async (id: number, priceNaira: number) => {
    try {
      const res = await api.updateProductPrice(id, priceNaira);
      await refreshAll();
      showToast('success', `Updated price for "${res.product.name}".`);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to update price.';
      showToast('error', msg);
      throw err;
    }
  };

  const handleRestock = async (id: number, quantity: number, note?: string) => {
    try {
      const res = await api.restockProduct(id, quantity, note);
      await refreshAll();
      showToast(
        'success',
        `Restocked "${res.product.name}" (+${quantity}). New stock: ${res.product.stockQty}.`,
      );
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Restock failed.';
      showToast('error', msg);
      throw err;
    }
  };

  const handleMarkPaid = async (orderId: number) => {
    try {
      await api.markOrderPaid(orderId);
      await refreshAll();
      showToast('success', `Order #${orderId} marked as PAID.`);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Could not update payment status.';
      showToast('error', msg);
    }
  };

  const handleChangeViewMode = (mode: AppViewMode) => {
    setViewMode(mode);
    if (mode === 'vendor') {
      void refreshAll();
    }
  };

  const handleStorefrontQuotationCreated = async (quotation: Quotation) => {
    setConfirmedOrder(null);
    setActiveQuotation(quotation);
    await refreshAll();
    showToast(
      'success',
      `Customer quotation (${quotation.id.slice(0, 8)}) saved as PENDING for vendor approval.`,
    );
  };

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof Bot;
    badge?: number;
  }> = [
    { id: 'assistant', label: 'AI Assistant', icon: Bot },
    {
      id: 'inventory',
      label: 'Inventory',
      icon: Package,
      badge: summary?.lowStockCount || undefined,
    },
    {
      id: 'orders',
      label: 'Orders & Credit',
      icon: Receipt,
      badge: summary?.outstandingCreditCount || undefined,
    },
    { id: 'insights', label: 'Insights & Activity', icon: BarChart3 },
    { id: 'history', label: 'Customer History', icon: Bot },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-20 md:pb-10">
      <DashboardHeader
        viewMode={viewMode}
        onChangeViewMode={handleChangeViewMode}
        summary={summary}
        aiStatus={aiStatus}
        verifyingAi={verifyingAi}
        onVerifyAi={() => void handleVerifyAi()}
        onRefresh={() => void refreshAll()}
      />

      {/* Desktop/Tablet Navigation (Vendor Dashboard Only) */}
      {viewMode === 'vendor' && (
        <nav className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition cursor-pointer ${
                    active
                      ? 'border-emerald-700 text-emerald-800'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 lg:px-8">
        {toast && <ToastBanner toast={toast} onDismiss={() => setToast(null)} />}

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            <strong>Backend Connection Error:</strong> {error}
          </div>
        )}

        {loading && !summary ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Loading KasuwaAgent store data...
          </div>
        ) : viewMode === 'customer' ? (
          <CustomerStorefrontChat
            products={products}
            aiStatus={aiStatus}
            onQuotationCreated={handleStorefrontQuotationCreated}
            onSwitchToVendor={() => {
              setActiveTab('assistant');
              handleChangeViewMode('vendor');
            }}
          />
        ) : (
          <>
            {activeTab === 'assistant' && (
              <AiAssistantPanel
                products={products}
                quotations={quotations}
                aiStatus={aiStatus}
                activeQuotation={activeQuotation}
                confirmedOrder={confirmedOrder}
                lastAssistantResult={lastAssistantResult}
                onSelectQuotation={(q) => {
                  setConfirmedOrder(null);
                  setActiveQuotation(q);
                }}
                onProcessMessage={handleProcessMessage}
                onCreateManualQuotation={handleCreateManualQuotation}
                onApproveOrder={handleApproveOrder}
                onRejectQuotation={handleRejectQuotation}
                processingAi={processingAi}
                submittingOrder={submittingOrder}
                aiErrorMessage={aiErrorMessage}
              />
            )}

            {activeTab === 'inventory' && (
              <InventorySection
                products={products}
                movements={movements}
                onCreateProduct={handleCreateProduct}
                onUpdateProduct={handleUpdateProduct}
                onUpdatePrice={handleUpdatePrice}
                onRestock={handleRestock}
              />
            )}

            {activeTab === 'orders' && (
              <OrdersLedgerSection
                orders={orders}
                outstandingCredit={summary?.outstandingCredit ?? 0}
                onMarkPaid={handleMarkPaid}
              />
            )}

            {activeTab === 'insights' && (
              <BusinessInsights
                summary={summary}
                onGoToInventory={() => setActiveTab('inventory')}
              />
            )}

            {activeTab === 'history' && (
              <CustomerHistory 
                agentLogs={agentLogs} 
                orders={orders} 
                quotations={quotations} 
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation (Vendor Dashboard Only) */}
      {viewMode === 'vendor' && (
        <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-slate-200 bg-white md:hidden">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center justify-center py-2.5 text-[11px] font-semibold cursor-pointer ${
                  active ? 'text-emerald-800' : 'text-slate-500'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="mt-0.5 truncate">{item.label.split(' ')[0]}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute top-1.5 right-4 rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
