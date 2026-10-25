import React, { useState, useMemo } from 'react';
import {
  Boxes,
  Search,
  Plus,
  Edit2,
  Trash2,
  Printer,
  RefreshCw,
  Globe2,
  Weight,
  Tag,
  CheckCircle2,
  AlertCircle,
  Calendar,
  ExternalLink,
  FileSpreadsheet,
  UploadCloud,
  Image,
} from 'lucide-react';
import type { ProductItem } from '../types';
import { api } from '../services/api';
import { LabelCard } from './ProductLabelModal';

interface ProductManagementViewProps {
  products: ProductItem[];
  onReloadProducts: () => void;
  isLoading: boolean;
  onSyncSqlite: () => void;
  isSyncingSqlite: boolean;
}

export const ProductManagementView: React.FC<ProductManagementViewProps> = ({
  products,
  onReloadProducts,
  isLoading,
  onSyncSqlite,
  isSyncingSqlite,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCountry, setSelectedCountry] = useState('all');
  const [selectedWeight, setSelectedWeight] = useState('all');

  // Notification Toast
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Edit / Add Modal state
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState<Partial<ProductItem>>({
    country: 'Россия',
    weight: '500 гр.',
    shelf_life: '12 месяцев',
    production_date: '09.2024 г.',
    email: 'info@abcnuts.ru',
    website: 'www.eastnuts.ru',
  });
  const [isSaving, setIsSaving] = useState(false);

  // Label Preview Modal state
  const [previewProduct, setPreviewProduct] = useState<ProductItem | null>(null);
  const [labelQuantity, setLabelQuantity] = useState(1);
  const [labelProductionDate, setLabelProductionDate] = useState('');
  const [packagingDate, setPackagingDate] = useState(() => {
    const d = new Date();
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}.${month}.${year} г.`;
  });
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isImportingExcel, setIsImportingExcel] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 5000);
  };

  const handleImportExcel = async (file?: File) => {
    setIsImportingExcel(true);
    try {
      const res = await api.importProductsFromExcel(file);
      showToast(res.message || `Муваффақ! ${res.imported_count} мол ворид шуд.`);
      onReloadProducts();
    } catch (err: any) {
      showToast(err.message || 'Хатогӣ ҳангоми воридоти молҳо аз Excel', 'error');
    } finally {
      setIsImportingExcel(false);
    }
  };

  // Distinct countries list
  const countries = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.country?.trim()) set.add(p.country.trim());
    });
    return Array.from(set).sort();
  }, [products]);

  // Distinct weights list
  const weights = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.weight?.trim()) set.add(p.weight.trim());
    });
    return Array.from(set).sort();
  }, [products]);

  // Filtered products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchSearch =
        !search.trim() ||
        p.title.toLowerCase().includes(search.toLowerCase()) ||
        String(p.nm_id).includes(search) ||
        (p.vendor_code && p.vendor_code.toLowerCase().includes(search.toLowerCase())) ||
        (p.barcode && p.barcode.includes(search)) ||
        (p.country && p.country.toLowerCase().includes(search.toLowerCase()));

      const matchCountry = selectedCountry === 'all' || p.country === selectedCountry;
      const matchWeight = selectedWeight === 'all' || p.weight === selectedWeight;

      return matchSearch && matchCountry && matchWeight;
    });
  }, [products, search, selectedCountry, selectedWeight]);

  // Handle opening form modal for Add
  const handleOpenAdd = () => {
    setIsEditing(false);
    setFormData({
      nm_id: undefined,
      title: '',
      vendor_code: '',
      country: 'Россия',
      weight: '500 гр.',
      shelf_life: '12 месяцев',
      production_date: '09.2024 г.',
      brand: 'ABCNUTS',
      email: 'info@abcnuts.ru',
      website: 'www.eastnuts.ru',
      barcode: '',
    });
    setIsFormModalOpen(true);
  };

  // Handle opening form modal for Edit
  const handleOpenEdit = (product: ProductItem) => {
    setIsEditing(true);
    setFormData({ ...product });
    setIsFormModalOpen(true);
  };

  // Handle form submission (Create or Update)
  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nm_id || !formData.title?.trim()) {
      showToast('Лутфан Артикул WB ва Номи молро пур кунед', 'error');
      return;
    }

    setIsSaving(true);
    try {
      if (isEditing) {
        await api.updateProduct(Number(formData.nm_id), formData);
        showToast(`Моли #${formData.nm_id} муваффақона нав шуд!`);
      } else {
        await api.createProduct({
          ...formData,
          nm_id: Number(formData.nm_id),
        });
        showToast(`Моли нави #${formData.nm_id} ба базаи SQLite илова шуд!`);
      }
      setIsFormModalOpen(false);
      onReloadProducts();
    } catch (err: any) {
      showToast(err.message || 'Хатогӣ ҳангоми сабти маълумот', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Handle Delete product
  const handleDeleteProduct = async (product: ProductItem) => {
    if (!window.confirm(`Шумо дар ҳақиқат мехоҳед моли «${product.title}» (#${product.nm_id})-ро аз база ҳазф кунед?`)) {
      return;
    }

    try {
      await api.deleteProduct(product.nm_id);
      showToast(`Моли #${product.nm_id} аз база ҳазф шуд!`);
      onReloadProducts();
    } catch (err: any) {
      showToast(err.message || 'Хатогӣ ҳангоми ҳазфи мол', 'error');
    }
  };

  // Handle Generate and Download Single Product PDF (58x60 mm)
  const handleDownloadSinglePdf = async (product: ProductItem) => {
    let printFrame: HTMLIFrameElement | null = null;
    let pdfUrl = '';
    try {
      setIsGeneratingPdf(true);
      const quantity = Math.min(500, Math.max(1, Math.floor(Number(labelQuantity) || 1)));
      const blob = await api.generateSingleProductPdf(product.nm_id, packagingDate, quantity, labelProductionDate);
      pdfUrl = window.URL.createObjectURL(blob);
      printFrame = document.createElement('iframe');
      printFrame.title = `Чопи ${quantity} этикетка`;
      printFrame.style.position = 'fixed';
      printFrame.style.right = '0';
      printFrame.style.bottom = '0';
      printFrame.style.width = '1px';
      printFrame.style.height = '1px';
      printFrame.style.border = '0';
      printFrame.style.opacity = '0';
      document.body.appendChild(printFrame);

      const frame = printFrame;
      const objectUrl = pdfUrl;
      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        window.clearTimeout(fallbackCleanup);
        frame.remove();
        window.URL.revokeObjectURL(objectUrl);
      };
      const fallbackCleanup = window.setTimeout(cleanup, 120_000);
      frame.onload = () => {
        window.setTimeout(() => {
          try {
            frame.contentWindow?.focus();
            frame.contentWindow?.addEventListener('afterprint', cleanup, { once: true });
            frame.contentWindow?.print();
            showToast(`Равзанаи чоп барои ${quantity} этикетка кушода шуд.`);
          } catch {
            cleanup();
            showToast('Браузер чопи мустақимро манъ кард. PDF-ро дар браузер кушоед ва Ctrl+P пахш кунед.', 'error');
          }
        }, 500);
      };
      frame.src = pdfUrl;
    } catch (err: any) {
      if (printFrame) printFrame.remove();
      if (pdfUrl) window.URL.revokeObjectURL(pdfUrl);
      showToast(err.message || 'Хатогӣ ҳангоми тавлиди PDF', 'error');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 shadow-xs ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs font-semibold">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
          <button onClick={() => setToast(null)} className="text-xs font-bold px-2 py-1 opacity-70 hover:opacity-100">
            ✕
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-indigo-600 uppercase tracking-wider">
            <Boxes className="w-4 h-4" />
            Каталоги молҳо дар SQLite
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
            Управление товарами (Идоракунии молҳо)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Дар ин бахш ҳамаи {products.length} моли база сабт аст. Шумо метавонед кишвар, вазн ва намуди этикеткаи 58×60 мм-ро идора намоед.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Hidden File Input */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleImportExcel(file);
              e.target.value = '';
            }}
            accept=".xlsx,.xls"
            className="hidden"
          />

          <button
            onClick={() => handleImportExcel()}
            disabled={isImportingExcel}
            className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            title="Воридоти худкор аз файли «Продукты-*.xlsx» дар папкаи Telegram Desktop"
          >
            <FileSpreadsheet className={`w-4 h-4 ${isImportingExcel ? 'animate-spin' : ''}`} />
            <span>{isImportingExcel ? 'Ворид шуда истодааст...' : 'Импорт аз Продукты (Excel)'}</span>
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isImportingExcel}
            className="p-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl transition-colors cursor-pointer"
            title="Интихоби файли дигари Excel аз компютер"
          >
            <UploadCloud className="w-4 h-4" />
          </button>

          <button
            onClick={handleOpenAdd}
            className="px-4 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-2 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Иловаи моли нав</span>
          </button>

          <button
            onClick={onSyncSqlite}
            disabled={isSyncingSqlite}
            className="px-3.5 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold rounded-xl border border-indigo-200 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            title="Ҳамаи молҳоро аз Wildberries ба база ворид кунед"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSqlite ? 'animate-spin' : ''}`} />
            <span>Синхронизатсия бо WB</span>
          </button>

          <button
            onClick={onReloadProducts}
            disabled={isLoading}
            className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors cursor-pointer"
            title="Навсозии рӯйхат"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filters & Search Bar */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-3.5">
        <div className="flex flex-col md:flex-row items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Ҷустуҷӯ аз рӯи номи мол, артикул WB, артикули фурӯшанда ё кишвар..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
            />
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 shrink-0">
            Нишон дода шуд: <span className="font-bold text-slate-900">{filteredProducts.length}</span> аз {products.length}
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 text-xs">
          {/* Country filter */}
          <div className="flex items-center gap-1.5 shrink-0 mr-2 text-slate-500 font-bold">
            <Globe2 className="w-3.5 h-3.5 text-blue-600" />
            <span>Кишвар:</span>
          </div>
          <button
            onClick={() => setSelectedCountry('all')}
            className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              selectedCountry === 'all'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
            }`}
          >
            Ҳама ({products.length})
          </button>
          {countries.slice(0, 7).map((c) => (
            <button
              key={c}
              onClick={() => setSelectedCountry(c)}
              className={`px-3 py-1 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                selectedCountry === c
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
              }`}
            >
              {c}
            </button>
          ))}

          {/* Weight filter */}
          <div className="flex items-center gap-1.5 shrink-0 ml-4 mr-2 text-slate-500 font-bold">
            <Weight className="w-3.5 h-3.5 text-emerald-600" />
            <span>Вазн:</span>
          </div>
          <button
            onClick={() => setSelectedWeight('all')}
            className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              selectedWeight === 'all'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
            }`}
          >
            Ҳама
          </button>
          {weights.slice(0, 6).map((w) => (
            <button
              key={w}
              onClick={() => setSelectedWeight(w)}
              className={`px-3 py-1 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                selectedWeight === w
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
              }`}
            >
              {w}
            </button>
          ))}
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="py-20 text-center space-y-3">
            <RefreshCw className="w-8 h-8 animate-spin text-indigo-600 mx-auto" />
            <p className="text-xs font-medium text-slate-500">Боркунии каталоги молҳо аз базаи SQLite...</p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <Boxes className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">Ягон мол ёфт нашуд</p>
            <p className="text-xs text-slate-400">Лутфан ҷустуҷӯ ё филтрҳоро дигар кунед ё моли нав илова намоед.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-600 uppercase text-[10px] font-bold border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-3 text-center">Сурат</th>
                  <th className="py-3.5 px-4">Артикул WB</th>
                  <th className="py-3.5 px-4">Арт. фурӯшанда</th>
                  <th className="py-3.5 px-4">Номи мол</th>
                  <th className="py-3.5 px-4">Штрихкод</th>
                  <th className="py-3.5 px-4">Кишвар</th>
                  <th className="py-3.5 px-4">Вазн</th>
                  <th className="py-3.5 px-4">Мӯҳлат</th>
                  <th className="py-3.5 px-4 text-right">Амалҳо</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((p) => (
                  <tr key={p.nm_id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-3 text-center">
                      {p.photo_url ? (
                        <img
                          src={p.photo_url}
                          alt={p.title}
                          className="w-10 h-10 object-cover rounded-lg border border-slate-200 mx-auto shadow-2xs"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-300 mx-auto">
                          <Image className="w-4 h-4" />
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                      <div className="flex items-center gap-1.5">
                        <span className="text-indigo-700 font-extrabold">{p.nm_id}</span>
                        <a
                          href={`https://www.wildberries.ru/catalog/${p.nm_id}/detail.aspx`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-slate-400 hover:text-purple-600"
                          title="Дидан дар сайти Wildberries"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-mono font-bold text-slate-700 truncate max-w-[130px]">
                      {p.vendor_code || '—'}
                    </td>

                    <td className="py-3.5 px-4 font-bold text-slate-900 max-w-xs">
                      <div className="truncate font-bold text-slate-900">{p.title}</div>
                      {p.brand && (
                        <span className="text-[10px] text-purple-600 font-semibold uppercase tracking-wider">{p.brand}</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 font-mono text-[11px] text-slate-700">
                      {p.barcode ? (
                        <span className="px-2 py-0.5 bg-slate-100 rounded text-slate-800 font-mono font-semibold">
                          {p.barcode}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-1 bg-blue-50 text-blue-700 font-bold text-[11px] rounded-lg border border-blue-200/60 inline-flex items-center gap-1">
                        <Globe2 className="w-3 h-3 text-blue-500" />
                        {p.country || 'Россия'}
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 font-bold text-[11px] rounded-lg border border-emerald-200/60 inline-flex items-center gap-1">
                        <Weight className="w-3 h-3 text-emerald-500" />
                        {p.weight || '500 гр.'}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-slate-600">
                      {p.shelf_life || '12 месяцев'}
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => {
                            setLabelQuantity(1);
                            setLabelProductionDate(p.production_date || '');
                            setPreviewProduct(p);
                          }}
                          className="p-1.5 text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors cursor-pointer"
                          title="Пешнамоиши этикеткаи 58×60 мм (Times New Roman)"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleOpenEdit(p)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                          title="Таҳрири маълумоти мол"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteProduct(p)}
                          className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          title="Ҳазф кардан"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Tag className="w-5 h-5 text-indigo-600" />
                {isEditing ? `Таҳрири моли #${formData.nm_id}` : 'Иловаи моли нав ба база'}
              </h3>
              <button
                onClick={() => setIsFormModalOpen(false)}
                className="w-7 h-7 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-3.5 text-xs">
              {/* nm_id and vendor_code */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Артикул WB (nm_id) *
                  </label>
                  <input
                    type="number"
                    disabled={isEditing}
                    required
                    value={formData.nm_id || ''}
                    onChange={(e) => setFormData({ ...formData, nm_id: Number(e.target.value) })}
                    placeholder="Масалан: 140754320"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold focus:bg-white focus:ring-2 focus:ring-purple-500 disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Артикули фурӯшанда
                  </label>
                  <input
                    type="text"
                    value={formData.vendor_code || ''}
                    onChange={(e) => setFormData({ ...formData, vendor_code: e.target.value })}
                    placeholder="Масалан: ABC-001"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Номи пурраи мол *
                </label>
                <input
                  type="text"
                  required
                  value={formData.title || ''}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="Масалан: Макадамия дар пӯст 5А"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-purple-500"
                />
              </div>

              {/* Country and Weight */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Кишвари истеҳсолкунанда
                  </label>
                  <input
                    type="text"
                    value={formData.country || ''}
                    onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                    placeholder="Россия, Китай, Чили..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Вазн (Фасовка)
                  </label>
                  <input
                    type="text"
                    value={formData.weight || ''}
                    onChange={(e) => setFormData({ ...formData, weight: e.target.value })}
                    placeholder="500 гр., 1 кг., 2 кг...."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              {/* Shelf Life and Production Date */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Мӯҳлати нигоҳдорӣ
                  </label>
                  <input
                    type="text"
                    value={formData.shelf_life || ''}
                    onChange={(e) => setFormData({ ...formData, shelf_life: e.target.value })}
                    placeholder="12 месяцев"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Санаи истеҳсол
                  </label>
                  <input
                    type="text"
                    value={formData.production_date || ''}
                    onChange={(e) => setFormData({ ...formData, production_date: e.target.value })}
                    placeholder="09.2024 г."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              {/* Email and Website */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Email барои сифат
                  </label>
                  <input
                    type="text"
                    value={formData.email || 'info@abcnuts.ru'}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Вебсайт
                  </label>
                  <input
                    type="text"
                    value={formData.website || 'www.eastnuts.ru'}
                    onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white"
                  />
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Бекор кардан
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'Дар ҳоли сабт...' : isEditing ? 'Сабти тағйирот' : 'Илова кардан'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Single Product 58x60 mm Label Preview Modal (Exact replica of этикетки.pdf) */}
      {previewProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Printer className="w-4 h-4 text-purple-600" />
                Этикеткаи мол (Маркировка) — 58×40 мм
              </h3>
              <button
                onClick={() => setPreviewProduct(null)}
                className="w-7 h-7 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Packaging date selector */}
            <div className="flex items-center gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <span className="font-semibold text-slate-700">Дата упаковки:</span>
              <input
                type="text"
                value={packagingDate}
                onChange={(e) => setPackagingDate(e.target.value)}
                className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-medium w-32 focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <span className="font-semibold text-slate-700">Дата производства:</span>
              <input
                type="text"
                value={labelProductionDate}
                onChange={(e) => setLabelProductionDate(e.target.value)}
                placeholder="07.2026"
                className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-medium w-32 focus:ring-1 focus:ring-indigo-500"
                aria-label="Дата производства"
              />
            </div>

            <div className="flex items-center gap-3 text-xs bg-purple-50 p-2.5 rounded-xl border border-purple-200">
              <span className="font-semibold text-slate-700">Миқдори этикетка:</span>
              <input
                type="number"
                min={1}
                max={500}
                step={1}
                value={labelQuantity}
                onChange={(e) => setLabelQuantity(Math.min(500, Math.max(1, Number(e.target.value) || 1)))}
                className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-sm font-bold w-24 focus:ring-1 focus:ring-indigo-500"
                aria-label="Миқдори этикетка"
              />
              <span className="text-slate-500">дона чоп мешавад</span>
            </div>

            {/* Preview the same 58×40 mm marking label that the PDF printer receives. */}
            <div className="flex justify-center py-2">
              <LabelCard
                lbl={{
                  orderId: previewProduct.nm_id,
                  nmId: previewProduct.nm_id,
                  title: previewProduct.title,
                  country: previewProduct.country || 'Россия',
                  weight: previewProduct.weight || '500 гр.',
                  shelfLife: previewProduct.shelf_life || '12 месяцев',
                  productionYear: labelProductionDate || previewProduct.production_date || '',
                  packagingDate,
                  email: previewProduct.email || 'info@abcnuts.ru',
                  website: previewProduct.website || 'www.eastnuts.ru',
                  barcode: (previewProduct.barcode || '').split(/[;,\s]+/)[0] || String(previewProduct.nm_id),
                  partA: '',
                  partB: '',
                  photoUrl: previewProduct.photo_url,
                }}
                packagingDate={packagingDate}
                productionDate={labelProductionDate || previewProduct.production_date || ''}
                shelfLife={previewProduct.shelf_life || '12 месяцев'}
                storageConditions="Условия хранения хранить в сухом, чистом, прохладном месте при температуре от +5°C до +25°C и относительной влажности воздуха не более 75%."
              />
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <button
                onClick={() => setPreviewProduct(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
              >
                Пӯшидан
              </button>
              <button
                onClick={() => handleDownloadSinglePdf(previewProduct)}
                disabled={isGeneratingPdf}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                <span>{isGeneratingPdf ? 'Тавлиди PDF...' : `Чопи ${labelQuantity} дона (58×40 мм)`}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
