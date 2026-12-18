import {
  AlertTriangle,
  Bot,
  CreditCard,
  LayoutDashboard,
  MessageSquareText,
  Package,
  RefreshCw,
  ShieldCheck,
  Store,
  TrendingUp,
} from 'lucide-react';
import { formatNaira } from '../../lib/format';
import type { AiStatusState, DashboardSummary } from '../../types';

export type AppViewMode = 'vendor' | 'customer';

interface DashboardHeaderProps {
  viewMode: AppViewMode;
  onChangeViewMode: (mode: AppViewMode) => void;
  summary: DashboardSummary | null;
  aiStatus: AiStatusState | null;
  verifyingAi: boolean;
  onVerifyAi: () => void;
  onRefresh: () => void;
}

export function DashboardHeader({
  viewMode,
  onChangeViewMode,
  summary,
  aiStatus,
  verifyingAi,
  onVerifyAi,
  onRefresh,
}: DashboardHeaderProps) {
  const aiReady = aiStatus?.status === 'READY';

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-800 text-white shadow-sm">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                  KasuwaAgent
                </h1>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-700/15">
                  Ilorin Markets
                </span>
              </div>
              <p className="text-xs text-slate-500 sm:text-sm">
                Mandate Market &amp; Oja Oba — AI Sales, Quotations &amp; Inventory Assistant
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Top-navbar toggle between Vendor Dashboard and Customer Storefront Chat */}
            <div
              role="group"
              aria-label="View mode toggle"
              className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1"
            >
              <button
                type="button"
                onClick={() => onChangeViewMode('vendor')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  viewMode === 'vendor'
                    ? 'bg-white text-emerald-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                Vendor Dashboard
              </button>
              <button
                type="button"
                onClick={() => onChangeViewMode('customer')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  viewMode === 'customer'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MessageSquareText className="h-3.5 w-3.5" />
                Customer Storefront Chat
              </button>
            </div>

            {viewMode === 'vendor' && (
              <>
                <div
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                    aiReady
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                  title={aiStatus?.message}
                >
                  <Bot className="h-3.5 w-3.5" />
                  <span>
                    {aiReady
                      ? `AI Ready (${aiStatus?.model})`
                      : `AI: ${aiStatus?.status ?? 'CHECKING'} (Manual Active)`}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onVerifyAi}
                  disabled={verifyingAi}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                  {verifyingAi ? 'Checking AI...' : 'Verify AI'}
                </button>

                <button
                  type="button"
                  onClick={onRefresh}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  aria-label="Refresh dashboard data"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>
              </>
            )}
          </div>
        </div>

        {/* 4 Core KPI Cards (Vendor Dashboard Only) */}
        {viewMode === 'vendor' && (
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Total Sales Today</span>
                <TrendingUp className="h-4 w-4 text-emerald-700" />
              </div>
              <p className="mt-1.5 text-xl font-extrabold text-slate-900 sm:text-2xl">
                {summary ? formatNaira(summary.salesToday) : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary
                  ? `${summary.ordersTodayCount} order(s) • Week: ${formatNaira(summary.salesThisWeek)}`
                  : 'Loading...'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Outstanding Credit</span>
                <CreditCard className="h-4 w-4 text-amber-600" />
              </div>
              <p
                className={`mt-1.5 text-xl font-extrabold sm:text-2xl ${
                  (summary?.outstandingCredit ?? 0) > 0 ? 'text-amber-700' : 'text-slate-900'
                }`}
              >
                {summary ? formatNaira(summary.outstandingCredit) : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary
                  ? `${summary.outstandingCreditCount} unpaid credit order(s)`
                  : 'Loading...'}
              </p>
            </div>

            <div
              className={`rounded-2xl border p-4 ${
                (summary?.lowStockCount ?? 0) > 0
                  ? 'border-rose-200 bg-rose-50/60'
                  : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                <span>Low-Stock Products</span>
                <AlertTriangle
                  className={`h-4 w-4 ${
                    (summary?.lowStockCount ?? 0) > 0 ? 'text-rose-600' : 'text-slate-400'
                  }`}
                />
              </div>
              <p
                className={`mt-1.5 text-xl font-extrabold sm:text-2xl ${
                  (summary?.lowStockCount ?? 0) > 0 ? 'text-rose-700' : 'text-slate-900'
                }`}
              >
                {summary ? summary.lowStockCount : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary
                  ? `${summary.outOfStockCount} out of stock right now`
                  : 'Loading...'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Inventory Products</span>
                <Package className="h-4 w-4 text-emerald-700" />
              </div>
              <p className="mt-1.5 text-xl font-extrabold text-slate-900 sm:text-2xl">
                {summary ? summary.totalProducts : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary ? `${summary.totalOrdersCount} total recorded order(s)` : 'Loading...'}
              </p>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
