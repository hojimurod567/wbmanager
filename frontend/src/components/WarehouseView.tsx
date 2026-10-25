import React, { useState, useEffect } from 'react';
import {
  Boxes,
  PlusCircle,
  TrendingDown,
  TrendingUp,
  RotateCcw,
  Search,
  DollarSign,
  Package,
  Layers,
  CheckCircle2,
  ArrowDownRight,
  ArrowUpRight,
  Loader2,
  Trash2,
  Tag,
  ChevronDown,
  ChevronRight,
  Store
} from 'lucide-react';
import type { WarehouseProduct, WarehouseSummary, WarehouseReceipt, WarehouseDeduction } from '../types';
import { api } from '../services/api';

interface ArticleRow {
  article: string;
  weight_kg: number;
  note: string;
}

interface WarehouseViewProps {
  onOrderProcessed?: () => void;
}

export const WarehouseView: React.FC<WarehouseViewProps> = () => {
  const [products, setProducts] = useState<WarehouseProduct[]>([]);
  const [summary, setSummary] = useState<WarehouseSummary | null>(null);
  const [receipts, setReceipts] = useState<WarehouseReceipt[]>([]);
  const [deductions, setDeductions] = useState<WarehouseDeduction[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'stock' | 'receipts' | 'deductions'>('stock');
  const [expandedProductId, setExpandedProductId] = useState<number | null>(null);
  const [articleManagerProductId, setArticleManagerProductId] = useState<number | null>(null);
  const [newArticleForm, setNewArticleForm] = useState({ article: '', weight_kg: 1.0, note: '' });
  const [isSavingArticle, setIsSavingArticle] = useState(false);
  const [shops, setShops] = useState<Array<{ id: string; name: string; token_hint: string; finance_token_hint?: string | null; enabled: boolean }>>([]);
  const [shopName, setShopName] = useState('');
  const [shopToken, setShopToken] = useState('');
  const [shopFinanceToken, setShopFinanceToken] = useState('');
  const [financeTokenDrafts, setFinanceTokenDrafts] = useState<Record<string, string>>({});
  const [isSavingShop, setIsSavingShop] = useState(false);

  // Receipt Modal State
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [receiptForm, setReceiptForm] = useState({
    product_name: '',
    quantity: 150,
    purchase_price: 180,
    production_date: new Date().toISOString().split('T')[0],
    unit: 'кг',
    article: '',
    supplier: '',
    note: ''
  });
  const [articleRows, setArticleRows] = useState<ArticleRow[]>([
    { article: '', weight_kg: 1.0, note: '' }
  ]);
  const [isSubmittingReceipt, setIsSubmittingReceipt] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const stockRes = await api.getWarehouseStock();
      setProducts(stockRes.products || []);
      setSummary(stockRes.summary || null);

      const historyRes = await api.getWarehouseHistory();
      setReceipts(historyRes.receipts || []);
      setDeductions(historyRes.deductions || []);
      const shopsRes = await api.getWarehouseShops();
      setShops(shopsRes.shops || []);
    } catch (err: any) {
      console.error('Error loading warehouse data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim() || !shopToken.trim()) return;
    setIsSavingShop(true);
    try {
      const result = await api.addWarehouseShop({ name: shopName.trim(), token: shopToken.trim(), finance_token: shopFinanceToken.trim() || undefined });
      setShopName('');
      setShopToken('');
      setShopFinanceToken('');
      setToastMessage(result.message || 'Мағоза пайваст шуд.');
      const updated = await api.getWarehouseShops();
      setShops(updated.shops || []);
      try {
        const syncResult = await api.autoDeductWarehouse();
        await loadData();
        setToastMessage(syncResult.message || 'Мағоза пайваст шуд ва заказҳои нав санҷида шуданд.');
      } catch (syncErr: any) {
        setToastMessage(`Мағоза пайваст шуд; ҳамоҳангсозии аввалия: ${syncErr.message || 'баъдтар такрор кунед'}`);
      }
    } catch (err: any) {
      alert(err.message || 'Хатогӣ ҳангоми пайваст кардани токен');
    } finally {
      setIsSavingShop(false);
    }
  };

  const handleRemoveShop = async (shop: { id: string; name: string }) => {
    if (!confirm(`Токени мағозаи «${shop.name}»-ро хориҷ кунем?`)) return;
    try {
      await api.deleteWarehouseShop(shop.id);
      setShops(current => current.filter(item => item.id !== shop.id));
    } catch (err: any) {
      alert(err.message || 'Хатогӣ ҳангоми хориҷ кардани мағоза');
    }
  };

  const handleSaveFinanceToken = async (shop: { id: string; name: string }) => {
    const token = financeTokenDrafts[shop.id]?.trim();
    if (!token) return;
    try {
      await api.saveWarehouseShopFinanceToken(shop.id, token);
      setFinanceTokenDrafts(current => ({ ...current, [shop.id]: '' }));
      await loadData();
      setToastMessage(`Токени «Финансы»-и мағозаи «${shop.name}» пайваст шуд.`);
    } catch (err: any) {
      alert(err.message || 'Хатогӣ ҳангоми пайваст кардани токени «Финансы»');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenReceiptForProduct = (prod?: WarehouseProduct) => {
    if (prod) {
      setReceiptForm({
        product_name: prod.name,
        quantity: 150,
        purchase_price: prod.last_purchase_price || 180,
        production_date: new Date().toISOString().split('T')[0],
        unit: prod.unit || 'кг',
        article: prod.article || '',
        supplier: '',
        note: ''
      });
      // Pre-fill article rows from existing product articles
      const existingArticles = (prod as any).articles || [];
      setArticleRows(
        existingArticles.length > 0
          ? existingArticles.map((a: any) => ({ article: a.article, weight_kg: a.weight_kg, note: a.note || '' }))
          : [{ article: prod.article || '', weight_kg: prod.unit_weight || 1.0, note: '' }]
      );
    } else {
      setReceiptForm({
        product_name: '',
        quantity: 150,
        purchase_price: 180,
        production_date: new Date().toISOString().split('T')[0],
        unit: 'кг',
        article: '',
        supplier: '',
        note: ''
      });
      setArticleRows([{ article: '', weight_kg: 1.0, note: '' }]);
    }
    setIsReceiptModalOpen(true);
  };

  const handleSubmitReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptForm.product_name.trim()) {
      alert('Лутфан номи маҳсулотро ворид кунед');
      return;
    }
    if (receiptForm.quantity <= 0) {
      alert('Миқдор бояд аз 0 зиёд бошад');
      return;
    }

    // Filter valid article rows
    const validArticles = articleRows.filter(r => r.article.trim() && r.weight_kg > 0);

    setIsSubmittingReceipt(true);
    try {
      const res = await api.addWarehouseReceipt({
        product_name: receiptForm.product_name,
        quantity: Number(receiptForm.quantity),
        purchase_price: Number(receiptForm.purchase_price),
        production_date: receiptForm.production_date,
        unit: receiptForm.unit,
        article: receiptForm.article,
        supplier: receiptForm.supplier,
        note: receiptForm.note,
        articles: validArticles
      });

      setToastMessage(res.message || 'Бор қабул шуд!');
      setIsReceiptModalOpen(false);
      await loadData();

      setTimeout(() => {
        setToastMessage(null);
      }, 8000);
    } catch (err: any) {
      alert(err.message || 'Хатогӣ ҳангоми воридоти бор');
    } finally {
      setIsSubmittingReceipt(false);
    }
  };

  // Article row helpers (for modal multi-article input)
  const addArticleRow = () =>
    setArticleRows(rows => [...rows, { article: '', weight_kg: 1.0, note: '' }]);

  const removeArticleRow = (idx: number) =>
    setArticleRows(rows => rows.filter((_, i) => i !== idx));

  const updateArticleRow = (idx: number, field: keyof ArticleRow, value: string | number) =>
    setArticleRows(rows => rows.map((r, i) => i === idx ? { ...r, [field]: value } : r));

  // Inline article manager (in stock table)
  const handleSaveArticle = async (productId: number) => {
    if (!newArticleForm.article.trim()) return;
    setIsSavingArticle(true);
    try {
      await fetch(`/api/warehouse/product/${productId}/articles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newArticleForm)
      });
      setNewArticleForm({ article: '', weight_kg: 1.0, note: '' });
      await loadData();
      setToastMessage(`Артикул «${newArticleForm.article}» илова шуд!`);
      setTimeout(() => setToastMessage(null), 4000);
    } catch {
      alert('Хатогӣ ҳангоми сабти артикул');
    } finally {
      setIsSavingArticle(false);
    }
  };

  const handleDeleteArticle = async (articleId: number, articleCode: string) => {
    if (!confirm(`Артикул «${articleCode}»-ро нест кунед?`)) return;
    try {
      await fetch(`/api/warehouse/articles/${articleId}`, { method: 'DELETE' });
      await loadData();
    } catch {
      alert('Хатогӣ ҳангоми нест кардани артикул');
    }
  };

  const handleResetWarehouse = async () => {
    if (!confirm('Оё мехоҳед амборро ба маълумоти санҷишии аввала бозсозӣ кунед?')) {
      return;
    }
    try {
      await api.resetWarehouse();
      await loadData();
      setToastMessage('Амбор ба ҳолати аввала бомуваффақият бозсозӣ шуд!');
      setTimeout(() => setToastMessage(null), 5000);
    } catch (err: any) {
      alert(err.message || 'Хатогӣ ҳангоми бозсозӣ');
    }
  };

  const filteredProducts = products.filter((p) => {
    const s = search.toLowerCase();
    const hasMatchingArticle = (p as any).articles?.some((a: any) =>
      a.article.toLowerCase().includes(s)
    );
    return p.name.toLowerCase().includes(s) ||
      (p.article && p.article.toLowerCase().includes(s)) ||
      hasMatchingArticle;
  });


  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-md animate-in fade-in">
          <div className="flex items-center gap-3 text-emerald-950 font-semibold text-sm">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className="text-emerald-700 hover:text-emerald-950 font-bold px-2 py-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header & Main Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-700 border border-indigo-200">
              Модули 2: Амбор (Склад)
            </span>
            <span className="text-xs text-slate-500 font-medium">SQLite Database</span>
          </div>
          <h2 className="text-xl font-extrabold text-slate-900 mt-1">
            Идоракунии Амбор ва Остаткаи Маҳсулот
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Воридоти бори нав (Приход), ҷамъбасти остатка ва списании автоматии супоришҳои Wildberries
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={handleResetWarehouse}
            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Бозсозӣ ба маълумоти аввала барои тест"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Бозсозии намунавӣ
          </button>

          <button
            onClick={() => handleOpenReceiptForProduct()}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-indigo-600/20 flex items-center gap-2 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            + Воридоти бори нав (Приход)
          </button>
        </div>
      </div>

      {/* Extra WB shops are configured only from the Warehouse page. */}
      <section className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <Store className="w-5 h-5 text-indigo-600" />
          <div>
            <h3 className="font-bold text-slate-900">Мағозаҳои иловагии Wildberries</h3>
            <p className="text-xs text-slate-500">Заказҳои нав аз як остатка кам мешаванд. Барои фоидаи воқеӣ токени «Финансы»-и ҳар мағозаро низ ворид кунед.</p>
          </div>
        </div>
        <form onSubmit={handleAddShop} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_1.4fr_1.4fr_auto] gap-2">
          <input value={shopName} onChange={e => setShopName(e.target.value)} placeholder="Номи мағоза" maxLength={80}
            className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:border-indigo-400" />
          <input value={shopToken} onChange={e => setShopToken(e.target.value)} placeholder="Токени WB (Маркетплейс)" type="password" autoComplete="new-password"
            className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:border-indigo-400" />
          <input value={shopFinanceToken} onChange={e => setShopFinanceToken(e.target.value)} placeholder="Токени WB (Финансы, агар ҷудо бошад)" type="password" autoComplete="new-password"
            className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:border-indigo-400" />
          <button disabled={isSavingShop || !shopName.trim() || !shopToken.trim()} className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold disabled:opacity-50">
            {isSavingShop ? 'Пайваст шуда истодааст…' : 'Пайваст кардани мағоза'}
          </button>
        </form>
        {shops.length > 0 && <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl px-3">
          {shops.map(shop => <div key={shop.id} className="py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-sm">
            <span className="font-semibold text-slate-800">{shop.name} <span className="ml-2 text-xs font-normal text-slate-500">Маркетплейс {shop.token_hint}{shop.finance_token_hint ? ` · Финансы ${shop.finance_token_hint}` : ''}</span></span>
            <div className="flex items-center gap-2">
              <input value={financeTokenDrafts[shop.id] || ''} onChange={e => setFinanceTokenDrafts(current => ({ ...current, [shop.id]: e.target.value }))}
                placeholder={shop.finance_token_hint ? 'Иваз кардани токени Финансы' : 'Токени Финансы барои ин мағоза'} type="password" autoComplete="new-password"
                className="w-full lg:w-64 px-3 py-2 border border-slate-200 rounded-lg text-xs outline-none focus:border-indigo-400" />
              <button onClick={() => handleSaveFinanceToken(shop)} disabled={!financeTokenDrafts[shop.id]?.trim()} className="text-indigo-700 disabled:text-slate-400 text-xs font-semibold">Сабт</button>
              <button onClick={() => handleRemoveShop(shop)} className="text-rose-600 hover:text-rose-800 text-xs font-semibold">Хориҷ</button>
            </div>
          </div>)}
        </div>}
      </section>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Stock */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Ҳамагӣ Остатка дар Амбор</p>
            <h3 className="text-2xl font-black text-slate-900 mt-1">
              {summary ? summary.total_stock : 0}{' '}
              <span className="text-xs font-bold text-slate-500">кг / шт</span>
            </h3>
            <p className="text-[11px] text-emerald-600 font-semibold mt-1 flex items-center gap-1">
              <Package className="w-3 h-3" /> {products.length} номгӯи мол
            </p>
          </div>
          <div className="p-3 rounded-xl bg-purple-50 text-purple-600">
            <Boxes className="w-6 h-6" />
          </div>
        </div>

        {/* Card 2: Receipts (Приход) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Ҳамагӣ Воридот (Приход)</p>
            <h3 className="text-2xl font-black text-emerald-600 mt-1">
              +{summary ? summary.receipts_total_qty : 0}{' '}
              <span className="text-xs font-bold text-slate-500">кг</span>
            </h3>
            <p className="text-[11px] text-slate-500 font-medium mt-1 flex items-center gap-1">
              <ArrowUpRight className="w-3 h-3 text-emerald-500" /> {summary ? summary.receipts_count : 0} партиҳои воридшуда
            </p>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        {/* Card 3: Deductions (Списание) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Хуруҷи Бор (Списано WB)</p>
            <h3 className="text-2xl font-black text-rose-600 mt-1">
              -{summary ? summary.deductions_total_qty : 0}{' '}
              <span className="text-xs font-bold text-slate-500">кг</span>
            </h3>
            <p className="text-[11px] text-slate-500 font-medium mt-1 flex items-center gap-1">
              <ArrowDownRight className="w-3 h-3 text-rose-500" /> {summary ? summary.deductions_count : 0} заказҳои касршуда
            </p>
          </div>
          <div className="p-3 rounded-xl bg-rose-50 text-rose-600">
            <TrendingDown className="w-6 h-6" />
          </div>
        </div>

        {/* Card 4: Total Value */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Маблағи умумии харид</p>
            <h3 className="text-2xl font-black text-slate-900 mt-1">
              {summary ? summary.receipts_total_sum.toLocaleString() : 0}{' '}
              <span className="text-xs font-bold text-slate-500">₽ / с.</span>
            </h3>
            <p className="text-[11px] text-slate-500 font-medium mt-1 flex items-center gap-1">
              <DollarSign className="w-3 h-3 text-slate-400" /> Нархи воқеии харид
            </p>
          </div>
          <div className="p-3 rounded-xl bg-amber-50 text-amber-600">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Tab Navigation & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('stock')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'stock'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Boxes className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" /> Остаткаи молҳо ({products.length})
          </button>
          <button
            onClick={() => setActiveTab('receipts')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'receipts'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <ArrowDownRight className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" /> Таърихи Воридот (Приход) ({receipts.length})
          </button>
          <button
            onClick={() => setActiveTab('deductions')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'deductions'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <ArrowUpRight className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" /> Таърихи Хуруҷ (Списание WB) ({deductions.length})
          </button>
        </div>

        {activeTab === 'stock' && (
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Ҷустуҷӯи мол ё артикул..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        )}
      </div>

      {/* Tab 1: Current Stock Table */}
      {activeTab === 'stock' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Номи маҳсулот</th>
                  <th className="px-4 py-3.5">Артикули фурӯшанда</th>
                  <th className="px-4 py-3.5">Штрихкод / SKU</th>
                  <th className="px-4 py-3.5 text-right">Остатка дар амбор</th>
                  <th className="px-4 py-3.5 text-right">Нархи харид</th>
                  <th className="px-4 py-3.5">Таърихи истеҳсол</th>
                  <th className="px-4 py-3.5 text-center">Амал</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading && (
                  <tr>
                    <td colSpan={7} className="text-center py-8">
                      <Loader2 className="w-6 h-6 animate-spin text-indigo-600 mx-auto" />
                    </td>
                  </tr>
                )}
                {!isLoading && filteredProducts.map((p) => {
                  const isLow = p.stock <= 5;
                  const isZero = p.stock <= 0;
                  const prodArticles = (p as any).articles || [];
                  const isExpanded = expandedProductId === p.id;
                  const isManaging = articleManagerProductId === p.id;

                  return (
                    <React.Fragment key={p.id}>
                      <tr className={`hover:bg-slate-50/80 transition-colors ${isExpanded ? 'bg-indigo-50/30' : ''}`}>
                        <td className="px-5 py-3.5 font-bold text-slate-900">
                          <div className="flex items-center gap-2.5">
                            <button
                              onClick={() => setExpandedProductId(isExpanded ? null : p.id)}
                              className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center font-black text-xs shrink-0 hover:bg-indigo-100 cursor-pointer"
                            >
                              {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                            </button>
                            <div>
                              <span className="font-extrabold text-slate-900 block">{p.name}</span>
                              <span className="text-[10px] text-slate-400 font-normal">
                                ID #{p.id} · {prodArticles.length} артикул
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          {prodArticles.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {prodArticles.map((a: any) => (
                                <span key={a.id} className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-full text-[10px] font-mono font-bold">
                                  <Tag className="w-2.5 h-2.5" />
                                  {a.article}
                                  <span className="text-indigo-400 font-normal">·{a.weight_kg}кг</span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic text-xs">{p.article || '—'}</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-slate-500 text-xs">
                          {p.barcode || <span className="text-slate-400 italic">—</span>}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-black ${
                              isZero
                                ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                : isLow
                                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            }`}
                          >
                            {p.stock} {p.unit}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-slate-700 text-xs">
                          {p.last_purchase_price ? `${p.last_purchase_price} ₽` : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 font-medium text-xs">
                          {p.last_production_date || '—'}
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <div className="flex items-center gap-1.5 justify-center">
                            <button
                              onClick={() => {
                                setArticleManagerProductId(isManaging ? null : p.id);
                                setExpandedProductId(p.id);
                                setNewArticleForm({ article: '', weight_kg: 1.0, note: '' });
                              }}
                              className="px-2 py-1 bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                              title="Идоракунии артикулҳо"
                            >
                              <Tag className="w-3 h-3" />
                              Артикул
                            </button>
                            <button
                              onClick={() => handleOpenReceiptForProduct(p)}
                              className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                            >
                              + Приход
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Expanded: Article Manager */}
                      {isExpanded && (
                        <tr>
                          <td colSpan={7} className="px-5 pb-4 pt-0 bg-indigo-50/20 border-b border-indigo-100">
                            <div className="ml-10 space-y-3">
                              <div className="flex items-center gap-2 pt-2">
                                <Tag className="w-3.5 h-3.5 text-violet-600" />
                                <span className="text-xs font-bold text-slate-700">
                                  Артикулҳои фурӯшандаи «{p.name}»
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  — вақти заказ аз WB омад, барнома артикулро ёфта вазнашро аз амбор каср мекунад
                                </span>
                              </div>

                              {/* Existing articles */}
                              {prodArticles.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                  {prodArticles.map((a: any) => (
                                    <div key={a.id} className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-violet-200 rounded-xl text-xs shadow-xs">
                                      <Tag className="w-3 h-3 text-violet-500 shrink-0" />
                                      <span className="font-mono font-bold text-violet-800">{a.article}</span>
                                      <span className="text-slate-400 mx-1">→</span>
                                      <span className="font-bold text-emerald-700">{a.weight_kg} кг</span>
                                      {a.note && <span className="text-slate-400 italic ml-1">({a.note})</span>}
                                      <button
                                        onClick={() => handleDeleteArticle(a.id, a.article)}
                                        className="ml-1 text-rose-400 hover:text-rose-600 cursor-pointer"
                                        title="Нест кардан"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Add new article form */}
                              {isManaging && (
                                <div className="flex items-end gap-2 flex-wrap bg-white p-3 rounded-xl border border-violet-200">
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Артикул *</label>
                                    <input
                                      type="text"
                                      placeholder="ABC-Arakh1000"
                                      value={newArticleForm.article}
                                      onChange={e => setNewArticleForm({ ...newArticleForm, article: e.target.value })}
                                      className="w-40 px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-violet-400"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Вазн (кг) *</label>
                                    <input
                                      type="number"
                                      step="0.001"
                                      min="0.001"
                                      placeholder="1.0"
                                      value={newArticleForm.weight_kg}
                                      onChange={e => setNewArticleForm({ ...newArticleForm, weight_kg: parseFloat(e.target.value) || 0 })}
                                      className="w-24 px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-bold focus:outline-none focus:ring-2 focus:ring-violet-400"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Эзоҳ</label>
                                    <input
                                      type="text"
                                      placeholder="масалан: 1 кг арахис"
                                      value={newArticleForm.note}
                                      onChange={e => setNewArticleForm({ ...newArticleForm, note: e.target.value })}
                                      className="w-40 px-2 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-violet-400"
                                    />
                                  </div>
                                  <button
                                    onClick={() => handleSaveArticle(p.id)}
                                    disabled={isSavingArticle || !newArticleForm.article.trim()}
                                    className="px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1 disabled:opacity-50"
                                  >
                                    <PlusCircle className="w-3.5 h-3.5" />
                                    {isSavingArticle ? 'Сабт...' : 'Илова'}
                                  </button>
                                </div>
                              )}

                              {prodArticles.length === 0 && !isManaging && (
                                <p className="text-xs text-slate-400 italic">
                                  Ҳанӯз артикул илова нашудааст. Тугмаи «Артикул»-ро пахш кунед.
                                </p>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}

                {filteredProducts.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center py-8 text-slate-400 font-medium">
                      Ҳеҷ маҳсулот ёфт нашуд
                    </td>
                  </tr>
                )}
              </tbody>

            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Receipts (Приход) History */}
      {activeTab === 'receipts' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Санаи воридот</th>
                  <th className="px-4 py-3.5">Номи маҳсулот</th>
                  <th className="px-4 py-3.5 text-right">Миқдори воридшуда</th>
                  <th className="px-4 py-3.5 text-right">Нархи харид</th>
                  <th className="px-4 py-3.5">Таърихи истеҳсол</th>
                  <th className="px-4 py-3.5">Эзоҳ / Таъминкунанда</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {receipts.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-5 py-3 text-slate-500 font-mono">
                      {new Date(r.created_at).toLocaleString('ru-RU')}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{r.product_name}</td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-extrabold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                        +{r.quantity} {r.unit}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-700">
                      {r.purchase_price} ₽
                    </td>
                    <td className="px-4 py-3 text-slate-600 font-medium">
                      {r.production_date}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {r.supplier || r.note || '—'}
                    </td>
                  </tr>
                ))}

                {receipts.length === 0 && (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-slate-400 font-medium">
                      Ҳоло ягон санади воридот нест
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Deductions (Списание WB) History */}
      {activeTab === 'deductions' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Санаи хуруҷ</th>
                  <th className="px-4 py-3.5">Рақами Заказ WB</th>
                  <th className="px-4 py-3.5">Номи маҳсулот</th>
                  <th className="px-4 py-3.5 text-right">Миқдори касршуда (Списано)</th>
                  <th className="px-4 py-3.5">Сабаб</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deductions.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-5 py-3 text-slate-500 font-mono">
                      {new Date(d.created_at).toLocaleString('ru-RU')}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-indigo-700">
                      #{d.order_id}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{d.product_name}</td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex items-center gap-1 text-rose-700 font-extrabold bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                        -{d.quantity} {d.unit}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500 font-medium">
                      {d.reason}
                    </td>
                  </tr>
                ))}

                {deductions.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center py-8 text-slate-400 font-medium">
                      Ҳоло ҳеҷ заказ аз амбор каср нашудааст
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Воридоти бори нав (Приход на склад) */}
      {isReceiptModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                  <PlusCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Воридоти бори нав (Приход)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Параметрҳо мутобиқи талаботи ТЗ: Сана, Вазн, Нарх
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsReceiptModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 font-bold p-1"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitReceipt} className="mt-4 space-y-4">
              {/* Product Selection */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Номи маҳсулот <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  list="productsList"
                  required
                  placeholder="Масалан: Арахис 1 кг"
                  value={receiptForm.product_name}
                  onChange={(e) => setReceiptForm({ ...receiptForm, product_name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <datalist id="productsList">
                  {products.map((p) => (
                    <option key={p.id} value={p.name} />
                  ))}
                </datalist>
              </div>

              {/* Weight/Quantity & Unit */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Вазн / Миқдор (Мисол: 150) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    required
                    value={receiptForm.quantity}
                    onChange={(e) =>
                      setReceiptForm({ ...receiptForm, quantity: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Воҳиди ченак</label>
                  <select
                    value={receiptForm.unit}
                    onChange={(e) => setReceiptForm({ ...receiptForm, unit: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="кг">кг (Килограмм)</option>
                    <option value="шт">шт (Дона)</option>
                  </select>
                </div>
              </div>

              {/* Purchase Price & Date of manufacture */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Нархи харид (Purchase price) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={receiptForm.purchase_price}
                    onChange={(e) =>
                      setReceiptForm({
                        ...receiptForm,
                        purchase_price: parseFloat(e.target.value) || 0
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Таърихи истеҳсол (Date of mfg) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={receiptForm.production_date}
                    onChange={(e) =>
                      setReceiptForm({ ...receiptForm, production_date: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Formula & Live Calculation Helper */}
              <div className="p-3 bg-indigo-50/70 border border-indigo-100 rounded-xl text-xs text-indigo-900 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-indigo-600" />
                  Ҷамъбасти худкори остатка (Сложение остатков):
                </div>
                <p className="text-[11px] text-indigo-800">
                  Агар маҳсулоти мазкур дар амбор аллакай мавҷуд бошад, ин миқдори воридшуда ба остаткаи ҷорӣ худкор ҷамъ карда мешавад.
                </p>
              </div>

              {/* Article → Weight mapping section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-violet-600" />
                    <span className="text-xs font-bold text-slate-700">Артикулҳои фурӯшанда ва вазни онҳо</span>
                  </div>
                  <button
                    type="button"
                    onClick={addArticleRow}
                    className="text-[10px] text-violet-600 hover:text-violet-800 font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <PlusCircle className="w-3 h-3" /> Иловаи артикул
                  </button>
                </div>
                <div className="text-[10px] text-slate-400 mb-1">
                  Ин артикулҳо ба система сабт мешаванд. Вақти заказ аз WB омад, барнома аз рӯи артикул вазни дурустро аз амбор каср мекунад.
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {articleRows.map((row, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        placeholder="Артикул (ABC-Arakh1000)"
                        value={row.article}
                        onChange={e => updateArticleRow(idx, 'article', e.target.value)}
                        className="flex-1 min-w-0 px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-mono focus:outline-none focus:ring-1 focus:ring-violet-400"
                      />
                      <input
                        type="number"
                        step="0.001"
                        min="0.001"
                        placeholder="кг"
                        value={row.weight_kg}
                        onChange={e => updateArticleRow(idx, 'weight_kg', parseFloat(e.target.value) || 0)}
                        className="w-20 px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-bold text-center focus:outline-none focus:ring-1 focus:ring-violet-400"
                      />
                      <span className="text-[10px] text-slate-400 shrink-0">кг</span>
                      {articleRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeArticleRow(idx)}
                          className="text-rose-400 hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {articleRows.some(r => r.article.trim() && r.weight_kg > 0) && (
                  <div className="text-[10px] text-violet-600 font-medium pt-1 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    {articleRows.filter(r => r.article.trim() && r.weight_kg > 0).length} артикул сабт мешавад
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsReceiptModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Бекор кардан
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReceipt}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-colors shadow-md shadow-indigo-600/30 flex items-center gap-2 cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" />
                  {isSubmittingReceipt ? 'Сабт шуда истодааст...' : 'Қабул ва Ҷамъи Остатка'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
