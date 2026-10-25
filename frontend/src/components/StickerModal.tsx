import React, { useState, useEffect } from 'react';
import {
  Printer,
  X,
  Loader2,
  RefreshCw,
  ImageIcon,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { Sticker, Order } from '../types';
import { api } from '../services/api';

interface StickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPrinted?: (orderIds: number[]) => void;
  orderIds: number[];
  ordersMap?: Record<number, Order>;
  defaultWidth?: number;
  defaultHeight?: number;
}

export const StickerModal: React.FC<StickerModalProps> = ({
  isOpen,
  onClose,
  onPrinted,
  orderIds,
}) => {
  const [stickers, setStickers] = useState<Sticker[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [labelSize, setLabelSize] = useState<'58x40' | '40x30'>('58x40');

  useEffect(() => {
    if (isOpen && orderIds.length > 0) {
      loadStickers();
    } else {
      setStickers([]);
      setError(null);
    }
  }, [isOpen, orderIds, labelSize]);

  const loadStickers = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [w, h] = labelSize === '58x40' ? [58, 40] : [40, 30];
      const res = await api.getStickers(orderIds, 'svg', w, h);
      setStickers(res.stickers || []);
    } catch (err: any) {
      setError(err.message || 'Хатогӣ ҳангоми дарёфти этикеткаҳо аз Wildberries');
      setStickers([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePrint = () => {
    window.print();
    onPrinted?.(orderIds);
  };

  if (!isOpen) return null;

  const pageClass = labelSize === '58x40' ? 'thermal-page-58x40' : 'thermal-page-40x30';
  const hasWbStickers = stickers.length > 0 && stickers.every((s) => s.file && s.file.length > 100);

  return (
    <>
      {/* Interactive Modal (Hidden in Print) */}
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 no-print">
        <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col border border-slate-200">
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center text-purple-600">
                <Printer className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 text-base">
                  Этикеткаҳои расмии Wildberries ({orderIds.length} дона)
                </h2>
                <p className="text-xs text-slate-500">
              {hasWbStickers ? (
                    <span className="text-emerald-600 font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Стикер ва QR-код мустақиман аз Wildberries API гирифта шуданд
                    </span>
              ) : (
                    'Стикерҳои расмии WB аз заказҳои дохили поставка гирифта мешаванд'
                  )}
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

          {/* Controls Bar */}
          <div className="px-6 py-3 bg-slate-100/70 border-b border-slate-200 flex items-center justify-between text-xs">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-slate-700">Андоза:</span>
              <div className="flex rounded-lg bg-white p-0.5 border border-slate-200 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setLabelSize('58x40')}
                  className={`px-3 py-1 rounded-md font-medium transition-all cursor-pointer ${
                    labelSize === '58x40' ? 'bg-purple-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  58 × 40 мм (WB Стандарт)
                </button>
                <button
                  type="button"
                  onClick={() => setLabelSize('40x30')}
                  className={`px-3 py-1 rounded-md font-medium transition-all cursor-pointer ${
                    labelSize === '40x30' ? 'bg-purple-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  40 × 30 мм
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={loadStickers}
              disabled={isLoading}
              className="flex items-center gap-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Аз нав
            </button>
          </div>

          {/* Notice banner if orders are in 'new' status and WB hasn't generated stickers yet */}
          {!isLoading && !hasWbStickers && stickers.length > 0 && (
            <div className="mx-6 mt-4 p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
              <div>
                <p className="font-bold">Фармоишҳо ҳоло дар мақоми «Нав» мебошанд</p>
                <p className="text-[11px] text-amber-700 mt-0.5">
                  Мувофиқи қоидаҳои Wildberries FBS, стикер ва QR-код пас аз эҷоди <b>Поставка («На сборке»)</b> мустақиман аз сӯи WB тавлид мешаванд. Барои гирифтани QR расмӣ, заказҳоро интихоб карда тугмаи «+ Новая поставка»-ро пахш намоед.
                </p>
              </div>
            </div>
          )}

          {/* Modal Body: Scrollable Sticker Cards */}
          <div className="p-6 overflow-y-auto space-y-4 flex-1 bg-slate-50/50">
            {isLoading ? (
              <div className="py-16 text-center space-y-3">
                <Loader2 className="w-8 h-8 animate-spin text-purple-600 mx-auto" />
                <p className="text-xs font-medium text-slate-600">Дарёфти этикеткаҳо аз Wildberries API...</p>
              </div>
            ) : error ? (
              <div className="p-4 bg-rose-50 text-rose-800 rounded-xl border border-rose-200 text-xs">
                <p className="font-bold mb-1">Хатогӣ рӯй дод:</p>
                <p>{error}</p>
              </div>
            ) : stickers.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                Ягон этикетка ёфт нашуд.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {stickers.map((st) => (
                  <div
                    key={st.orderId}
                    className="bg-white rounded-2xl border-2 border-slate-300 p-3.5 shadow-xs flex flex-col justify-between gap-2.5"
                  >
                    {/* Top Row: Product Photo + Name */}
                    <div className="flex items-center gap-3 border-b border-slate-100 pb-2">
                      <div className="w-12 h-14 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                        {st.photoUrl ? (
                          <img
                            src={st.photoUrl}
                            alt={st.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-300">
                            <ImageIcon className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-bold text-slate-900 line-clamp-2 leading-tight">
                          {st.title || `Заказ #${st.orderId}`}
                        </h4>
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500">
                          {st.size && <span className="bg-slate-100 px-1.5 py-0.2 rounded font-semibold text-slate-700">Р: {st.size}</span>}
                          {st.article && <span className="bg-slate-100 px-1.5 py-0.2 rounded text-slate-600">{st.article}</span>}
                        </div>
                      </div>
                    </div>

                    {/* Official WB Sticker Rendering */}
                    {st.file && st.file.length > 100 ? (
                      <div className="flex flex-col items-center justify-center bg-slate-50 rounded-xl p-2 border border-slate-200">
                        {st.file.startsWith('<svg') ? (
                          <div
                            className="w-full max-h-36 flex items-center justify-center overflow-hidden"
                            dangerouslySetInnerHTML={{ __html: st.file }}
                          />
                        ) : (
                          <img
                            src={
                              st.file.startsWith('data:')
                                ? st.file
                                : `data:image/svg+xml;base64,${st.file}`
                            }
                            alt={`Этикетка WB ${st.orderId}`}
                            className="max-h-36 w-full object-contain"
                          />
                        )}
                        <span className="text-[10px] font-medium text-emerald-700 mt-1 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Стикер ва QR аз Wildberries
                        </span>
                      </div>
                    ) : (
                      /* Draft layout when order is not yet in supply */
                      <div className="space-y-2">
                        <div className="flex items-center justify-between border-b-2 border-black pb-1">
                          <span className="font-mono text-2xl font-black text-black tracking-wider">
                            {st.partA}
                          </span>
                          <span className="font-mono text-2xl font-black text-black tracking-wider">
                            {st.partB}
                          </span>
                        </div>
                        <div className="text-center py-2 bg-slate-50 rounded-lg border border-dashed border-slate-300">
                          <span className="text-xs font-mono font-bold tracking-widest text-slate-800">
                            {st.barcode}
                          </span>
                          <p className="text-[10px] text-slate-500 mt-1">
                            QR-код пас аз гузаштан ба «На сборке» дастрас мегардад
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Footer Info */}
                    <div className="border-t border-slate-200 pt-1 flex justify-between text-[11px] text-slate-700 font-bold font-mono">
                      <span>Заказ: №{st.orderId}</span>
                      {st.size && <span>Р: {st.size}</span>}
                      {st.article && <span className="truncate max-w-[140px] text-slate-500">арт: {st.article}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
            <div className="text-xs text-slate-500">
              Маслиҳат: Дар равзанаи чоп <b>«Без полей (Margins: None)»</b>-ро интихоб намоед.
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Пӯшидан
              </button>
              <button
                type="button"
                onClick={handlePrint}
                disabled={isLoading || stickers.length === 0}
                className="px-5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl shadow-md transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Чоп кардан ({stickers.length})
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Hidden Print-Only Container (For Thermal Printer 58x40 or 40x30 mm) */}
      <div className="print-only">
        {stickers.map((st) => (
          <div key={`print-${st.orderId}`} className={pageClass}>
            {st.file && st.file.length > 100 ? (
              // Official WB sticker printed directly at exact 58x40 or 40x30 size
              st.file.startsWith('<svg') ? (
                <div
                  style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  dangerouslySetInnerHTML={{ __html: st.file }}
                />
              ) : (
                <img
                  src={st.file.startsWith('data:') ? st.file : `data:image/svg+xml;base64,${st.file}`}
                  alt={`WB Sticker ${st.orderId}`}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              )
            ) : (
              // Standard layout for draft orders
              <div style={{ display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid black', paddingBottom: '1mm' }}>
                  <span style={{ fontSize: '18pt', fontWeight: '900', fontFamily: 'monospace' }}>{st.partA}</span>
                  <span style={{ fontSize: '18pt', fontWeight: '900', fontFamily: 'monospace' }}>{st.partB}</span>
                </div>
                <div style={{ textAlign: 'center', padding: '2mm 0' }}>
                  <div style={{ fontSize: '12pt', fontWeight: 'bold', fontFamily: 'monospace', letterSpacing: '1px' }}>
                    {st.barcode}
                  </div>
                  <div style={{ fontSize: '8pt', fontFamily: 'sans-serif', marginTop: '1mm' }}>
                    Заказ: №{st.orderId}
                  </div>
                </div>
                <div style={{ borderTop: '1px solid black', paddingTop: '1mm', fontSize: '7pt', fontWeight: 'bold' }}>
                  {st.title || st.article}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
};
