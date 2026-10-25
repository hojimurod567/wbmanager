import React, { useState } from 'react';
import { Printer, Clock, Warehouse, ChevronRight, Copy, Check, ImageIcon, Tag } from 'lucide-react';
import type { Order } from '../types';

interface OrderCardProps {
  order: Order;
  deliveryThresholdHours?: number;
  isSelected: boolean;
  onToggleSelect: (id: number) => void;
  onPrintSingle: (order: Order) => void;
  onPrintProductLabel: (order: Order) => void;
  onMoveToAssembly: (orderId: number) => void;
}

export const OrderCard: React.FC<OrderCardProps> = ({
  order,
  deliveryThresholdHours = 38,
  isSelected,
  onToggleSelect,
  onPrintSingle,
  onPrintProductLabel,
  onMoveToAssembly,
}) => {
  const [copied, setCopied] = useState(false);
  const [imgError, setImgError] = useState(false);

  const deliveryClosedAt = order.supplyClosedAt ? new Date(order.supplyClosedAt) : null;
  const deliveryAgeMs = deliveryClosedAt && Number.isFinite(deliveryClosedAt.getTime())
    ? Date.now() - deliveryClosedAt.getTime()
    : 0;
  const deliveryOverdue = order.status === 'complete' && !!deliveryClosedAt && deliveryAgeMs > deliveryThresholdHours * 60 * 60 * 1000;
  const deliveryAgeHours = Math.floor(deliveryAgeMs / (60 * 60 * 1000));

  const barcode = order.skus?.[0] || `200${order.id}`;

  const copyBarcode = () => {
    navigator.clipboard.writeText(barcode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getStatusBadge = () => {
    switch (order.status) {
      case 'new':
        return (
          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-purple-100 text-purple-800 border border-purple-200">
            Нав (Новый)
          </span>
        );
      case 'assembly':
        return (
          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-100 text-blue-800 border border-blue-200">
            Дар ҷамъоварӣ (На сборке)
          </span>
        );
      case 'complete':
        if (deliveryOverdue) {
          return (
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-red-100 text-red-800 border border-red-300">
              Доставка {deliveryAgeHours} соат
            </span>
          );
        }
        return (
          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-sky-100 text-sky-800 border border-sky-200">
            {deliveryClosedAt ? `Дар доставка ${deliveryAgeHours} соат` : 'Дар доставка'}
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-slate-100 text-slate-700">
            {order.statusText || order.status}
          </span>
        );
    }
  };

  const formatDate = (isoString: string) => {
    if (!isoString) return '';
    try {
      const d = new Date(isoString);
      return d.toLocaleString('tg-TJ', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div
      className={`rounded-2xl border transition-all hover:shadow-lg p-4 flex flex-col justify-between gap-3.5 ${
        deliveryOverdue
          ? 'bg-red-50 border-red-400 hover:border-red-500'
          : isSelected
          ? 'border-purple-500 ring-2 ring-purple-500/25 bg-purple-50/15'
          : 'bg-white border-slate-200 hover:border-slate-300'
      }`}
    >
      {/* Header: Checkbox, Order ID, WB Sticker Part A / Part B, Status */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2.5">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onToggleSelect(order.id)}
            className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 border-slate-300 cursor-pointer"
          />
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-slate-900">№ {order.id}</span>
            <span
              className="text-[11px] font-mono bg-purple-50 text-purple-700 font-bold px-1.5 py-0.5 rounded border border-purple-200"
              title="Қисмҳои этикеткаи WB (Part A / Part B)"
            >
              {order.partA} / {order.partB}
            </span>
          </div>
        </div>

        <div>{getStatusBadge()}</div>
      </div>

      {/* Product Body: Photo + Prominent Product Name */}
      <div className="flex items-start gap-3.5">
        {/* Product Photo Thumbnail */}
        <div className="relative w-20 h-24 sm:w-22 sm:h-26 shrink-0 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shadow-2xs group">
          {order.photoUrl && !imgError ? (
            <img
              src={order.photoUrl}
              alt={order.title}
              onError={() => setImgError(true)}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 bg-slate-100 p-2 text-center">
              <ImageIcon className="w-6 h-6 mb-1 text-slate-300" />
              <span className="text-[10px] leading-tight">Сурат нест</span>
            </div>
          )}
        </div>

        {/* Product Name & Attributes */}
        <div className="flex-1 min-w-0 space-y-2">
          {/* Main Product Name (Bold & Large) */}
          <h3
            className="text-sm font-bold text-slate-900 leading-snug line-clamp-2 hover:text-purple-700 transition-colors"
            title={order.title}
          >
            {order.title}
          </h3>

          {/* Product Badges (Size, Color) */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {order.size && (
              <span className="px-2 py-0.5 rounded-md font-semibold bg-slate-100 text-slate-800 border border-slate-200 text-[11px]">
                Андоза: {order.size}
              </span>
            )}
            {order.colorCode && (
              <span className="px-2 py-0.5 rounded-md font-medium bg-slate-100 text-slate-700 border border-slate-200 text-[11px]">
                Ранг: {order.colorCode}
              </span>
            )}
            {order.article && (
              <span className="text-[11px] text-slate-400 font-mono truncate max-w-[120px]" title={`Артикул: ${order.article}`}>
                арт: {order.article}
              </span>
            )}
          </div>

          {/* Warehouse */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Warehouse className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="truncate">{order.warehouseName}</span>
          </div>

          {/* Warehouse Stock Status Badge */}
          <div className="flex items-center gap-2 flex-wrap pt-0.5">
            {order.warehouseStock !== undefined && (
              <span
                className={`px-2 py-0.5 rounded-md font-bold text-[11px] inline-flex items-center gap-1 ${
                  order.warehouseStock <= 0
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : order.warehouseStock <= 10
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                }`}
                title="Остаткаи мавҷуда дар амбор"
              >
                Остатка: {order.warehouseStock} {order.warehouseUnit || 'кг'}
              </span>
            )}
            {order.isDeducted ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-bold text-[10px] bg-blue-50 text-blue-700 border border-blue-200">
                <Check className="h-3 w-3" aria-hidden="true" /> Списание шуд
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-medium text-[10px] bg-slate-100 text-slate-500 border border-slate-200">
                <Clock className="h-3 w-3" aria-hidden="true" /> Списание нашудааст
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Barcode & Price Row */}
      <div className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-xl border border-slate-100 text-xs">
        <div className="flex items-center gap-2 font-mono text-slate-700">
          <span className="text-slate-400 text-[11px]">Штрихкод:</span>
          <span className="font-bold text-slate-900">{barcode}</span>
          <button
            onClick={copyBarcode}
            className="text-slate-400 hover:text-purple-600 p-0.5 transition-colors cursor-pointer"
            title="Нусхабардории штрихкод"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="font-bold text-slate-900 text-sm">
          {order.convertedPrice} ₽
        </div>
      </div>

      {/* Bottom Row: Time and Action Buttons */}
      <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-xs gap-2">
        <div className="flex items-center gap-1.5 text-slate-400 truncate">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{formatDate(order.createdAt)}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {order.status === 'new' && (
            <button
              onClick={() => onMoveToAssembly(order.id)}
              className="text-xs font-semibold text-purple-700 hover:bg-purple-100 bg-purple-50 px-2.5 py-1.5 rounded-xl border border-purple-200 transition-colors flex items-center gap-1 cursor-pointer"
              title="Гузарондан ба марҳилаи ҷамъоварӣ"
            >
              Ба сборка <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Product Label (Маркировка) Button */}
          <button
            onClick={() => onPrintProductLabel(order)}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-all cursor-pointer"
            title="Чопи этикеткаи мол бо маълумоти пурра (Ном, Вес, Страна, Срок годности)"
          >
            <Tag className="w-3.5 h-3.5" />
            Маркировка
          </button>

          {/* WB FBS Sticker Button */}
          <button
            onClick={() => onPrintSingle(order)}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl shadow-xs transition-all cursor-pointer"
            title="Чопи стикери сборочное заданиеи WB"
          >
            <Printer className="w-3.5 h-3.5" />
            Стикер WB
          </button>
        </div>
      </div>
    </div>
  );
};
