import { Activity, AlertTriangle, Award, Bot, Package, Receipt } from 'lucide-react';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDateTime, formatNaira } from '../../lib/format';
import type { DashboardSummary } from '../../types';

interface BusinessInsightsProps {
  summary: DashboardSummary | null;
  onGoToInventory: () => void;
}

export function BusinessInsights({ summary, onGoToInventory }: BusinessInsightsProps) {
  if (!summary) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Loading business insights...
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      {/* Left: Sales Breakdown + Best Sellers */}
      <div className="space-y-5 lg:col-span-1">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Award className="h-4 w-4 text-emerald-700" />
            Best-Selling Products
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Calculated live from recorded orders
          </p>

          {summary.bestSellingProducts.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
              No sales recorded yet. Approve an order from the Assistant tab to see sales leaders.
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {summary.bestSellingProducts.map((item, idx) => (
                <li
                  key={item.productId}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5"
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {idx + 1}. {item.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.totalQtySold} {item.unit}(s) sold
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-emerald-800">
                    {formatNaira(item.totalRevenue)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4 text-xs">
            <div className="rounded-xl bg-emerald-50 p-2.5">
              <span className="text-emerald-700">Paid Today</span>
              <p className="mt-0.5 text-sm font-bold text-emerald-900">
                {formatNaira(summary.paidSalesToday)}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50 p-2.5">
              <span className="text-amber-700">Credit Today</span>
              <p className="mt-0.5 text-sm font-bold text-amber-900">
                {formatNaira(summary.creditSalesToday)}
              </p>
            </div>
          </div>
        </section>

        {/* Low Stock Alert Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Smart Inventory Alerts
            </h2>
            <button
              type="button"
              onClick={onGoToInventory}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
            >
              Manage Stock →
            </button>
          </div>

          {summary.lowStockProducts.length === 0 ? (
            <div className="mt-3 rounded-xl bg-emerald-50 p-4">
              <p className="text-xs font-semibold text-emerald-800">
                ✅ All products are comfortably above their low-stock thresholds.
              </p>
            </div>
          ) : (
            <div className="mt-3 space-y-2.5">
              {summary.lowStockProducts
                .sort((a, b) => {
                  // Sort by criticality: out of stock first, then by stock level
                  if (a.stockQty <= 0 && b.stockQty > 0) return -1;
                  if (a.stockQty > 0 && b.stockQty <= 0) return 1;
                  return a.stockQty - b.stockQty;
                })
                .map((product) => {
                  const isOutOfStock = product.stockQty <= 0;
                  const isLowStock = product.stockQty <= product.lowStockLimit;
                  
                  return (
                    <div
                      key={product.id}
                      className={`flex items-center justify-between rounded-xl px-3 py-2 ${
                        isOutOfStock
                          ? 'border border-rose-200/80 bg-rose-50/50'
                          : 'border border-amber-200/80 bg-amber-50/50'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <p className="truncate text-sm font-semibold text-slate-900">{product.name}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-slate-600">
                            Current: <strong>{product.stockQty}</strong> {product.unit}
                          </span>
                          <span className="text-slate-400">•</span>
                          <span className="text-slate-600">
                            Threshold: <strong>{product.lowStockLimit}</strong> {product.unit}
                          </span>
                        </div>
                      </div>
                      <StatusBadge
                        label={
                          isOutOfStock
                            ? 'Out of Stock'
                            : isLowStock
                              ? 'Low Stock'
                              : 'Normal'
                        }
                        tone={isOutOfStock ? 'rose' : isLowStock ? 'amber' : 'emerald'}
                      />
                    </div>
                  );
                })}
            </div>
          )}
        </section>
      </div>

      {/* Right: Business Activity Timeline */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-2">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Activity className="h-4 w-4 text-emerald-700" />
              Recent Business Activity
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Live feed of approved orders, stock movements, and AI assistant interactions
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const startDate = new Date();
              startDate.setDate(startDate.getDate() - 30);
              const endDate = new Date();
              window.open(`/api/export/sales-report.csv?startDate=${startDate.toISOString().split('T')[0]}&endDate=${endDate.toISOString().split('T')[0]}`, '_blank');
            }}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer"
          >
            Export CSV
          </button>
        </div>

        {summary.recentActivity.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
            No business activity recorded yet.
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {summary.recentActivity.map((item) => {
              const Icon =
                item.kind === 'ORDER' ? Receipt : item.kind === 'STOCK' ? Package : Bot;
              const badgeTone =
                item.badge === 'PAID' || item.badge === 'RESTOCK'
                  ? 'emerald'
                  : item.badge === 'CREDIT' || item.badge === 'ADJUSTMENT'
                    ? 'amber'
                    : item.badge === 'SALE'
                      ? 'sky'
                      : 'slate';

              return (
                <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                        {item.badge && <StatusBadge label={item.badge} tone={badgeTone} />}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">{item.subtitle}</p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {formatDateTime(item.createdAt)}
                      </p>
                    </div>
                  </div>
                  {item.amountNaira !== undefined && (
                    <span className="shrink-0 text-sm font-bold text-slate-900">
                      {formatNaira(item.amountNaira)}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
