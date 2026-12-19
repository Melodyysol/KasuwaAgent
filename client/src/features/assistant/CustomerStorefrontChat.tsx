import { useState } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Loader2,
  Plus,
  Send,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  User,
} from 'lucide-react';
import { StatusBadge } from '../../components/StatusBadge';
import { WhatsappReplyActions } from '../../components/WhatsappReplyActions';
import { formatDateTime, formatNaira } from '../../lib/format';
import { api, ApiClientError } from '../../services/api';
import type { AiStatusState, Product, Quotation } from '../../types';

const STOREFRONT_PROMPTS = [
  'Abeg how much be 2 gallon of Kings oil and 1 bag of rice?',
  'I wan buy 3 carton of Indomie, I go transfer money tomorrow.',
  'Elo ni derica beans? Give me 5, I don pay cash.',
  'Do you have semo in stock?',
];

interface ChatTurn {
  id: string;
  sender: 'customer' | 'agent';
  customerName?: string;
  text: string;
  timestamp: string;
  quotation?: Quotation | null;
  needsClarification?: boolean;
}

interface CustomerStorefrontChatProps {
  products: Product[];
  aiStatus: AiStatusState | null;
  onQuotationCreated: (quotation: Quotation) => Promise<void>;
  onSwitchToVendor: () => void;
}

export function CustomerStorefrontChat({
  products,
  aiStatus,
  onQuotationCreated,
  onSwitchToVendor,
}: CustomerStorefrontChatProps) {
  const [customerName, setCustomerName] = useState('');
  const [messageInput, setMessageInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      id: 'welcome-1',
      sender: 'agent',
      text: 'Welcome to KasuwaAgent Storefront (Mandate Market & Oja Oba, Ilorin)! Ask for prices or request items in English, Pidgin, or Yoruba. Your quote will be sent to the store owner for approval.',
      timestamp: new Date().toISOString(),
    },
  ]);

  // Quick storefront basket fallback when OpenRouter AI is unavailable
  const [selectedProductId, setSelectedProductId] = useState<number>(products[0]?.id ?? 0);
  const [qty, setQty] = useState<number>(1);
  const [basket, setBasket] = useState<Array<{ productId: number; quantity: number }>>([]);

  const aiUnavailable = aiStatus ? aiStatus.status !== 'READY' : false;
  const activeProductId = products.some((p) => p.id === selectedProductId)
    ? selectedProductId
    : products[0]?.id ?? 0;

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = messageInput.trim();
    if (trimmed.length < 2) return;

    setErrorMsg(null);
    const customerTurn: ChatTurn = {
      id: `cust-${Date.now()}`,
      sender: 'customer',
      customerName: customerName.trim() || 'Customer',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, customerTurn]);
    setMessageInput('');
    setSending(true);

    try {
      const res = await api.sendAssistantMessage({
        customerName: customerName.trim() || undefined,
        message: trimmed,
      });

      const agentTurn: ChatTurn = {
        id: `agent-${Date.now()}`,
        sender: 'agent',
        text: res.whatsappReply,
        timestamp: new Date().toISOString(),
        quotation: res.quotation,
        needsClarification: res.needsClarification,
      };
      setMessages((prev) => [...prev, agentTurn]);

      if (res.quotation) {
        await onQuotationCreated(res.quotation);
      }
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : 'AI assistant is currently unreachable. Use the Quick Item Request below to submit a quote.';
      setErrorMsg(msg);
    } finally {
      setSending(false);
    }
  };

  const handleAddBasketItem = () => {
    if (!activeProductId || qty <= 0) return;
    setBasket((prev) => {
      const existing = prev.find((i) => i.productId === activeProductId);
      if (existing) {
        return prev.map((i) =>
          i.productId === activeProductId ? { ...i, quantity: i.quantity + qty } : i,
        );
      }
      return [...prev, { productId: activeProductId, quantity: qty }];
    });
    setQty(1);
  };

  const handleSubmitQuickQuote = async () => {
    if (basket.length === 0) return;
    setSending(true);
    setErrorMsg(null);
    try {
      const res = await api.createQuotation({
        customerName: customerName.trim() || undefined,
        items: basket,
        source: 'MANUAL',
      });
      const q = res.quotation;
      setBasket([]);

      setMessages((prev) => [
        ...prev,
        {
          id: `cust-quote-${Date.now()}`,
          sender: 'customer',
          customerName: customerName.trim() || 'Customer',
          text: `Requesting quotation for: ${q.items.map((i) => `${i.quantity}x ${i.productName}`).join(', ')}`,
          timestamp: new Date().toISOString(),
        },
        {
          id: `agent-quote-${Date.now()}`,
          sender: 'agent',
          text:
            q.suggestedReply ||
            `Your quotation (${formatNaira(q.grandTotal)}) has been saved as PENDING for vendor approval.`,
          timestamp: new Date().toISOString(),
          quotation: q,
        },
      ]);

      await onQuotationCreated(q);
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? err.message : 'Unable to submit quotation request.';
      setErrorMsg(msg);
    } finally {
      setSending(false);
    }
  };

  const productMap = new Map(products.map((p) => [p.id, p]));

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Customer Chat Window */}
      <section className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xs lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white">
              <Store className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Customer Storefront Chat</h2>
              <p className="text-xs text-slate-500">
                Ask for prices in English, Pidgin, or Yoruba — quotes go to the vendor for approval
              </p>
            </div>
          </div>

          <StatusBadge
            label={aiUnavailable ? `AI: ${aiStatus?.status}` : 'AI Online'}
            tone={aiUnavailable ? 'amber' : 'emerald'}
          />
        </div>

        {/* Customer Name Bar */}
        <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label
              htmlFor="storefront-customer-name"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
            >
              <User className="h-3.5 w-3.5 text-emerald-700" />
              Your Name (Optional):
            </label>
            <input
              id="storefront-customer-name"
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Alhaja Sadiat"
              className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Chat Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5" style={{ maxHeight: '460px' }}>
          {messages.map((turn) => (
            <div
              key={turn.id}
              className={`flex ${turn.sender === 'customer' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-2xs ${
                  turn.sender === 'customer'
                    ? 'bg-emerald-700 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold opacity-80">
                  {turn.sender === 'customer' ? (
                    <>
                      <User className="h-3 w-3" />
                      <span>{turn.customerName}</span>
                    </>
                  ) : (
                    <>
                      <Bot className="h-3 w-3 text-emerald-700" />
                      <span>KasuwaAgent</span>
                    </>
                  )}
                  <span>• {formatDateTime(turn.timestamp)}</span>
                </div>

                <p className="whitespace-pre-wrap">{turn.text}</p>

                {turn.quotation && (
                  <div className="mt-3 rounded-xl border border-emerald-200 bg-white p-3 text-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        PENDING Quotation Created
                      </span>
                      <StatusBadge label={turn.quotation.status} tone="amber" />
                    </div>
                    <ul className="mt-2 space-y-1 text-xs">
                      {turn.quotation.items.map((item) => (
                        <li key={item.id} className="flex justify-between gap-2">
                          <span>
                            {item.quantity}x {item.productName}
                          </span>
                          <span className="font-semibold">{formatNaira(item.subtotal)}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-xs font-bold">
                      <span>Total</span>
                      <span className="text-emerald-800">
                        {formatNaira(turn.quotation.grandTotal)}
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">
                        Quote ID: <span className="font-mono">{turn.quotation.id.slice(0, 10)}</span>
                      </span>
                      <button
                        type="button"
                        onClick={onSwitchToVendor}
                        className="text-[11px] font-bold text-emerald-700 underline hover:text-emerald-800 cursor-pointer"
                      >
                        Review in Vendor Dashboard →
                      </button>
                    </div>
                  </div>
                )}

                {turn.sender === 'agent' && turn.id !== 'welcome-1' && (
                  <div className="mt-2.5 border-t border-slate-200/70 pt-2">
                    <WhatsappReplyActions text={turn.text} />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {errorMsg && (
          <div className="mx-5 mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Quick Prompts + Chat Composer */}
        <div className="border-t border-slate-200 p-4">
          <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
            {STOREFRONT_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => setMessageInput(prompt)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form onSubmit={handleSendChat} className="flex gap-2">
            <input
              type="text"
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              placeholder="Type your message (e.g. Abeg how much be 2 gallon of Kings oil?)..."
              className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || messageInput.trim().length < 2}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </section>

      {/* Right: Live Store Catalog + Direct Quote Request Builder */}
      <div className="space-y-5 lg:col-span-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ShoppingBag className="h-4 w-4 text-emerald-700" />
            Quick Store Quote Request
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Select items directly to submit a PENDING quotation for vendor approval (works even if AI
            is offline).
          </p>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <select
              value={activeProductId}
              onChange={(e) => setSelectedProductId(Number(e.target.value))}
              className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.unit}) — {formatNaira(p.priceNaira)}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={qty}
              onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:w-20"
            />
            <button
              type="button"
              onClick={handleAddBasketItem}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-700 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>

          {basket.length > 0 && (
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <ul className="space-y-1.5">
                {basket.map((item) => {
                  const p = productMap.get(item.productId);
                  if (!p) return null;
                  return (
                    <li key={item.productId} className="flex items-center justify-between">
                      <span>
                        {item.quantity}x {p.name} ({formatNaira(p.priceNaira * item.quantity)})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setBasket((prev) => prev.filter((b) => b.productId !== item.productId))
                        }
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <button
                type="button"
                disabled={sending}
                onClick={() => void handleSubmitQuickQuote()}
                className="mt-3 w-full rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {sending ? 'Submitting...' : 'Submit PENDING Quotation to Vendor'}
              </button>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h3 className="text-sm font-bold text-slate-900">Available Products &amp; Prices</h3>
          <ul className="mt-3 divide-y divide-slate-100 text-xs">
            {products.map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="font-semibold text-slate-900">{p.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {p.unit} • {p.stockQty > 0 ? `${p.stockQty} available` : 'Out of stock'}
                  </p>
                </div>
                <span className="font-bold text-emerald-800">{formatNaira(p.priceNaira)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
