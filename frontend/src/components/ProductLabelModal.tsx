import React, { useState, useEffect, useRef } from 'react';
import { X, Printer, RefreshCw, Loader2, Calendar, Tag } from 'lucide-react';
import JsBarcode from 'jsbarcode';
import type { Order, ProductLabel } from '../types';
import { api } from '../services/api';

interface ProductLabelModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderIds: number[];
  ordersMap?: Record<number, Order>;
  defaultWidth?: number;
  defaultHeight?: number;
}

// ── Icons matching the official standard ───────────────────────────────────

/** Food Contact symbol (Wine glass + fork in rounded box) */
const FoodSafeIcon: React.FC<{ size?: number }> = ({ size = 26 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 100 100"
    fill="none"
    stroke="black"
    strokeWidth="6"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ display: 'block' }}
  >
    <rect x="6" y="6" width="88" height="88" rx="16" strokeWidth="7" fill="none" />
    {/* Wine glass on left */}
    <path d="M22 24 H44 C44 38 35 44 33 46 V72 H24 M33 72 H42" />
    {/* Fork on right */}
    <path d="M58 24 V42 C58 48 62 50 66 50 V72 H60 M66 72 H72" />
    <path d="M66 24 V38" />
    <path d="M74 24 V42" />
  </svg>
);

/** EAC symbol (Eurasian Conformity Mark) */
const EacSymbol: React.FC<{ size?: number }> = ({ size = 22 }) => (
  <span
    style={{
      fontFamily: 'Arial, Helvetica, sans-serif',
      fontWeight: '900',
      fontSize: `${size}px`,
      letterSpacing: '-1.5px',
      lineHeight: 1,
      display: 'inline-block',
      color: '#000',
    }}
  >
    EAC
  </span>
);

/** Dynamic SVG Code128 Barcode renderer */
const BarcodeSvg: React.FC<{ value: string; width?: number; height?: number }> = ({
  value,
  width = 1.3,
  height = 34,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (svgRef.current && value) {
      try {
        JsBarcode(svgRef.current, String(value), {
          format: 'CODE128',
          displayValue: false,
          height,
          width,
          margin: 0,
        });
      } catch (e) {
        console.warn('Barcode error', e);
      }
    }
  }, [value, width, height]);

  return (
    <svg
      ref={svgRef}
      shapeRendering="crispEdges"
      style={{ display: 'block', maxWidth: '100%', height: `${height}px` }}
    />
  );
};

// ── Label Card (Exact replica of user's sample image) ───────────────────────

export interface LabelCardProps {
  lbl: ProductLabel;
  packagingDate: string;
  productionDate: string;
  shelfLife: string;
  storageConditions: string;
}

export const LabelCard: React.FC<LabelCardProps> = ({
  lbl,
  packagingDate,
  productionDate,
  shelfLife,
  storageConditions,
}) => {
  const barcodeValue = lbl.barcode || String(lbl.nmId);
  const weightDisplay = lbl.weight ? (lbl.weight.includes('гр') || lbl.weight.includes('кг') ? lbl.weight : `${lbl.weight} гр`) : '100 гр';
  const countryDisplay = lbl.country || 'Россия';

  return (
    <div
      style={{
        fontFamily: '"Times New Roman", Times, Georgia, serif',
        width: '320px',
        backgroundColor: '#ffffff',
        border: '1px solid #d1d5db',
        borderRadius: '6px',
        padding: '12px 14px 10px 14px',
        boxSizing: 'border-box',
        color: '#000000',
        boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        userSelect: 'none',
      }}
    >
      {/* 1. Title (Top centered, Bold serif) */}
      <div
        style={{
          textAlign: 'center',
          fontWeight: 'bold',
          fontSize: '15px',
          lineHeight: '1.25',
          marginBottom: '8px',
          paddingBottom: '2px',
          color: '#000',
          minHeight: '22px',
        }}
      >
        {lbl.title || 'Абрикос в белом шоколаде'}
      </div>

      {/* 2. Subheader: Two Columns (Артикул WB & Страна производитель) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: '6px',
          padding: '0 4px',
        }}
      >
        {/* Left Column: Артикул WB */}
        <div style={{ textAlign: 'center', minWidth: '100px' }}>
          <div style={{ fontSize: '10px', color: '#111', marginBottom: '1px' }}>
            Артикул WB:
          </div>
          <div style={{ fontSize: '13px', fontWeight: 'bold', letterSpacing: '0.3px' }}>
            {lbl.nmId || '149006159'}
          </div>
        </div>

        {/* Right Column: Страна производитель */}
        <div style={{ textAlign: 'center', minWidth: '120px' }}>
          <div style={{ fontSize: '10px', color: '#111', marginBottom: '1px' }}>
            Страна производитель:
          </div>
          <div style={{ fontSize: '13px', fontWeight: 'bold' }}>
            {countryDisplay}
          </div>
        </div>
      </div>

      {/* 3. Storage Conditions (Условия хранения) */}
      <div
        style={{
          fontSize: '8px',
          lineHeight: '1.25',
          textAlign: 'center',
          color: '#111',
          marginBottom: '6px',
          padding: '0 2px',
        }}
      >
        {storageConditions}
      </div>

      {/* 4. Table Grid: 4 columns with solid black border */}
      <div
        style={{
          border: '1.5px solid #000',
          borderRadius: '1px',
          display: 'grid',
          gridTemplateColumns: '1.15fr 0.95fr 1.15fr 0.85fr',
          marginBottom: '8px',
        }}
      >
        {/* Col 1: Дата производство */}
        <div style={{ borderRight: '1px solid #000', textAlign: 'center' }}>
          <div
            style={{
              fontSize: '8px',
              borderBottom: '1px solid #000',
              padding: '2px 1px',
              backgroundColor: '#fafafa',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
            }}
          >
            Дата производство
          </div>
          <div style={{ fontSize: '11px', fontWeight: 'bold', padding: '3px 1px' }}>
            {productionDate}
          </div>
        </div>

        {/* Col 2: Срок годности */}
        <div style={{ borderRight: '1px solid #000', textAlign: 'center' }}>
          <div
            style={{
              fontSize: '8px',
              borderBottom: '1px solid #000',
              padding: '2px 1px',
              backgroundColor: '#fafafa',
              whiteSpace: 'nowrap',
            }}
          >
            Срок годности
          </div>
          <div style={{ fontSize: '11px', fontWeight: 'bold', padding: '3px 1px' }}>
            {shelfLife}
          </div>
        </div>

        {/* Col 3: Дата упаковки */}
        <div style={{ borderRight: '1px solid #000', textAlign: 'center' }}>
          <div
            style={{
              fontSize: '8px',
              borderBottom: '1px solid #000',
              padding: '2px 1px',
              backgroundColor: '#fafafa',
              whiteSpace: 'nowrap',
            }}
          >
            Дата упаковки
          </div>
          <div style={{ fontSize: '11px', fontWeight: 'bold', padding: '3px 1px' }}>
            {packagingDate}
          </div>
        </div>

        {/* Col 4: Вес */}
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              fontSize: '8px',
              borderBottom: '1px solid #000',
              padding: '2px 1px',
              backgroundColor: '#fafafa',
            }}
          >
            Вес:
          </div>
          <div style={{ fontSize: '11px', fontWeight: 'bold', padding: '3px 1px' }}>
            {weightDisplay}
          </div>
        </div>
      </div>

      {/* 5. Bottom Section: Icons (Food contact + EAC) on Left + Barcode on Right */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          paddingTop: '2px',
        }}
      >
        {/* Left: Food Safe icon and EAC logo stacked */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '3px',
            width: '38px',
            flexShrink: 0,
          }}
        >
          <FoodSafeIcon size={24} />
          <EacSymbol size={18} />
        </div>

        {/* Right: Barcode + Number centered below */}
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
            <BarcodeSvg value={barcodeValue} width={1.4} height={34} />
          </div>
          <div
            style={{
              fontFamily: 'Arial, Helvetica, sans-serif',
              fontSize: '13px',
              fontWeight: 'bold',
              letterSpacing: '1px',
              marginTop: '1px',
              textAlign: 'center',
              color: '#000',
            }}
          >
            {barcodeValue}
          </div>
        </div>
      </div>
    </div>
  );
};

// ── Print Version (Formatted specifically for Thermal 58x40 or 58x60 mm) ───

const PrintLabel: React.FC<LabelCardProps> = ({
  lbl,
  packagingDate,
  productionDate,
  shelfLife,
  storageConditions,
}) => {
  const barcodeValue = lbl.barcode || String(lbl.nmId);
  const weightDisplay = lbl.weight ? (lbl.weight.includes('гр') || lbl.weight.includes('кг') ? lbl.weight : `${lbl.weight} гр`) : '100 гр';
  const countryDisplay = lbl.country || 'Россия';

  return (
    <div
      className="thermal-product-label"
      style={{
        width: '58mm',
        height: '40mm',
        boxSizing: 'border-box',
        padding: '1.5mm 2mm 1mm 2mm',
        fontFamily: '"Times New Roman", Times, serif',
        color: '#000',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        overflow: 'hidden',
        pageBreakAfter: 'always',
        // Keep each printed section at its measured height. If flex shrinks
        // these blocks to make room, wrapped storage text spills into the table.
        gap: '0.5mm',
      }}
    >
      {/* 1. Title */}
      <div
        style={{
          textAlign: 'center',
          fontWeight: 'bold',
          fontSize: '7.5pt',
          lineHeight: '1.1',
          maxHeight: '5.5mm',
          flexShrink: 0,
          overflow: 'hidden',
        }}
      >
        {lbl.title || 'Абрикос в белом шоколаде'}
      </div>

      {/* 2. Subheader: Артикул WB & Страна */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          margin: '0.4mm 0',
          padding: '0 1mm',
          flexShrink: 0,
        }}
      >
        <div style={{ width: '49%', textAlign: 'center', lineHeight: 1.15, fontFamily: 'Arial, Helvetica, sans-serif' }}>
          <div style={{ fontSize: '5.4pt', fontWeight: 600 }}>Артикул WB:</div>
          <div style={{ fontSize: '7.4pt', fontWeight: 'bold', marginTop: '0.3mm' }}>{lbl.nmId || '149006159'}</div>
        </div>
        <div style={{ width: '49%', textAlign: 'center', lineHeight: 1.15, fontFamily: 'Arial, Helvetica, sans-serif' }}>
          <div style={{ fontSize: '5.4pt', fontWeight: 600 }}>Страна производитель:</div>
          <div style={{ fontSize: '7.4pt', fontWeight: 'bold', marginTop: '0.3mm' }}>{countryDisplay}</div>
        </div>
      </div>

      {/* 3. Storage conditions */}
      <div
        style={{
          fontSize: '4.5pt',
          fontFamily: 'Arial, Helvetica, sans-serif',
          lineHeight: '1.1',
          textAlign: 'center',
          height: '5.5mm',
          minHeight: '5.5mm',
          maxHeight: '5.5mm',
          flexShrink: 0,
          overflow: 'hidden',
        }}
      >
        {storageConditions}
      </div>

      {/* 4. Table: 4 columns */}
      <div
        style={{
          border: '0.8pt solid #000',
          display: 'grid',
          gridTemplateColumns: '1.2fr 1fr 1.2fr 0.8fr',
          flexShrink: 0,
        }}
      >
        {/* Col 1 */}
        <div style={{ borderRight: '0.5pt solid #000', textAlign: 'center' }}>
          <div style={{ fontSize: '4pt', borderBottom: '0.5pt solid #000', padding: '0.2mm 0', whiteSpace: 'nowrap' }}>
            Дата производство
          </div>
          <div style={{ fontSize: '5.5pt', fontWeight: 'bold', padding: '0.3mm 0' }}>{productionDate}</div>
        </div>
        {/* Col 2 */}
        <div style={{ borderRight: '0.5pt solid #000', textAlign: 'center' }}>
          <div style={{ fontSize: '4pt', borderBottom: '0.5pt solid #000', padding: '0.2mm 0', whiteSpace: 'nowrap' }}>
            Срок годности
          </div>
          <div style={{ fontSize: '5.5pt', fontWeight: 'bold', padding: '0.3mm 0' }}>{shelfLife}</div>
        </div>
        {/* Col 3 */}
        <div style={{ borderRight: '0.5pt solid #000', textAlign: 'center' }}>
          <div style={{ fontSize: '4pt', borderBottom: '0.5pt solid #000', padding: '0.2mm 0', whiteSpace: 'nowrap' }}>
            Дата упаковки
          </div>
          <div style={{ fontSize: '5.5pt', fontWeight: 'bold', padding: '0.3mm 0' }}>{packagingDate}</div>
        </div>
        {/* Col 4 */}
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '4pt', borderBottom: '0.5pt solid #000', padding: '0.2mm 0' }}>
            Вес:
          </div>
          <div style={{ fontSize: '5.5pt', fontWeight: 'bold', padding: '0.3mm 0' }}>{weightDisplay}</div>
        </div>
      </div>

      {/* 5. Bottom: Icons + Barcode */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1.5mm',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5mm',
            width: '6mm',
            flexShrink: 0,
          }}
        >
          <FoodSafeIcon size={14} />
          <EacSymbol size={11} />
        </div>

        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
          <BarcodeSvg value={barcodeValue} width={1.3} height={28} />
          </div>
          <div
            style={{
              fontFamily: 'Arial, sans-serif',
              fontSize: '6.5pt',
              fontWeight: 'bold',
              letterSpacing: '0.5px',
              textAlign: 'center',
              marginTop: '0.2mm',
            }}
          >
            {barcodeValue}
          </div>
        </div>
      </div>
    </div>
  );
};

// ── Main Modal Component ───────────────────────────────────────────────────

export const ProductLabelModal: React.FC<ProductLabelModalProps> = ({
  isOpen,
  onClose,
  orderIds,
  ordersMap = {},
}) => {
  const [labels, setLabels] = useState<ProductLabel[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getTodayFormatted = () => {
    const d = new Date();
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${day}.${month}.${d.getFullYear()}`;
  };

  const [packagingDate, setPackagingDate] = useState(getTodayFormatted());
  // The backend returns the saved production date for each product. This field
  // is an optional batch override, applied only after the user clicks Apply.
  const [productionDate, setProductionDate] = useState('');
  const [productionDateOverride, setProductionDateOverride] = useState(false);
  const [shelfLife, setShelfLife] = useState('6 мес.');
  const [storageConditions, setStorageConditions] = useState(
    'Условия хранения хранить в сухом, чистом, прохладном месте при температуре от +5°C до +25°C и относительной влажности воздуха не более 75%.'
  );

  useEffect(() => {
    if (isOpen && orderIds.length > 0) {
      setProductionDateOverride(false);
      setProductionDate('');
      void loadLabels(null);
    } else {
      setLabels([]);
      setError(null);
    }
  }, [isOpen, orderIds]);

  const loadLabels = async (productionYearOverride: string | null = null) => {
    setIsLoading(true);
    setError(null);
    try {
      const orderDetails = orderIds.map((id) => ordersMap[id]).filter((order): order is Order => Boolean(order));
      const res = await api.getProductLabels(
        orderIds,
        packagingDate,
        productionYearOverride || undefined,
        orderDetails
      );
      setLabels(res.labels || []);
      if (res.labels && res.labels[0]) {
        if (res.labels[0].shelfLife) setShelfLife(res.labels[0].shelfLife);
        if (!productionYearOverride && res.labels[0].productionYear) {
          setProductionDate(res.labels[0].productionYear);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Хатогӣ ҳангоми гирифтани этикеткаҳо');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDirectPrint = async () => {
    try {
      const printContainer = document.querySelector('.print-only');
      if (!printContainer || labels.length === 0) throw new Error('Этикетки барои чоп ёфт нашуданд');

      const printFrame = document.createElement('iframe');
      printFrame.title = 'Печать этикеток 58×40 мм';
      printFrame.style.position = 'fixed';
      printFrame.style.left = '-10000px';
      printFrame.style.top = '0';
      printFrame.style.width = '58mm';
      printFrame.style.height = '40mm';
      printFrame.style.border = '0';
      document.body.appendChild(printFrame);
      const printDoc = printFrame.contentDocument;
      if (!printDoc) throw new Error('Не удалось подготовить окно печати');

      printDoc.open();
      printDoc.write(`<!doctype html>
        <html><head><meta charset="utf-8"><title>Этикетки 58×40 мм</title>
        <style>
          @page { size: 58mm 40mm; margin: 0; }
          html, body { width: 58mm; margin: 0; padding: 0; }
          body { color: #000; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .print-only { display: block !important; width: 58mm; margin: 0; padding: 0; }
          .thermal-product-label {
            width: 58mm !important; height: 40mm !important; min-height: 40mm !important;
            max-width: 58mm !important; max-height: 40mm !important; box-sizing: border-box !important;
            margin: 0 !important; overflow: hidden !important; break-inside: avoid !important;
            page-break-inside: avoid !important; page-break-after: always !important; break-after: page !important;
          }
          .thermal-product-label:last-child { page-break-after: auto !important; break-after: auto !important; }
        </style></head><body>${printContainer.innerHTML}</body></html>`);
      printDoc.close();

      const cleanup = () => window.setTimeout(() => printFrame.remove(), 1000);
      printFrame.contentWindow?.addEventListener('afterprint', cleanup, { once: true });
      window.setTimeout(() => {
        printFrame.contentWindow?.focus();
        printFrame.contentWindow?.print();
      }, 100);
      window.setTimeout(cleanup, 60000);
    } catch (err: any) {
      alert(`Не удалось подготовить печать: ${err.message || 'неизвестная ошибка'}`);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      {/* ── Interactive Modal ─────────────────────────────────────── */}
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 no-print">
        <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full max-h-[92vh] flex flex-col border border-slate-200">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-purple-600 text-white shadow-xs">
                <Tag className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 text-base">
                  Этикеткаи мол (Маркировка) — {orderIds.length} дона
                </h2>
                <p className="text-xs text-slate-500">
                  Шаблони расмии WB · Ҷадвали 4-сутуна · Штрихкод ва нишонаҳои EAC / Хӯрокворӣ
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
          <div className="px-6 py-3 bg-slate-100/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-500" />
                <span className="font-semibold text-slate-700">Дата упаковки:</span>
                <input
                  type="text"
                  value={packagingDate}
                  onChange={(e) => setPackagingDate(e.target.value)}
                  className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-medium w-28 focus:ring-1 focus:ring-purple-500"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-700">Дата пр-ва:</span>
                <input
                  type="text"
                  value={productionDate}
                  onChange={(e) => setProductionDate(e.target.value)}
                  className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-medium w-24 focus:ring-1 focus:ring-purple-500"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-700">Срок годности:</span>
                <input
                  type="text"
                  value={shelfLife}
                  onChange={(e) => setShelfLife(e.target.value)}
                  className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-medium w-24 focus:ring-1 focus:ring-purple-500"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-700">Условия:</span>
                <input
                  type="text"
                  value={storageConditions}
                  onChange={(e) => setStorageConditions(e.target.value)}
                  className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-medium w-40 focus:ring-1 focus:ring-purple-500 truncate"
                  title={storageConditions}
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  const override = productionDate.trim();
                  setProductionDateOverride(Boolean(override));
                  void loadLabels(override || null);
                }}
                disabled={isLoading}
                className="px-3 py-1 bg-purple-600 hover:bg-purple-700 text-white font-semibold rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
                Татбиқ
              </button>
            </div>

            <div className="text-slate-500 text-[11px] font-medium">
              Формат: <b>58 × 40 мм</b> (ё 58 × 60 мм)
            </div>
          </div>

          {/* Body */}
          <div className="p-6 overflow-y-auto flex-1 bg-slate-50">
            {isLoading ? (
              <div className="py-20 text-center space-y-3">
                <Loader2 className="w-8 h-8 animate-spin mx-auto text-purple-600" />
                <p className="text-xs font-medium text-slate-600">Гирифтани маълумоти молҳо...</p>
              </div>
            ) : error ? (
              <div className="p-4 bg-rose-50 text-rose-800 rounded-xl border border-rose-200 text-xs">
                <p className="font-bold mb-1">Хатогӣ:</p>
                <p>{error}</p>
              </div>
            ) : labels.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">Ягон мол ёфт нашуд.</div>
            ) : (
              <div className="flex flex-wrap gap-5 justify-center">
                {labels.map((lbl, idx) => (
                  <LabelCard
                    key={`${lbl.orderId}-${idx}`}
                    lbl={lbl}
                    packagingDate={packagingDate}
                    productionDate={productionDateOverride ? productionDate : (lbl.productionYear || '')}
                    shelfLife={shelfLife}
                    storageConditions={storageConditions}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
            <div className="text-xs text-slate-500">
              Маслиҳат: Дар равзанаи чоп <b>«Поля: Нет (Margins: None)»</b>-ро интихоб намоед.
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
                onClick={handleDirectPrint}
                disabled={isLoading || labels.length === 0}
                className="px-5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl shadow-md transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Печать ({labels.length} дона)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Print-only container (Sends exact thermal layout to printer) ── */}
      <div className="print-only">
        {labels.map((lbl, idx) => (
          <PrintLabel
            key={`print-${lbl.orderId}-${idx}`}
            lbl={lbl}
            packagingDate={packagingDate}
            productionDate={productionDateOverride ? productionDate : (lbl.productionYear || '')}
            shelfLife={shelfLife}
            storageConditions={storageConditions}
          />
        ))}
      </div>
    </>
  );
};
