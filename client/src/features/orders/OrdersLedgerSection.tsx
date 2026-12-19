import { useState } from 'react';
import { CheckCircle2, CreditCard, Receipt } from 'lucide-react';
import { ConfirmModal } from '../../components/ConfirmModal';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDateTime, formatNaira } from '../../lib/format';
import type { Order } from '../../types';

interface OrdersLedgerSectionProps {
  orders: Order[];
  outstandingCredit: number;
  onMarkPaid: (orderId: number) => Promise<void>;
}

export function OrdersLedgerSection({
  orders,
  outstandingCredit,
  onMarkPaid,
}: OrdersLedgerSectionProps) {
  const [filter, setFilter] = useState<'ALL' | 'CREDIT' | 'PAID'>('ALL');
  const [confirmTarget, setConfirmTarget] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);

  const filteredOrders = orders.filter((o) =>
    filter === 'ALL' ? true : o.paymentStatus === filter,
  );

  const handleConfirmPaid = async () => {
    if (!confirmTarget) return;
    setBusy(true);
    try {
      await onMarkPaid(confirmTarget.id);
      setConfirmTarget(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Credit Summary + Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'CREDIT', 'PAID'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                filter === tab
                  ? 'bg-emerald-700 text-white shadow-2xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {tab === 'ALL'
                ? `All Orders (${orders.length})`
                : tab === 'CREDIT'
                  ? `Credit Ledger (${orders.filter((o) => o.paymentStatus === 'CREDIT').length})`
                  : `Paid (${orders.filter((o) => o.paymentStatus === 'PAID').length})`}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs">
          <CreditCard className="h-4 w-4 text-amber-700" />
          <span className="font-medium text-amber-900">Outstanding Credit:</span>
          <strong className="text-sm font-extrabold text-amber-950">
            {formatNaira(outstandingCredit)}
          </strong>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs md:block">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Products</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                  No orders found for this filter.
                </td>
              </tr>
            ) : (
              filteredOrders.map((order) => (
                <tr
                  key={order.id}
                  className={order.paymentStatus === 'CREDIT' ? 'bg-amber-50/35' : ''}
                >
                  <td className="px-4 py-3 font-mono text-xs font-bold text-slate-700">
                    #{order.id}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{order.customer.name}</p>
                    {order.customer.phone && (
                      <p className="text-xs text-slate-500">{order.customer.phone}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    <ul className="space-y-0.5">
                      {order.items.map((item) => (
                        <li key={item.id}>
                          {item.quantity}x {item.product.name} ({formatNaira(item.subtotal)})
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="px-4 py-3 text-right font-extrabold text-slate-900">
                    {formatNaira(order.totalAmount)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      label={order.paymentStatus}
                      tone={order.paymentStatus === 'PAID' ? 'emerald' : 'amber'}
                    />
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {formatDateTime(order.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {order.paymentStatus === 'CREDIT' ? (
                      <button
                        type="button"
                        onClick={() => setConfirmTarget(order)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Paid
                      </button>
                    ) : (
                      <span className="text-xs font-medium text-slate-400">Settled</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Order Cards */}
      <div className="grid grid-cols-1 gap-3 md:hidden">
        {filteredOrders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            <Receipt className="mx-auto h-7 w-7 text-slate-300" />
            <p className="mt-2">No orders found.</p>
          </div>
        ) : (
          filteredOrders.map((order) => (
            <div
              key={order.id}
              className={`rounded-2xl border p-4 shadow-2xs ${
                order.paymentStatus === 'CREDIT'
                  ? 'border-amber-200 bg-amber-50/40'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-mono text-slate-500">Order #{order.id}</p>
                  <h3 className="text-sm font-bold text-slate-900">{order.customer.name}</h3>
                </div>
                <StatusBadge
                  label={order.paymentStatus}
                  tone={order.paymentStatus === 'PAID' ? 'emerald' : 'amber'}
                />
              </div>

              <ul className="mt-2.5 space-y-1 border-t border-slate-200/70 pt-2.5 text-xs text-slate-700">
                {order.items.map((item) => (
                  <li key={item.id} className="flex justify-between">
                    <span>
                      {item.quantity}x {item.product.name}
                    </span>
                    <span className="font-semibold">{formatNaira(item.subtotal)}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5">
                <div>
                  <p className="text-[11px] text-slate-500">{formatDateTime(order.createdAt)}</p>
                  <p className="text-base font-extrabold text-slate-900">
                    {formatNaira(order.totalAmount)}
                  </p>
                </div>

                {order.paymentStatus === 'CREDIT' && (
                  <button
                    type="button"
                    onClick={() => setConfirmTarget(order)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Paid
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <ConfirmModal
        open={Boolean(confirmTarget)}
        title="Confirm Credit Settlement"
        description={
          confirmTarget
            ? `Mark Order #${confirmTarget.id} for ${confirmTarget.customer.name} (${formatNaira(confirmTarget.totalAmount)}) as PAID?`
            : ''
        }
        confirmLabel="Mark as Paid"
        tone="emerald"
        loading={busy}
        onConfirm={() => void handleConfirmPaid()}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
