import { useState } from 'react';
import { Calculator, Plus, Trash2 } from 'lucide-react';
import { formatNaira } from '../../lib/format';
import type { Product } from '../../types';

interface ManualQuotationPanelProps {
  products: Product[];
  submitting: boolean;
  aiUnavailable: boolean;
  onCreateQuotation: (data: {
    customerName?: string;
    items: Array<{ productId: number; quantity: number }>;
  }) => Promise<void>;
}

export function ManualQuotationPanel({
  products,
  submitting,
  aiUnavailable,
  onCreateQuotation,
}: ManualQuotationPanelProps) {
  const [customerName, setCustomerName] = useState('');
  const [search, setSearch] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<number>(products[0]?.id ?? 0);
  const [quantity, setQuantity] = useState<number>(1);
  const [cart, setCart] = useState<Array<{ productId: number; quantity: number }>>([]);

  const filteredProducts = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.unit.toLowerCase().includes(q) ||
      p.aliases.some((a) => a.toLowerCase().includes(q))
    );
  });

  const activeProductId =
    filteredProducts.some((p) => p.id === selectedProductId)
      ? selectedProductId
      : filteredProducts[0]?.id ?? 0;

  const handleAddLine = () => {
    if (!activeProductId || quantity <= 0) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === activeProductId);
      if (existing) {
        return prev.map((i) =>
          i.productId === activeProductId
            ? { ...i, quantity: i.quantity + quantity }
            : i,
        );
      }
      return [...prev, { productId: activeProductId, quantity }];
    });
    setQuantity(1);
  };

  const handleRemoveLine = (productId: number) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  };

  const handleGenerate = async () => {
    if (cart.length === 0) return;
    await onCreateQuotation({
      customerName: customerName.trim() || undefined,
      items: cart,
    });
    setCart([]);
    setCustomerName('');
  };

  const productMap = new Map(products.map((p) => [p.id, p]));
  const estimatedTotal = cart.reduce((sum, item) => {
    const p = productMap.get(item.productId);
    return sum + (p ? p.priceNaira * item.quantity : 0);
  }, 0);

  return (
    <section
      className={`rounded-2xl border bg-white p-5 shadow-2xs ${
        aiUnavailable ? 'border-amber-300 ring-1 ring-amber-200' : 'border-slate-200'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Calculator className="h-4 w-4 text-emerald-700" />
            Manual Quotation Builder
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {aiUnavailable
              ? 'AI fallback active: search products and generate a backend-verified quotation directly.'
              : 'Create a backend-calculated quotation manually without using AI.'}
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
          Manual Mode
        </span>
      </div>

      <div className="mt-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Customer Name (Optional)
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Baba Tunde"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Filter Product / Alias
            </label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search rice, ororo, ewa, semo..."
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            value={activeProductId}
            onChange={(e) => setSelectedProductId(Number(e.target.value))}
            className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
          >
            {filteredProducts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.unit}) — {formatNaira(p.priceNaira)} [Stock: {p.stockQty}]
              </option>
            ))}
          </select>

          <input
            type="number"
            min={1}
            value={quantity}
            onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm sm:w-24 focus:border-emerald-600 focus:outline-none"
            aria-label="Quantity"
          />

          <button
            type="button"
            onClick={handleAddLine}
            disabled={!activeProductId}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-700 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Item
          </button>
        </div>

        {cart.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <ul className="space-y-2">
              {cart.map((item) => {
                const p = productMap.get(item.productId);
                if (!p) return null;
                return (
                  <li
                    key={item.productId}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">
                        {item.quantity}x {p.name}
                      </span>{' '}
                      <span className="text-slate-500">
                        @ {formatNaira(p.priceNaira)} ={' '}
                        {formatNaira(p.priceNaira * item.quantity)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveLine(item.productId)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-rose-600 cursor-pointer"
                      aria-label={`Remove ${p.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2.5">
              <span className="text-xs font-semibold text-slate-600">
                Preview Total: <strong className="text-slate-900">{formatNaira(estimatedTotal)}</strong>
              </span>
              <button
                type="button"
                onClick={() => void handleGenerate()}
                disabled={submitting}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Generating...' : 'Generate Manual Quotation'}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
