import { useState } from 'react';
import {
  Edit3,
  History,
  PackagePlus,
  PlusCircle,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { ConfirmModal } from '../../components/ConfirmModal';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDateTime, formatNaira } from '../../lib/format';
import type { Product, StockMovement } from '../../types';

interface InventorySectionProps {
  products: Product[];
  movements: StockMovement[];
  onCreateProduct: (data: {
    name: string;
    aliases: string[];
    unit: string;
    priceNaira: number;
    stockQty: number;
    lowStockLimit: number;
  }) => Promise<void>;
  onUpdateProduct: (
    id: number,
    data: {
      name?: string;
      aliases?: string[];
      unit?: string;
      lowStockLimit?: number;
      stockQty?: number;
      adjustmentNote?: string;
    },
  ) => Promise<void>;
  onUpdatePrice: (id: number, priceNaira: number) => Promise<void>;
  onRestock: (id: number, quantity: number, note?: string) => Promise<void>;
}

export function InventorySection({
  products,
  movements,
  onCreateProduct,
  onUpdateProduct,
  onUpdatePrice,
  onRestock,
}: InventorySectionProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK'>('ALL');
  const [showMovements, setShowMovements] = useState(false);

  // Add Product Form State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newStock, setNewStock] = useState('');
  const [newLowLimit, setNewLowLimit] = useState('5');
  const [newAliases, setNewAliases] = useState('');

  // Price Conflict Dialog State
  const [priceConflict, setPriceConflict] = useState<{
    productId: number;
    existingProductName: string;
    existingPrice: number;
    proposedPrice: number;
  } | null>(null);

  // Restock Modal State
  const [restockTarget, setRestockTarget] = useState<Product | null>(null);
  const [restockQty, setRestockQty] = useState('5');
  const [restockNote, setRestockNote] = useState('');

  // Price Update Modal State
  const [priceTarget, setPriceTarget] = useState<Product | null>(null);
  const [priceInput, setPriceInput] = useState('');
  const [confirmPriceOpen, setConfirmPriceOpen] = useState(false);

  // Edit Details Modal State
  const [editTarget, setEditTarget] = useState<Product | null>(null);
  const [editName, setEditName] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editAliases, setEditAliases] = useState('');
  const [editLowLimit, setEditLowLimit] = useState('5');
  const [editStockQty, setEditStockQty] = useState('0');
  const [editNote, setEditNote] = useState('');
  const [confirmEditOpen, setConfirmEditOpen] = useState(false);

  const [busy, setBusy] = useState(false);

  const filteredProducts = products.filter((p) => {
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.unit.toLowerCase().includes(q) ||
      p.aliases.some((a) => a.toLowerCase().includes(q));

    if (!matchesQuery) return false;
    if (statusFilter === 'LOW_STOCK') return p.isLowStock;
    if (statusFilter === 'OUT_OF_STOCK') return p.isOutOfStock;
    if (statusFilter === 'IN_STOCK') return p.stockStatus === 'IN_STOCK';
    return true;
  });

  const openEditModal = (p: Product) => {
    setEditTarget(p);
    setEditName(p.name);
    setEditUnit(p.unit);
    setEditAliases(p.aliases.join(', '));
    setEditLowLimit(String(p.lowStockLimit));
    setEditStockQty(String(p.stockQty));
    setEditNote('');
  };

  const openPriceModal = (p: Product) => {
    setPriceTarget(p);
    setPriceInput(String(p.priceNaira));
  };

  const handleUpdatePriceFromConflict = async () => {
    if (!priceConflict) return;
    setBusy(true);
    try {
      await onUpdatePrice(priceConflict.productId, priceConflict.proposedPrice);
      setPriceConflict(null);
      setShowAddModal(false);
      setNewName('');
      setNewUnit('');
      setNewPrice('');
      setNewStock('');
      setNewLowLimit('5');
      setNewAliases('');
    } catch (err) {
      console.error('Failed to update price:', err);
    } finally {
      setBusy(false);
    }
  };

  const handleCancelFromConflict = () => {
    setPriceConflict(null);
    setShowAddModal(false);
    setNewName('');
    setNewUnit('');
    setNewPrice('');
    setNewStock('');
    setNewLowLimit('5');
    setNewAliases('');
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onCreateProduct({
        name: newName.trim(),
        unit: newUnit.trim(),
        priceNaira: Math.trunc(Number(newPrice)),
        stockQty: Math.trunc(Number(newStock)),
        lowStockLimit: Math.trunc(Number(newLowLimit)),
        aliases: newAliases
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setShowAddModal(false);
      setNewName('');
      setNewUnit('');
      setNewPrice('');
      setNewStock('');
      setNewLowLimit('5');
      setNewAliases('');
    } catch (err) {
      // Handle specific conflict errors from the enhanced backend logic
      if (err instanceof Error && 'details' in err) {
        const details = (err as any).details;
        if (details?.action === 'USE_EXISTING') {
          // Product exists with same price - show info message
          // The error message will be shown by the parent component
          console.log('Product already exists with same price');
        } else if (details?.action === 'PRICE_CONFLICT') {
          // Product exists with different price - show price conflict dialog
          setPriceConflict({
            productId: details.productId,
            existingProductName: details.existingProductName,
            existingPrice: details.existingPrice,
            proposedPrice: details.proposedPrice,
          });
          return; // Don't close the modal yet
        }
      }
      // Re-throw to let parent handle error display
      throw err;
    } finally {
      setBusy(false);
    }
  };

  const handleRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockTarget) return;
    setBusy(true);
    try {
      await onRestock(
        restockTarget.id,
        Math.trunc(Number(restockQty)),
        restockNote.trim() || undefined,
      );
      setRestockTarget(null);
      setRestockQty('5');
      setRestockNote('');
    } finally {
      setBusy(false);
    }
  };

  const executePriceUpdate = async () => {
    if (!priceTarget) return;
    setBusy(true);
    try {
      await onUpdatePrice(priceTarget.id, Math.trunc(Number(priceInput)));
      setConfirmPriceOpen(false);
      setPriceTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const executeEditUpdate = async () => {
    if (!editTarget) return;
    setBusy(true);
    try {
      await onUpdateProduct(editTarget.id, {
        name: editName.trim(),
        unit: editUnit.trim(),
        aliases: editAliases
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        lowStockLimit: Math.trunc(Number(editLowLimit)),
        stockQty: Math.trunc(Number(editStockQty)),
        adjustmentNote: editNote.trim() || undefined,
      });
      setConfirmEditOpen(false);
      setEditTarget(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products or Pidgin/Yoruba aliases (iresi, ororo, ewa)..."
              className="w-full rounded-xl border border-slate-200 py-2 pr-3 pl-9 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as 'ALL' | 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK',
              )
            }
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-emerald-600 focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="IN_STOCK">In Stock</option>
            <option value="LOW_STOCK">Low Stock Alerts</option>
            <option value="OUT_OF_STOCK">Out of Stock</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMovements((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <History className="h-4 w-4 text-slate-600" />
            {showMovements ? 'Hide Stock History' : 'Stock History'}
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
          >
            <PackagePlus className="h-4 w-4" />
            Add Product
          </button>
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs md:block">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Product &amp; Aliases</th>
              <th className="px-4 py-3">Unit</th>
              <th className="px-4 py-3 text-right">Price</th>
              <th className="px-4 py-3 text-right">Stock</th>
              <th className="px-4 py-3 text-right">Threshold</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredProducts.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">
                  No matching inventory items found.
                </td>
              </tr>
            ) : (
              filteredProducts.map((p) => (
                <tr
                  key={p.id}
                  className={
                    p.isOutOfStock
                      ? 'bg-rose-50/50'
                      : p.isLowStock
                        ? 'bg-amber-50/50'
                        : 'hover:bg-slate-50/70'
                  }
                >
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-900">{p.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {p.aliases.slice(0, 5).join(', ')}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{p.unit}</td>
                  <td className="px-4 py-3 text-right font-bold text-slate-900">
                    {formatNaira(p.priceNaira)}
                  </td>
                  <td className="px-4 py-3 text-right font-extrabold text-slate-900">
                    {p.stockQty}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600">{p.lowStockLimit}</td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      label={
                        p.stockStatus === 'OUT_OF_STOCK'
                          ? 'Out of Stock'
                          : p.stockStatus === 'LOW_STOCK'
                            ? 'Low Stock'
                            : 'In Stock'
                      }
                      tone={
                        p.stockStatus === 'OUT_OF_STOCK'
                          ? 'rose'
                          : p.stockStatus === 'LOW_STOCK'
                            ? 'amber'
                            : 'emerald'
                      }
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setRestockTarget(p);
                          setRestockQty('5');
                          setRestockNote('');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                      >
                        <PlusCircle className="h-3.5 w-3.5" />
                        Restock
                      </button>
                      <button
                        type="button"
                        onClick={() => openPriceModal(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Tag className="h-3.5 w-3.5" />
                        Price
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="grid grid-cols-1 gap-3 md:hidden">
        {filteredProducts.map((p) => (
          <div
            key={p.id}
            className={`rounded-2xl border p-4 shadow-2xs ${
              p.isOutOfStock
                ? 'border-rose-200 bg-rose-50/40'
                : p.isLowStock
                  ? 'border-amber-200 bg-amber-50/40'
                  : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{p.name}</h3>
                <p className="text-xs text-slate-500">{p.unit}</p>
              </div>
              <StatusBadge
                label={
                  p.stockStatus === 'OUT_OF_STOCK'
                    ? 'Out of Stock'
                    : p.stockStatus === 'LOW_STOCK'
                      ? 'Low Stock'
                      : 'In Stock'
                }
                tone={
                  p.stockStatus === 'OUT_OF_STOCK'
                    ? 'rose'
                    : p.stockStatus === 'LOW_STOCK'
                      ? 'amber'
                      : 'emerald'
                }
              />
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-white/80 p-2.5 text-xs ring-1 ring-slate-200/70">
              <div>
                <span className="text-slate-500">Price</span>
                <p className="font-bold text-slate-900">{formatNaira(p.priceNaira)}</p>
              </div>
              <div>
                <span className="text-slate-500">Stock</span>
                <p className="font-bold text-slate-900">{p.stockQty}</p>
              </div>
              <div>
                <span className="text-slate-500">Min Alert</span>
                <p className="font-semibold text-slate-700">{p.lowStockLimit}</p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setRestockTarget(p);
                  setRestockQty('5');
                }}
                className="flex-1 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white"
              >
                + Restock
              </button>
              <button
                type="button"
                onClick={() => openPriceModal(p)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
              >
                Price
              </button>
              <button
                type="button"
                onClick={() => openEditModal(p)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
              >
                Edit
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Stock Movement History */}
      {showMovements && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <History className="h-4 w-4 text-emerald-700" />
            Stock Movement Audit Log ({movements.length})
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2 text-right">Qty Delta</th>
                  <th className="px-3 py-2">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-3 py-2 text-slate-500">{formatDateTime(m.createdAt)}</td>
                    <td className="px-3 py-2 font-semibold text-slate-900">{m.product.name}</td>
                    <td className="px-3 py-2">
                      <StatusBadge
                        label={m.type}
                        tone={
                          m.type === 'RESTOCK'
                            ? 'emerald'
                            : m.type === 'SALE'
                              ? 'sky'
                              : 'amber'
                        }
                      />
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-bold ${
                        m.quantity >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                    </td>
                    <td className="px-3 py-2 text-slate-600">{m.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Add Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Add New Product</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Product Name *</label>
                <input
                  required
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Dangote Sugar 50kg"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Unit *</label>
                  <input
                    required
                    type="text"
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    placeholder="e.g. 50kg bag"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Price (Naira) *
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    step={1}
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    placeholder="e.g. 85000"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Initial Stock Qty *
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    step={1}
                    value={newStock}
                    onChange={(e) => setNewStock(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Low-Stock Threshold *
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    step={1}
                    value={newLowLimit}
                    onChange={(e) => setNewLowLimit(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Aliases (comma-separated English / Pidgin / Yoruba)
                </label>
                <input
                  type="text"
                  value={newAliases}
                  onChange={(e) => setNewAliases(e.target.value)}
                  placeholder="e.g. sugar, suga, iyo oyinbo"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Saving...' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Restock Modal */}
      {restockTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Restock {restockTarget.name}
              </h3>
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Current stock: <strong>{restockTarget.stockQty}</strong> {restockTarget.unit}(s)
            </p>
            <form onSubmit={handleRestockSubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Quantity to Add *
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  step={1}
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Note</label>
                <input
                  type="text"
                  value={restockNote}
                  onChange={(e) => setRestockNote(e.target.value)}
                  placeholder="e.g. Morning delivery from Mandate Market supplier"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRestockTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Restocking...' : 'Confirm Restock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Price Update Modal + Confirm */}
      {priceTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Update Price — {priceTarget.name}
              </h3>
              <button
                type="button"
                onClick={() => setPriceTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Current price: <strong>{formatNaira(priceTarget.priceNaira)}</strong>
            </p>
            <div className="mt-4">
              <label className="block text-xs font-semibold text-slate-700">
                New Unit Price (Naira integer) *
              </label>
              <input
                type="number"
                min={1}
                step={1}
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPriceTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!priceInput || Number(priceInput) <= 0}
                onClick={() => setConfirmPriceOpen(true)}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                Review Price Change
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmPriceOpen}
        title="Confirm Price Change"
        description={
          priceTarget
            ? `Change price of "${priceTarget.name}" from ${formatNaira(priceTarget.priceNaira)} to ${formatNaira(Number(priceInput) || 0)}? All future quotations and orders will use the new price.`
            : ''
        }
        confirmLabel="Update Price"
        tone="amber"
        loading={busy}
        onConfirm={() => void executePriceUpdate()}
        onCancel={() => setConfirmPriceOpen(false)}
      />

      {/* Edit Product Modal + Confirm */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Edit Product — {editTarget.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Unit</label>
                  <input
                    type="text"
                    value={editUnit}
                    onChange={(e) => setEditUnit(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Stock Qty</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={editStockQty}
                    onChange={(e) => setEditStockQty(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Low-Stock Limit
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={editLowLimit}
                    onChange={(e) => setEditLowLimit(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Aliases (comma-separated)
                </label>
                <input
                  type="text"
                  value={editAliases}
                  onChange={(e) => setEditAliases(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Stock Adjustment Note (if changing stock)
                </label>
                <input
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="e.g. Physical shelf recount"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setConfirmEditOpen(true)}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
              >
                Review Changes
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmEditOpen}
        title="Confirm Product Update"
        description={
          editTarget
            ? `Save updates to "${editName}"? Any stock quantity change will be logged in Stock Movements.`
            : ''
        }
        confirmLabel="Save Product"
        tone="amber"
        loading={busy}
        onConfirm={() => void executeEditUpdate()}
        onCancel={() => setConfirmEditOpen(false)}
      />

      {/* Price Conflict Dialog */}
      {priceConflict && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Product Already Exists
              </h3>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              A product named "<strong>{priceConflict.existingProductName}</strong>" already exists but with a different price.
            </p>
            
            <div className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4">
              <div className="flex justify-between">
                <span className="text-sm text-slate-600">Existing Price:</span>
                <span className="font-bold text-slate-900">₦{priceConflict.existingPrice.toLocaleString('en-NG')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-slate-600">Proposed Price:</span>
                <span className="font-bold text-slate-900">₦{priceConflict.proposedPrice.toLocaleString('en-NG')}</span>
              </div>
            </div>
            
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={handleCancelFromConflict}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleUpdatePriceFromConflict()}
                disabled={busy}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Updating...' : 'Update Price'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
