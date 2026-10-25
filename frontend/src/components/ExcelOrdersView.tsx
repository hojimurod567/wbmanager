import React, { useState, useEffect, useRef } from 'react';
import {
  Upload,
  FileSpreadsheet,
  Printer,
  Trash2,
  RefreshCw,
  Search,
  CheckSquare,
  Square,
  Calendar,
  Eye,
  AlertCircle,
  CheckCircle2,
  PackageCheck
} from 'lucide-react';
import { api } from '../services/api';
import type { ExcelOrder } from '../types';

export const ExcelOrdersView: React.FC = () => {
  const [orders, setOrders] = useState<ExcelOrder[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [packagingDate, setPackagingDate] = useState<string>(
    new Date().toLocaleDateString('ru-RU')
  );
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Preview Modal
  const [previewOrder, setPreviewOrder] = useState<ExcelOrder | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load orders from API
  const loadOrders = async () => {
    setIsLoading(true);
    try {
      const res = await api.getExcelOrders(100, 0, searchQuery);
      setOrders(res.data);
      setTotalCount(res.total);
    } catch (err: any) {
      console.error(err);
      showToast(err.message || 'Хатогӣ ҳангоми хондани заказҳои Excel', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [searchQuery]);

  const showToast = (text: string, type: 'success' | 'error') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 5000);
  };

  // Upload Excel file
  const handleFileUpload = async (file: File) => {
    setIsLoading(true);
    try {
      const res = await api.uploadExcelOrders(file);
      showToast(res.message || 'Файл бо муваффақият бор карда шуд!', 'success');
      loadOrders();
    } catch (err: any) {
      showToast(err.message || 'Хатогӣ ҳангоми боркунии файл', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Load from local fe folder
  const handleLoadLocal = async () => {
    setIsLoading(true);
    try {
      const res = await api.loadLocalExcelOrders();
      showToast(res.message || 'Файлҳои маҳаллӣ бо муваффақият хонда шуданд!', 'success');
      loadOrders();
    } catch (err: any) {
      showToast(err.message || 'Хатогӣ ҳангоми хондани файлҳои маҳаллӣ', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Clear orders
  const handleClear = async () => {
    if (!window.confirm('Оё мутмаин ҳастед, ки мехоҳед ҳамаи сатрҳои заказҳоро тоза кунед?')) return;
    setIsLoading(true);
    try {
      await api.clearExcelOrders();
      setSelectedIds([]);
      showToast('Базаи заказҳои Excel тоза карда шуд', 'success');
      loadOrders();
    } catch (err: any) {
      showToast(err.message || 'Хатогӣ ҳангоми тозакунӣ', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Toggle selection
  const handleToggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedIds.length === orders.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(orders.map((o) => o.id));
    }
  };

  // Generate & Download PDF 58x40 mm labels
  const handleGeneratePdf = async (targetIds?: number[]) => {
    const idsToPrint = targetIds || (selectedIds.length > 0 ? selectedIds : orders.map((o) => o.id));
    if (idsToPrint.length === 0) {
      showToast('Ягон сатр барои чоп интихоб нашудааст', 'error');
      return;
    }

    try {
      setIsLoading(true);
      const blob = await api.generateExcelPdfLabels(idsToPrint, packagingDate);
      const url = window.URL.createObjectURL(blob);

      // Open in new tab for direct printing or download
      const printWindow = window.open(url, '_blank');
      if (!printWindow) {
        // Fallback to download
        const a = document.createElement('a');
        a.href = url;
        a.download = `wb_labels_58x40_${Date.now()}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
      showToast(`PDF бо ${idsToPrint.length} этикетка сохта шуд!`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Хатогӣ ҳангоми тавлиди PDF', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const allSelected = orders.length > 0 && selectedIds.length === orders.length;

  return (
    <div className="space-y-4 font-sans animate-in fade-in duration-200">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 shadow-xs ${
            toastMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs font-semibold">
            {toastMessage.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className="text-xs font-bold px-2 py-1 opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}

      {/* Top Banner & File Upload Section */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-gradient-to-br from-purple-600 to-indigo-600 text-white rounded-2xl shadow-md">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                Заказҳо аз Excel ва Генератори Этикеткаҳо (58×40 мм)
                <span className="px-2 py-0.5 bg-purple-100 text-purple-800 text-[10px] font-bold rounded-full">
                  Лоиҳаи fe
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Хондани файлҳои таҳвили Wildberries (wb-gi-*.xlsx) ва чоп кардани этикеткаҳои 58x40 мм бо ном, артикул, нарх ва штрихкод.
              </p>
            </div>
          </div>

          {/* Quick upload buttons */}
          <div className="flex items-center flex-wrap gap-2 w-full lg:w-auto">
            <input
              type="file"
              ref={fileInputRef}
              accept=".xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  handleFileUpload(e.target.files[0]);
                }
              }}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading}
              className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              Бор кардани Excel (.xlsx)
            </button>

            <button
              onClick={handleLoadLocal}
              disabled={isLoading}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-all border border-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Хондани файлҳо аз папкаи fe ё Downloads"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              Бор кардан аз ҷузвдони fe
            </button>
          </div>
        </div>

        {/* Filters and Controls */}
        <div className="pt-3 border-t border-slate-100 flex flex-col md:flex-row items-center justify-between gap-3">
          {/* Search */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ҷустуҷӯ аз рӯи ном, артикул, стикер..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
            />
          </div>

          {/* Date Picker & Action buttons */}
          <div className="flex items-center flex-wrap gap-2.5 w-full md:w-auto justify-end">
            <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 border border-slate-200 rounded-xl text-xs">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-slate-600 font-medium">Санаи бастубанд:</span>
              <input
                type="text"
                value={packagingDate}
                onChange={(e) => setPackagingDate(e.target.value)}
                className="w-24 px-1.5 py-0.5 border border-slate-300 rounded bg-white text-slate-900 font-semibold text-center focus:outline-none focus:ring-1 focus:ring-purple-500"
              />
            </div>

            {/* Print 58x40 PDF */}
            <button
              onClick={() => handleGeneratePdf()}
              disabled={orders.length === 0 || isLoading}
              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Printer className="w-4 h-4" />
              Чопи этикеткаҳо 58×40 (PDF)
              {selectedIds.length > 0 && ` (${selectedIds.length})`}
            </button>

            {/* Clear Database */}
            {orders.length > 0 && (
              <button
                onClick={handleClear}
                disabled={isLoading}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                title="Тоза кардани рӯйхат"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table Section */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Table Header Controls */}
        <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
          <div className="flex items-center gap-3">
            <button
              onClick={handleSelectAll}
              disabled={orders.length === 0}
              className="flex items-center gap-1.5 text-slate-700 hover:text-purple-700 font-semibold cursor-pointer disabled:opacity-40"
            >
              {allSelected ? (
                <CheckSquare className="w-4 h-4 text-purple-600" />
              ) : (
                <Square className="w-4 h-4 text-slate-400" />
              )}
              {allSelected ? 'Бекор кардани интихоб' : 'Интихоби ҳама'}
            </button>
            <span className="text-slate-500">
              Ҳамагӣ: <strong className="text-slate-900">{totalCount}</strong> сатр
              {selectedIds.length > 0 && (
                <span className="ml-2 text-purple-700 font-semibold">
                  (Интихобшуда: {selectedIds.length})
                </span>
              )}
            </span>
          </div>

          {selectedIds.length > 0 && (
            <button
              onClick={() => handleGeneratePdf(selectedIds)}
              className="text-purple-700 hover:text-purple-900 font-bold flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Чопи {selectedIds.length} этикеткаи интихобшуда
            </button>
          )}
        </div>

        {/* Table Content */}
        {isLoading && orders.length === 0 ? (
          <div className="py-16 text-center text-slate-500 text-xs">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-purple-600 mb-2" />
            Дар ҳоли хондани маълумот...
          </div>
        ) : orders.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <div className="w-12 h-12 bg-purple-50 text-purple-600 rounded-full flex items-center justify-center mx-auto">
              <PackageCheck className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-800">Дар база ягон закази Excel нест</h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                Шумо метавонед файли Excel (.xlsx)-ро бор кунед ё тугмаи «Бор кардан аз ҷузвдони fe»-ро пахш намоед.
              </p>
            </div>
            <button
              onClick={handleLoadLocal}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Бор кардан аз ҷузвдони fe
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-3 w-10 text-center"></th>
                  <th className="py-3 px-3 w-12 text-slate-400">№</th>
                  <th className="py-3 px-3">Номи мол (Наименование)</th>
                  <th className="py-3 px-3">Артикул</th>
                  <th className="py-3 px-3">Кишвар (Страна)</th>
                  <th className="py-3 px-3">Вазн (Вес)</th>
                  <th className="py-3 px-3">Нарх</th>
                  <th className="py-3 px-3">Стикер</th>
                  <th className="py-3 px-3 text-right">Амалҳо</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((o, idx) => {
                  const isSelected = selectedIds.includes(o.id);
                  return (
                    <tr
                      key={o.id}
                      className={`hover:bg-purple-50/40 transition-colors ${
                        isSelected ? 'bg-purple-50/60' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3 text-center">
                        <button
                          onClick={() => handleToggleSelect(o.id)}
                          className="cursor-pointer text-slate-400 hover:text-purple-600"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-purple-600" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px]">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 max-w-xs truncate">
                        {o.title}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-purple-700 font-semibold">
                        {o.vendor_code || '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 bg-blue-50 text-blue-800 font-bold text-[11px] rounded-md border border-blue-200 whitespace-nowrap">
                          {o.country || 'Россия'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 bg-amber-50 text-amber-900 font-black text-[11px] rounded-md border border-amber-200 whitespace-nowrap">
                          {o.weight || '500 гр.'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-800 whitespace-nowrap">
                        {o.price ? `${o.price} ${o.currency || '₽'}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700 bg-slate-50 rounded">
                        {o.sticker || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
                        <button
                          onClick={() => setPreviewOrder(o)}
                          className="p-1 text-slate-400 hover:text-purple-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                          title="Пешнамоиши этикетка"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleGeneratePdf([o.id])}
                          className="p-1 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                          title="Чопи ин этикетка"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Label Preview Modal (Exact replica of этикетки.pdf: 58x60 mm, Times New Roman) */}
      {previewOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Printer className="w-4 h-4 text-purple-600" />
                Пешнамоиши этикетка (58×60 мм / Times New Roman)
              </h3>
              <button
                onClick={() => setPreviewOrder(null)}
                className="w-7 h-7 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Thermal Label Mockup (58x60 mm ratio) with Times New Roman & exact layout */}
            <div className="flex justify-center py-2">
              {/* Professional label card — matches PDF design */}
              <div
                style={{
                  fontFamily: '"Times New Roman", Times, Georgia, serif',
                  width: '219px',
                  height: '227px',
                  position: 'relative',
                  boxSizing: 'border-box',
                  border: '1.5px solid #1a1a2e',
                  borderRadius: '4px',
                  backgroundColor: '#fff',
                  overflow: 'hidden',
                  userSelect: 'none',
                  flexShrink: 0,
                }}
              >
                {/* Inner border */}
                <div style={{
                  position: 'absolute', inset: '3px',
                  border: '0.5px solid #b0b8d0', borderRadius: '3px',
                  pointerEvents: 'none', zIndex: 1,
                }} />

                {/* Header */}
                <div style={{
                  position: 'absolute', top: '4px', left: '4px', right: '4px',
                  height: '68px', backgroundColor: '#eef2ff',
                  borderRadius: '2px 2px 0 0',
                  display: 'flex', flexDirection: 'column',
                  justifyContent: 'center', alignItems: 'center',
                  paddingLeft: '8px', paddingRight: '38px', zIndex: 2,
                }}>
                  {/* WB badge */}
                  <div style={{
                    position: 'absolute', top: '4px', right: '5px',
                    backgroundColor: '#CB11AB', color: '#fff',
                    fontSize: '8px', fontWeight: 'bold', borderRadius: '3px',
                    width: '32px', height: '16px',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>WB</div>

                  {/* Title */}
                  <div style={{
                    fontWeight: 'bold', fontSize: '10px', color: '#1a1a2e',
                    lineHeight: '1.25', textAlign: 'center',
                    paddingRight: '28px', wordBreak: 'break-word',
                    overflow: 'hidden', maxHeight: '38px',
                  }}>
                    {previewOrder.title}
                  </div>

                  {/* Article WB */}
                  <div style={{
                    fontSize: '7px', color: '#556080',
                    textAlign: 'center', marginTop: '3px', paddingRight: '28px',
                  }}>
                    Арт. WB: {previewOrder.nm_id || previewOrder.vendor_code}
                  </div>
                </div>

                {/* Divider header→body */}
                <div style={{
                  position: 'absolute', top: '76px', left: '7px', right: '7px',
                  height: '1px', backgroundColor: '#b0b8d0', zIndex: 2,
                }} />

                {/* Body rows */}
                <div style={{
                  position: 'absolute', top: '80px', left: '8px', right: '8px', zIndex: 2,
                }}>
                  {[
                    { key: 'Страна:', value: previewOrder.country || 'Россия', bold: true },
                    { key: 'Год пр-ва:', value: '09.2024 г.', bold: false },
                    { key: 'Дата упак.:', value: packagingDate, bold: false },
                    { key: 'Вес:', value: previewOrder.weight || '500 гр.', bold: true },
                    { key: 'Срок годн.:', value: previewOrder.shelf_life || '12 месяцев', bold: false },
                  ].map(({ key, value, bold }) => (
                    <div key={key} style={{
                      display: 'flex', alignItems: 'baseline',
                      marginBottom: '3.5px', lineHeight: '1',
                    }}>
                      <span style={{
                        fontSize: '8px', fontWeight: 'bold',
                        color: '#1a1a2e', marginRight: '3px', whiteSpace: 'nowrap',
                      }}>{key}</span>
                      <span style={{
                        fontSize: '8.5px',
                        fontWeight: bold ? 'bold' : 'normal',
                        color: '#2d2d2d',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      }}>{value}</span>
                    </div>
                  ))}
                </div>

                {/* Divider body→footer */}
                <div style={{
                  position: 'absolute', bottom: '31px', left: '7px', right: '7px',
                  height: '1px', backgroundColor: '#b0b8d0', zIndex: 2,
                }} />

                {/* Footer */}
                <div style={{
                  position: 'absolute', bottom: '4px', left: '4px', right: '4px',
                  height: '26px', backgroundColor: '#1a1a2e',
                  borderRadius: '0 0 2px 2px',
                  display: 'flex', flexDirection: 'column',
                  alignItems: 'center', justifyContent: 'center', zIndex: 2,
                }}>
                  <div style={{ fontSize: '6.5px', color: '#fff', lineHeight: '1.3', textAlign: 'center' }}>
                    Претензии: info@abcnuts.ru
                  </div>
                  <div style={{ fontSize: '6.5px', color: '#fff', lineHeight: '1.3', textAlign: 'center' }}>
                    www.eastnuts.ru
                  </div>
                </div>
              </div>

            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <button
                onClick={() => setPreviewOrder(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl"
              >
                Пӯшидан
              </button>
              <button
                onClick={() => {
                  handleGeneratePdf([previewOrder.id]);
                  setPreviewOrder(null);
                }}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Чоп кардан (PDF)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
