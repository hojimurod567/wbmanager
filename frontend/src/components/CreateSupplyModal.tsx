import React, { useState, useEffect } from 'react';
import {
  Package,
  Plus,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import type { Supply } from '../types';
import { api } from '../services/api';

interface CreateSupplyModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedOrderIds: number[];
  onSupplyCreated?: (supplyId: string) => void;
}

export const CreateSupplyModal: React.FC<CreateSupplyModalProps> = ({
  isOpen,
  onClose,
  selectedOrderIds,
  onSupplyCreated,
}) => {
  const [mode, setMode] = useState<'create' | 'add_existing'>('create');
  const [supplyName, setSupplyName] = useState('');
  const [supplies, setSupplies] = useState<Supply[]>([]);
  const [selectedSupplyId, setSelectedSupplyId] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const now = new Date();
      const dateStr = now.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
      const timeStr = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
      setSupplyName(`Поставка от ${dateStr} ${timeStr}`);
      setError(null);
      setSuccessMessage(null);
      loadActiveSupplies();
    }
  }, [isOpen]);

  const loadActiveSupplies = async () => {
    setIsLoading(true);
    try {
      const res = await api.getSupplies(true);
      const active = (res.supplies || []).filter((s: Supply) => !s.done);
      setSupplies(active);
      if (active.length > 0) {
        setSelectedSupplyId(active[0].id);
      }
    } catch {
      // ignore
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateNew = async () => {
    if (selectedOrderIds.length === 0) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await api.createSupplyAndAddOrders(selectedOrderIds, supplyName.trim());
      setSuccessMessage(
        `Поставка ${res.supply_id} дар Wildberries бомуваффақият сохта шуд ва ${res.orders_added} заказ ба он илова гардид!`
      );
      if (onSupplyCreated) {
        onSupplyCreated(res.supply_id);
      }
      setTimeout(() => {
        onClose();
      }, 1800);
    } catch (e: any) {
      setError(e.message || 'Хатогӣ ҳангоми эҷоди поставка дар Wildberries');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddToExisting = async () => {
    if (!selectedSupplyId || selectedOrderIds.length === 0) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await api.addOrdersToSupply(selectedSupplyId, selectedOrderIds);
      setSuccessMessage(
        `${res.orders_added} заказ ба поставка ${selectedSupplyId} илова карда шуд!`
      );
      if (onSupplyCreated) {
        onSupplyCreated(selectedSupplyId);
      }
      setTimeout(() => {
        onClose();
      }, 1800);
    } catch (e: any) {
      setError(e.message || 'Хатогӣ ҳангоми илова кардани заказҳо');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 no-print">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center text-purple-600">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Идораи Поставка (Wildberries FBS)</h3>
              <p className="text-xs text-slate-500">
                Интихобшуда: <span className="font-semibold text-purple-600">{selectedOrderIds.length} заказ</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switch */}
        <div className="px-6 pt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setMode('create')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
              mode === 'create'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            + Новая поставка
          </button>
          <button
            type="button"
            onClick={() => setMode('add_existing')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
              mode === 'add_existing'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Добавить к созданной
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{successMessage}</span>
            </div>
          )}

          {mode === 'create' ? (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Номи поставка:
                </label>
                <input
                  type="text"
                  value={supplyName}
                  onChange={(e) => setSupplyName(e.target.value)}
                  placeholder="Масалан: Поставка от 05.10.2026"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="bg-purple-50/70 border border-purple-100 rounded-xl p-3 text-xs text-purple-900 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-purple-600" />
                  Чи кор анҷом дода мешавад:
                </p>
                <ul className="text-[11px] text-purple-800 space-y-0.5 list-disc list-inside">
                  <li>Дар Wildberries API поставкаи нав эҷод мешавад</li>
                  <li>Ҳамаи {selectedOrderIds.length} заказ ба он илова мегардад</li>
                  <li>Статуси заказҳо ба «На сборке» иваз мешавад</li>
                  <li>Стикерҳо ва QR-кодҳои расмии WB фаъол мешаванд</li>
                </ul>
              </div>

              <button
                type="button"
                onClick={handleCreateNew}
                disabled={isSubmitting || !supplyName.trim()}
                className="w-full py-2.5 px-4 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Дар ҳоли эҷод дар Wildberries...
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    Эҷод ва илова кардан ({selectedOrderIds.length} заказ)
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Поставкаи фаъолро интихоб намоед:
                </label>
                {isLoading ? (
                  <div className="py-4 text-center text-xs text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1 text-purple-600" />
                    Боргирии поставкаҳо...
                  </div>
                ) : supplies.length === 0 ? (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500 text-center">
                    Ҳоло ягон поставкаи фаъол дар ҳолати сборка нест. Лутфан аввал «+ Новая поставка»-ро интихоб кунед.
                  </div>
                ) : (
                  <select
                    value={selectedSupplyId}
                    onChange={(e) => setSelectedSupplyId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white"
                  >
                    {supplies.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.id})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <button
                type="button"
                onClick={handleAddToExisting}
                disabled={isSubmitting || !selectedSupplyId || supplies.length === 0}
                className="w-full py-2.5 px-4 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Илова шуда истодааст...
                  </>
                ) : (
                  <>
                    <ArrowRight className="w-4 h-4" />
                    Илова кардан ба поставка
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
