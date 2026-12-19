import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  ShieldCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { StatusBadge } from '../../components/StatusBadge';
import { WhatsappReplyActions } from '../../components/WhatsappReplyActions';
import { createIdempotencyKey, formatDateTime, formatNaira } from '../../lib/format';
import type { Order, PaymentStatus, Quotation } from '../../types';

interface QuotationPreviewCardProps {
  quotation: Quotation | null;
  confirmedOrder: Order | null;
  submitting: boolean;
  onApprove: (params: {
    quotationId: string;
    customerName?: string;
    customerPhone?: string;
    paymentStatus: PaymentStatus;
    idempotencyKey: string;
  }) => Promise<void>;
  onReject: (quotationId: string) => Promise<void>;
}

export function QuotationPreviewCard({
  quotation,
  confirmedOrder,
  submitting,
  onApprove,
  onReject,
}: QuotationPreviewCardProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState('');

  useEffect(() => {
    if (quotation) {
      setCustomerName(quotation.customerName ?? '');
      setCustomerPhone('');
      setPaymentStatus(null);
      setIdempotencyKey(createIdempotencyKey());
    }
  }, [quotation?.id]);

  if (confirmedOrder && (!quotation || quotation.status === 'APPROVED')) {
    return (
      <div className="rounded-2xl border border-emerald-300 bg-emerald-50/70 p-5 shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-emerald-950">
                Order #{confirmedOrder.id} Confirmed
              </h3>
              <StatusBadge
                label={confirmedOrder.paymentStatus}
                tone={confirmedOrder.paymentStatus === 'PAID' ? 'emerald' : 'amber'}
              />
            </div>
            <p className="mt-1 text-sm text-emerald-900">
              Customer: <strong>{confirmedOrder.customer.name}</strong> • Total:{' '}
              <strong>{formatNaira(confirmedOrder.totalAmount)}</strong>
            </p>
            <p className="mt-1 text-xs text-emerald-800">
              Inventory has been deducted atomically and stock movements have been recorded.
            </p>
            <ul className="mt-3 space-y-1 text-xs text-emerald-900">
              {confirmedOrder.items.map((item) => (
                <li key={item.id}>
                  • {item.quantity}x {item.product.name} ({formatNaira(item.unitPrice)}) ={' '}
                  <strong>{formatNaira(item.subtotal)}</strong> (Remaining stock:{' '}
                  {item.product.stockQty})
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    );
  }

  if (!quotation) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
        <ShieldCheck className="mx-auto h-8 w-8 text-slate-300" />
        <h3 className="mt-2 text-sm font-bold text-slate-800">No Active Quotation Yet</h3>
        <p className="mt-1 text-xs text-slate-500">
          Process a customer message with KasuwaAgent or build a Manual Quotation to preview verified
          prices and approve an order.
        </p>
      </div>
    );
  }

  const hasInsufficientStock = quotation.items.some(
    (item) =>
      item.availabilityStatus === 'OUT_OF_STOCK' ||
      item.availabilityStatus === 'INSUFFICIENT_STOCK' ||
      item.currentStock < item.quantity,
  );

  const isPending = quotation.status === 'PENDING';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-slate-900">Quotation Preview</h3>
            <StatusBadge
              label={quotation.source === 'AI' ? 'AI Generated' : 'Manual Quote'}
              tone={quotation.source === 'AI' ? 'sky' : 'slate'}
            />
            <StatusBadge
              label={quotation.status}
              tone={
                quotation.status === 'APPROVED'
                  ? 'emerald'
                  : quotation.status === 'PENDING'
                    ? 'amber'
                    : 'rose'
              }
            />
            <StatusBadge
              label={quotation.availabilityStatus}
              tone={
                quotation.availabilityStatus === 'AVAILABLE'
                  ? 'emerald'
                  : quotation.availabilityStatus === 'PARTIAL'
                    ? 'amber'
                    : 'rose'
              }
            />
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
            <Clock className="h-3.5 w-3.5" />
            ID: <span className="font-mono">{quotation.id.slice(0, 12)}</span> • Expires{' '}
            {formatDateTime(quotation.expiresAt)}
          </p>
        </div>

        <div className="text-right">
          <span className="text-xs font-medium text-slate-500">Backend Grand Total</span>
          <p className="text-xl font-extrabold text-emerald-800">
            {formatNaira(quotation.grandTotal)}
          </p>
        </div>
      </div>

      {hasInsufficientStock && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <div>
            <p className="font-bold">Insufficient Stock Warning</p>
            <p className="mt-0.5">
              One or more items exceed current available stock. Restock inventory or create a revised
              quotation before approving this order.
            </p>
          </div>
        </div>
      )}

      {/* Line Items */}
      <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
        <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
          <thead className="bg-slate-50 font-semibold text-slate-600">
            <tr>
              <th className="px-3 py-2.5">Product</th>
              <th className="px-3 py-2.5 text-right">Qty</th>
              <th className="px-3 py-2.5 text-right">Unit Price</th>
              <th className="px-3 py-2.5 text-right">Subtotal</th>
              <th className="px-3 py-2.5 text-right">Stock</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {quotation.items.map((item) => {
              const shortage = item.currentStock < item.quantity;
              return (
                <tr key={item.id} className={shortage ? 'bg-rose-50/40' : ''}>
                  <td className="px-3 py-2.5">
                    <p className="font-semibold text-slate-900">{item.productName}</p>
                    <p className="text-[11px] text-slate-500">{item.unit}</p>
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                    {item.quantity}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-700">
                    {formatNaira(item.unitPrice)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-slate-900">
                    {formatNaira(item.subtotal)}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <StatusBadge
                      label={
                        item.currentStock <= 0
                          ? 'Out of stock'
                          : shortage
                            ? `Only ${item.currentStock} left`
                            : `${item.currentStock} in stock`
                      }
                      tone={shortage ? 'rose' : item.availabilityStatus === 'LOW_STOCK' ? 'amber' : 'emerald'}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Suggested WhatsApp Reply */}
      {quotation.suggestedReply && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700">WhatsApp-Ready Quotation Reply</span>
            <WhatsappReplyActions text={quotation.suggestedReply} />
          </div>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800">
            {quotation.suggestedReply}
          </pre>
        </div>
      )}

      {/* Vendor Approval Controls */}
      {isPending && (
        <div className="mt-5 space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-700" />
            <h4 className="text-sm font-bold text-slate-900">Vendor Order Approval</h4>
          </div>
          <p className="text-xs text-slate-600">
            Orders are never created automatically. Confirm customer details and select the verified
            payment status before deducting inventory.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Customer Name (Optional)
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Alhaja Sadiat (or Walk-in)"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Phone Number (Optional)
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="e.g. 0803..."
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700">
              Select Verified Payment Status *
            </span>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentStatus('PAID')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition cursor-pointer ${
                  paymentStatus === 'PAID'
                    ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Wallet className="h-4 w-4" />
                PAID (Cash / Transfer)
              </button>
              <button
                type="button"
                onClick={() => setPaymentStatus('CREDIT')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition cursor-pointer ${
                  paymentStatus === 'CREDIT'
                    ? 'border-amber-600 bg-amber-600 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <CreditCard className="h-4 w-4" />
                CREDIT (Pay Later)
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => void onReject(quotation.id)}
              disabled={submitting}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <XCircle className="h-4 w-4 text-rose-600" />
              Reject Quote
            </button>

            <button
              type="button"
              disabled={submitting || !paymentStatus || hasInsufficientStock}
              onClick={() => {
                if (!paymentStatus) return;
                void onApprove({
                  quotationId: quotation.id,
                  customerName: customerName.trim() || undefined,
                  customerPhone: customerPhone.trim() || undefined,
                  paymentStatus,
                  idempotencyKey,
                });
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? 'Creating Order...' : 'Approve & Deduct Stock'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
