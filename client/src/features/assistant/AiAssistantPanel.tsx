import { useState } from 'react';
import {
  AlertCircle,
  Bot,
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { StatusBadge } from '../../components/StatusBadge';
import { WhatsappReplyActions } from '../../components/WhatsappReplyActions';
import { formatNaira } from '../../lib/format';
import type {
  AiStatusState,
  AssistantResponse,
  Order,
  PaymentStatus,
  Product,
  Quotation,
} from '../../types';
import { ManualQuotationPanel } from './ManualQuotationPanel';
import { QuotationPreviewCard } from './QuotationPreviewCard';

const QUICK_TEST_MESSAGES = [
  'Abeg how much be 2 gallon of Kings oil and 1 bag of rice?',
  'I wan buy 3 carton of Indomie, I go transfer money tomorrow.',
  'Elo ni derica beans? Give me 5, I don pay cash.',
  'Do you have semo in stock?',
];

interface AiAssistantPanelProps {
  products: Product[];
  quotations: Quotation[];
  aiStatus: AiStatusState | null;
  activeQuotation: Quotation | null;
  confirmedOrder: Order | null;
  lastAssistantResult: AssistantResponse | null;
  onSelectQuotation: (quotation: Quotation) => void;
  onProcessMessage: (data: { customerName?: string; message: string }) => Promise<void>;
  onCreateManualQuotation: (data: {
    customerName?: string;
    items: Array<{ productId: number; quantity: number }>;
  }) => Promise<void>;
  onApproveOrder: (params: {
    quotationId: string;
    customerName?: string;
    customerPhone?: string;
    paymentStatus: PaymentStatus;
    idempotencyKey: string;
  }) => Promise<void>;
  onRejectQuotation: (quotationId: string) => Promise<void>;
  processingAi: boolean;
  submittingOrder: boolean;
  aiErrorMessage: string | null;
}

export function AiAssistantPanel({
  products,
  quotations,
  aiStatus,
  activeQuotation,
  confirmedOrder,
  lastAssistantResult,
  onSelectQuotation,
  onProcessMessage,
  onCreateManualQuotation,
  onApproveOrder,
  onRejectQuotation,
  processingAi,
  submittingOrder,
  aiErrorMessage,
}: AiAssistantPanelProps) {
  const [customerName, setCustomerName] = useState('');
  const [message, setMessage] = useState('');

  const aiUnavailable = aiStatus ? aiStatus.status !== 'READY' : false;
  const pendingQuotations = quotations.filter((q) => q.status === 'PENDING');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    await onProcessMessage({
      customerName: customerName.trim() || undefined,
      message: message.trim(),
    });
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left column: Customer Message Input + AI Tool Activity + Manual Fallback */}
      <div className="space-y-5 lg:col-span-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Bot className="h-5 w-5 text-emerald-700" />
                AI Sales Assistant
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Paste a WhatsApp message in English, Nigerian Pidgin, or Yoruba-mixed English.
              </p>
            </div>
            <StatusBadge
              label={aiUnavailable ? 'Fallback Ready' : 'Live Gemini'}
              tone={aiUnavailable ? 'amber' : 'emerald'}
            />
          </div>

          {aiUnavailable && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-bold">AI Connection Status: {aiStatus?.status}</p>
                <p className="mt-0.5">{aiStatus?.message}</p>
              </div>
            </div>
          )}

          {aiErrorMessage && (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div>
                <p className="font-bold">AI Request Error</p>
                <p className="mt-0.5">{aiErrorMessage}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="customer-name-input"
                className="block text-xs font-semibold text-slate-700"
              >
                Customer Name (Optional for enquiries)
              </label>
              <input
                id="customer-name-input"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Iya Tope or Musa"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="customer-message-textarea"
                className="block text-xs font-semibold text-slate-700"
              >
                Customer WhatsApp Message
              </label>
              <textarea
                id="customer-message-textarea"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder='e.g. "Abeg how much be 2 gallon of Kings oil and 1 bag of rice?"'
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            {/* Quick Test Message Chips */}
            <div>
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
                Quick Test Messages
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {QUICK_TEST_MESSAGES.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setMessage(chip)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900 cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={processingAi || message.trim().length < 2}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {processingAi ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Checking Inventory &amp; Drafting Quote...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Process Message
                </>
              )}
            </button>
          </form>

          {/* AI Response & Tool Activity */}
          {lastAssistantResult && (
            <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-emerald-700" />
                  <span className="text-xs font-bold text-slate-800">
                    Suggested WhatsApp Response
                  </span>
                  <StatusBadge label={lastAssistantResult.intent} tone="sky" />
                </div>
                <WhatsappReplyActions text={lastAssistantResult.whatsappReply} />
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
                {lastAssistantResult.whatsappReply}
              </div>

              {lastAssistantResult.needsClarification &&
                lastAssistantResult.clarificationReason && (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                    <strong>Clarification Needed:</strong>{' '}
                    {lastAssistantResult.clarificationReason}
                  </p>
                )}

              {lastAssistantResult.toolsUsed.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    <Wrench className="h-3.5 w-3.5 text-emerald-700" />
                    Agent Tool Activity ({lastAssistantResult.toolsUsed.length})
                  </span>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                    {lastAssistantResult.toolsUsed.map((t, idx) => (
                      <li key={`${t.tool}-${idx}`} className="rounded-lg bg-white px-2.5 py-1.5 ring-1 ring-slate-200/70">
                        <span className="font-mono font-semibold text-emerald-800">{t.tool}</span>
                        <span className="text-slate-500"> — {t.resultSummary}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Manual Quotation Builder Fallback */}
        <ManualQuotationPanel
          products={products}
          submitting={submittingOrder}
          aiUnavailable={aiUnavailable}
          onCreateQuotation={onCreateManualQuotation}
        />
      </div>

      {/* Right column: Quotation Preview + Pending Quotes Switcher */}
      <div className="space-y-5 lg:col-span-6">
        <QuotationPreviewCard
          quotation={activeQuotation}
          confirmedOrder={confirmedOrder}
          submitting={submittingOrder}
          onApprove={onApproveOrder}
          onReject={onRejectQuotation}
        />

        {pendingQuotations.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Pending Saved Quotations ({pendingQuotations.length})
            </h3>
            <div className="mt-2.5 space-y-2">
              {pendingQuotations.slice(0, 6).map((q) => {
                const selected = activeQuotation?.id === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onSelectQuotation(q)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                      selected
                        ? 'border-emerald-600 bg-emerald-50/60'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate font-semibold text-slate-900">
                        {q.customerName || 'Walk-in / Unnamed'} •{' '}
                        <span className="font-normal text-slate-500">
                          {q.items.map((i) => `${i.quantity}x ${i.productName}`).join(', ')}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {q.source} • {q.availabilityStatus}
                      </p>
                    </div>
                    <span className="shrink-0 font-bold text-emerald-800">
                      {formatNaira(q.grandTotal)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
