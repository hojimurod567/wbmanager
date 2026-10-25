import React, { useState, useEffect, useCallback } from 'react';
import {
  Package,
  QrCode,
  RefreshCw,
  CheckCircle2,
  Clock,
  Truck,
  X,
  Loader2,
  AlertCircle,
  PackageOpen,
  Download,
  ChevronDown,
  ChevronUp,
  CalendarDays,
} from 'lucide-react';
import type { Supply } from '../types';
import { api } from '../services/api';

interface SuppliesViewProps {
  onSelectSupplyForStickers?: (supplyId: string, orderIds: number[]) => void;
}

export const SuppliesView: React.FC<SuppliesViewProps> = ({ onSelectSupplyForStickers }) => {
  const [supplies, setSupplies] = useState<Supply[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isMock, setIsMock] = useState(false);

  // Supply QR modal
  const [qrSupply, setQrSupply] = useState<Supply | null>(null);
  const [qrData, setQrData] = useState<string>('');
  const [isLoadingQr, setIsLoadingQr] = useState(false);

  // Deliver confirm
  const [deliveringId, setDeliveringId] = useState<string | null>(null);

  const loadSupplies = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await api.getSupplies(false);
      setSupplies(res.supplies || []);
      setIsMock(res.is_mock);
    } catch (e: any) {
      setError(e.message || 'Хатогӣ ҳангоми гирифтани поставкаҳо');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSupplies();
  }, [loadSupplies]);

  const handleShowQr = async (supply: Supply) => {
    setQrSupply(supply);
    setQrData('');
    setIsLoadingQr(true);
    try {
      const res = await api.getSupplyBarcode(supply.id, 'svg');
      setQrData(res.file || '');
    } catch {
      setQrData('');
    } finally {
      setIsLoadingQr(false);
    }
  };

  const handleDeliver = async (supply: Supply) => {
    if (!window.confirm(`Поставка ${supply.id} ба доставка фиристода шавад?`)) return;
    setDeliveringId(supply.id);
    try {
      await api.deliverSupply(supply.id);
      await loadSupplies();
    } catch (e: any) {
      alert(e.message);
    } finally {
      setDeliveringId(null);
    }
  };

  const activeSupplies = supplies.filter(s => !s.done);
  const doneSupplies = supplies.filter(s => s.done);

  return (
    <div className="flex flex-col h-full overflow-auto bg-slate-50/50">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-violet-100 rounded-xl flex items-center justify-center">
            <Package className="w-5 h-5 text-violet-600" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900">Поставки (На сборке)</h1>
            <p className="text-xs text-slate-500">
              Активных: <span className="font-semibold text-violet-600">{activeSupplies.length}</span>
              {isMock && <span className="ml-2 text-amber-500 font-medium">· Demo режим</span>}
            </p>
          </div>
        </div>
        <button
          onClick={loadSupplies}
          disabled={isLoading}
          className="flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Янгилаш
        </button>
      </div>

      <div className="p-6 space-y-6">
        {/* Error */}
        {error && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start gap-3 text-sm text-rose-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p>{error}</p>
          </div>
        )}

        {/* Loading */}
        {isLoading && !supplies.length && (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin" />
            <p className="text-sm">Гирифтани поставкаҳо аз Wildberries...</p>
          </div>
        )}

        {/* Active Supplies */}
        {activeSupplies.length > 0 && (
          <section>
            <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
              <Clock className="w-3.5 h-3.5" />
              Активные поставки ({activeSupplies.length})
            </h2>
            <div className="space-y-3">
              {activeSupplies.map(supply => (
                <SupplyCard
                  key={supply.id}
                  supply={supply}
                  onShowQr={() => handleShowQr(supply)}
                  onDeliver={() => handleDeliver(supply)}
                  isDelivering={deliveringId === supply.id}
                  onSelectForStickers={onSelectSupplyForStickers}
                />
              ))}
            </div>
          </section>
        )}

        {/* Done Supplies */}
        {doneSupplies.length > 0 && (
          <section>
            <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Завершённые ({doneSupplies.length})
            </h2>
            <div className="space-y-2">
              {doneSupplies.map(supply => (
                <SupplyCard
                  key={supply.id}
                  supply={supply}
                  onShowQr={() => handleShowQr(supply)}
                  onDeliver={() => {}}
                  isDelivering={false}
                  onSelectForStickers={onSelectSupplyForStickers}
                  readOnly
                />
              ))}
            </div>
          </section>
        )}

        {/* Empty state */}
        {!isLoading && supplies.length === 0 && !error && (
          <div className="flex flex-col items-center justify-center py-24 gap-4 text-slate-400">
            <PackageOpen className="w-12 h-12 opacity-30" />
            <div className="text-center">
              <p className="text-sm font-medium text-slate-500">Поставкаҳо ёфт нашуданд</p>
              <p className="text-xs mt-1">Аз саҳифаи Заказҳо заказҳоро интихоб карда, «+ Нова поставка» пахш кунед</p>
            </div>
          </div>
        )}
      </div>

      {/* QR Modal */}
      {qrSupply && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-base">QR поставки</h3>
              <button onClick={() => setQrSupply(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 font-mono">{qrSupply.id}</p>
            <p className="text-xs text-slate-600">{qrSupply.name}</p>

            <div className="flex items-center justify-center bg-slate-50 rounded-xl border border-slate-200 p-4 min-h-[180px]">
              {isLoadingQr ? (
                <Loader2 className="w-8 h-8 animate-spin text-violet-500" />
              ) : qrData ? (
                <img
                  src={qrData.startsWith('data:') ? qrData : `data:image/svg+xml;base64,${qrData}`}
                  alt="Supply QR"
                  className="max-w-full max-h-48 object-contain"
                />
              ) : (
                <div className="text-center text-slate-400 text-xs space-y-2">
                  <QrCode className="w-8 h-8 mx-auto opacity-30" />
                  <p>QR-код дастрас нест</p>
                  <p className="text-[10px]">Поставка бояд дар ҳолати «В доставке» бошад</p>
                </div>
              )}
            </div>

            <button
              onClick={() => setQrSupply(null)}
              className="w-full py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              Пӯшидан
            </button>
          </div>
        </div>
      )}
    </div>
  );
};


// ── Supply Card Component ────────────────────────────────────────────────────

interface SupplyCardProps {
  supply: Supply;
  onShowQr: () => void;
  onDeliver: () => void;
  isDelivering: boolean;
  onSelectForStickers?: (supplyId: string, orderIds: number[]) => void;
  readOnly?: boolean;
}

const SupplyCard: React.FC<SupplyCardProps> = ({
  supply,
  onShowQr,
  onDeliver,
  isDelivering,
  onSelectForStickers,
  readOnly = false,
}) => {
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [supplyOrders, setSupplyOrders] = useState<any[]>([]);
  const [orderIds, setOrderIds] = useState<number[]>([]);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [unresolvedCount, setUnresolvedCount] = useState(0);
  const [showExpirationModal, setShowExpirationModal] = useState(false);
  const [expirationDate, setExpirationDate] = useState('');
  const [isSavingExpiration, setIsSavingExpiration] = useState(false);
  const [expirationResult, setExpirationResult] = useState<{ updated: number; total: number; failed: { order_id: number; error: string }[] } | null>(null);
  const [expirationError, setExpirationError] = useState<string | null>(null);

  const minExpirationDate = (() => {
    const minDate = new Date();
    minDate.setDate(minDate.getDate() + 30);
    const year = minDate.getFullYear();
    const month = String(minDate.getMonth() + 1).padStart(2, '0');
    const day = String(minDate.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  })();

  const handleSetExpiration = async () => {
    if (!expirationDate) {
      setExpirationError('Аввал санаи «Годен до»-ро интихоб кунед.');
      return;
    }
    setIsSavingExpiration(true);
    setExpirationError(null);
    setExpirationResult(null);
    try {
      const result = await api.setSupplyExpiration(supply.id, expirationDate);
      setExpirationResult(result);
      if (result.failed.length === 0) setShowExpirationModal(false);
    } catch (e: any) {
      setExpirationError(e.message || 'Сана ба WB сабт нашуд.');
    } finally {
      setIsSavingExpiration(false);
    }
  };

  const loadSupplyOrders = async () => {
    setIsLoadingOrders(true);
    setOrdersError(null);
    try {
      const resp = await fetch(`/api/supplies/${supply.id}/orders`);
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data.detail || 'Маълумоти заказҳои поставка гирифта нашуд');
      }
      setOrderIds(data.order_ids || []);
      setSupplyOrders(data.orders || []);
      setUnresolvedCount(data.unresolved_count || 0);
      return data.order_ids || [];
    } catch (e: any) {
      setOrdersError(e.message || 'Хатои гирифтани маҳсулоти поставка');
      return [];
    } finally {
      setIsLoadingOrders(false);
    }
  };

  const handleToggleOrders = async () => {
    if (isExpanded) {
      setIsExpanded(false);
      return;
    }
    setIsExpanded(true);
    if (orderIds.length === 0 && supplyOrders.length === 0 && !ordersError) {
      await loadSupplyOrders();
    }
  };

  const handleGetStickers = async () => {
    if (!onSelectForStickers) return;
    const ids = orderIds.length > 0 ? orderIds : await loadSupplyOrders();
    if (ids.length > 0) onSelectForStickers(supply.id, ids);
    else if (!ordersError) setOrdersError('Дар ин поставка заказҳо ёфт нашуданд.');
  };

  const createdDate = supply.createdAt
    ? new Date(supply.createdAt).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : '';

  return (
    <div className={`bg-white rounded-2xl border-2 p-4 shadow-xs transition-all ${
      supply.done ? 'border-slate-100 opacity-70' : 'border-violet-100 hover:border-violet-200'
    }`}>
      <div className="flex items-start justify-between gap-3">
        {/* Left: info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-slate-900 text-sm truncate">{supply.name}</span>
            {supply.done ? (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500 shrink-0">
                Завершена
              </span>
            ) : (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-violet-100 text-violet-700 shrink-0">
                На сборке
              </span>
            )}
          </div>
          <div className="text-xs font-mono text-slate-500 mt-0.5">{supply.id}</div>
          {createdDate && (
            <div className="text-xs text-slate-400 mt-0.5">от {createdDate}</div>
          )}
          {typeof supply.ordersCount === 'number' && (
            <div className="text-xs text-slate-600 mt-1 font-medium">
              Заказов: {supply.ordersCount}
            </div>
          )}
        </div>

        {/* Right: actions */}
        <div className="flex flex-col gap-2 shrink-0">
          {!readOnly && !supply.done && (
            <button
              onClick={() => { setShowExpirationModal(true); setExpirationError(null); setExpirationResult(null); }}
              className="flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:text-sky-900 hover:bg-sky-50 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer border border-sky-200"
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Срок годности
            </button>
          )}

          <button
            onClick={handleToggleOrders}
            disabled={isLoadingOrders}
            className="flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-violet-700 hover:bg-violet-50 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer border border-slate-200 disabled:opacity-50"
          >
            {isLoadingOrders ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            {isExpanded ? 'Пинҳон кардан' : `Молҳо${typeof supply.ordersCount === 'number' ? ` (${supply.ordersCount})` : ''}`}
          </button>

          {/* QR Code button */}
          <button
            onClick={onShowQr}
            className="flex items-center gap-1.5 text-xs font-medium text-violet-600 hover:text-violet-800 hover:bg-violet-50 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer border border-violet-200"
          >
            <QrCode className="w-3.5 h-3.5" />
            QR поставки
          </button>

          {/* Stickers button */}
          {!readOnly && onSelectForStickers && (
            <button
              onClick={handleGetStickers}
              disabled={isLoadingOrders}
              className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer border border-emerald-200 disabled:opacity-50"
            >
              {isLoadingOrders ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              Стикеры
            </button>
          )}

          {/* Deliver button */}
          {!readOnly && !supply.done && (
            <button
              onClick={onDeliver}
              disabled={isDelivering}
              className="flex items-center gap-1.5 text-xs font-medium text-amber-600 hover:text-amber-800 hover:bg-amber-50 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer border border-amber-200 disabled:opacity-50"
            >
              {isDelivering ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Truck className="w-3.5 h-3.5" />
              )}
              В доставку
            </button>
          )}
        </div>
      </div>

      {isExpanded && (
        <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-bold text-slate-800">Заказҳои дохили поставка: {orderIds.length}</div>
            <button onClick={loadSupplyOrders} disabled={isLoadingOrders} className="text-violet-700 hover:text-violet-900 font-semibold disabled:opacity-50">
              Аз нав бор кардан
            </button>
          </div>
          {ordersError && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{ordersError}</div>}
          {unresolvedCount > 0 && <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">Барои {unresolvedCount} заказ маълумоти мол аз WB дастрас нашуд.</div>}
          {supplyOrders.length > 0 ? (
            <div className="space-y-2 max-h-[28rem] overflow-y-auto pr-1">
              {supplyOrders.map((order) => (
                <div key={order.id} className="grid grid-cols-[48px_1fr] sm:grid-cols-[48px_minmax(0,1fr)_minmax(180px,0.8fr)] gap-3 items-center rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  {order.photoUrl ? <img src={order.photoUrl} alt="" className="w-12 h-12 rounded-lg object-cover bg-white border border-slate-200" /> : <div className="w-12 h-12 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-[10px] text-slate-400">WB</div>}
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-slate-900 truncate">{order.title || `Заказ #${order.id}`}</div>
                    <div className="mt-1 text-[11px] text-slate-500 truncate">Артикул: {order.article || '—'} · nmID: {order.nmId || '—'}</div>
                    <div className="text-[11px] text-slate-500 truncate">Заказ №{order.id}{order.skus?.length ? ` · ШК ${order.skus.join(', ')}` : ''}</div>
                  </div>
                  <div className="col-start-2 sm:col-start-auto text-[11px] text-slate-600">
                    <div><span className="font-semibold">Склад WB:</span> {order.warehouseName || `№${order.warehouseId || '—'}`}</div>
                    <div><span className="font-semibold">ID склада:</span> {order.warehouseId || '—'} · <span className="font-semibold">Размер:</span> {order.size || '—'}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : !isLoadingOrders && !ordersError ? (
            <div className="text-xs text-slate-500 py-3">Дар поставка ҳоло молҳо нестанд ё маълумоти заказ дастрас нашуд.</div>
          ) : null}
        </div>
      )}

      {showExpirationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !isSavingExpiration) setShowExpirationModal(false); }}>
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900"><CalendarDays className="h-5 w-5 text-sky-600" />Срок годности</h3>
                <p className="mt-1 text-xs text-slate-500">{supply.name} · {supply.id}</p>
              </div>
              <button onClick={() => setShowExpirationModal(false)} disabled={isSavingExpiration} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40" aria-label="Пӯшидан"><X className="h-5 w-5" /></button>
            </div>

            <div className="mt-4 rounded-xl border border-sky-100 bg-sky-50 px-3.5 py-3 text-sm text-sky-900">
              Як сана ворид кунед — ҳамин сана ба ҳамаи заказҳои дохили поставка гузошта мешавад.
              {typeof supply.ordersCount === 'number' && <div className="mt-1 text-xs text-sky-700">Заказҳо: {supply.ordersCount}</div>}
            </div>

            <label className="mt-4 block text-xs font-semibold text-slate-700">Годен до</label>
            <input
              type="date"
              value={expirationDate}
              min={minExpirationDate}
              onChange={(event) => { setExpirationDate(event.target.value); setExpirationError(null); }}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
            />
            <p className="mt-1.5 text-[11px] text-slate-500">WB санаеро талаб мекунад, ки на кам аз 30 рӯз баъд бошад. Санаи воридшуда ба ҳамаи заказҳо якхела фиристода мешавад.</p>

            {expirationError && <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{expirationError}</div>}
            {expirationResult && (
              <div className={`mt-3 rounded-lg border px-3 py-2 text-xs ${expirationResult.failed.length ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
                Сана сабт шуд барои {expirationResult.updated} аз {expirationResult.total} заказ.
                {expirationResult.failed.length > 0 && <div className="mt-1">WB {expirationResult.failed.length} заказро қабул накард. Масалан: №{expirationResult.failed[0].order_id} — {expirationResult.failed[0].error}</div>}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setShowExpirationModal(false)} disabled={isSavingExpiration} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50">Пӯшидан</button>
              <button onClick={handleSetExpiration} disabled={isSavingExpiration || !expirationDate} className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50">
                {isSavingExpiration ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarDays className="h-4 w-4" />}
                {isSavingExpiration ? 'Сабт шуда истодааст…' : 'Ба ҳамаи заказҳо гузоштан'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
