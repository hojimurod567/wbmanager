import React, { useState, useEffect } from 'react';
import {
  Landmark,
  Wallet,
  TrendingUp,
  Truck,
  AlertTriangle,
  Receipt,
  FileSpreadsheet,
  Key,
  Search,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  XCircle,
  HelpCircle,
  SlidersHorizontal,
  Loader2,
  ExternalLink,
  Lightbulb,
} from 'lucide-react';
import { api } from '../services/api';
import type { SalesReportSummary, SalesReportDetailRow, UnitEconomicsItem, ProductProfitRow, ProductProfitSummary, FinanceExpenseTotals } from '../types';

export const FinanceView: React.FC<{ initialTab?: 'reports' | 'products' }> = ({ initialTab = 'reports' }) => {
  // Top level state
  const [balance, setBalance] = useState<{ currency: string; current: number; for_withdraw: number } | null>(null);
  const [reports, setReports] = useState<SalesReportSummary[]>([]);
  const [unitEconomics, setUnitEconomics] = useState<UnitEconomicsItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [economicsSummary, setEconomicsSummary] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [financeError, setFinanceError] = useState<string | null>(null);
  const [financeNotice, setFinanceNotice] = useState<string | null>(null);
  const [isTokenBannerOpen, setIsTokenBannerOpen] = useState(false);

  // Active Tab
  const [activeTab, setActiveTab] = useState<'reports' | 'penalties' | 'products' | 'economics' | 'calculator'>(initialTab);
  const [productProfitRows, setProductProfitRows] = useState<ProductProfitRow[]>([]);
  const [productProfitSummary, setProductProfitSummary] = useState<ProductProfitSummary | null>(null);
  const [productProfitNotice, setProductProfitNotice] = useState<string | null>(null);
  const [productProfitError, setProductProfitError] = useState<string | null>(null);
  const [isLoadingProductProfit, setIsLoadingProductProfit] = useState(false);
  const [productProfitMock, setProductProfitMock] = useState(false);
  const [productProfitSearch, setProductProfitSearch] = useState('');
  const [productProfitRefreshKey, setProductProfitRefreshKey] = useState(0);

  // Token management
  const [financeTokenInput, setFinanceTokenInput] = useState('');
  const [isSavingToken, setIsSavingToken] = useState(false);
  const [tokenNotice, setTokenNotice] = useState<{ success: boolean; message: string } | null>(null);
  const [tokenRequired, setTokenRequired] = useState(false);

  // Filters
  const [periodType, setPeriodType] = useState<'weekly' | 'daily'>('weekly');
  const [daysFilter, setDaysFilter] = useState<number>(60);
  const [economicsSearch, setEconomicsSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Ҳама');

  // Detailed report rows state
  const [expandedReportId, setExpandedReportId] = useState<number | null>(null);
  const [reportDetails, setReportDetails] = useState<{ [reportId: number]: SalesReportDetailRow[] }>({});
  const [isLoadingDetails, setIsLoadingDetails] = useState<number | null>(null);
  const [expenseTotals, setExpenseTotals] = useState<FinanceExpenseTotals | null>(null);
  const [isLoadingExpenseTotals, setIsLoadingExpenseTotals] = useState(false);
  const [expenseDataNotice, setExpenseDataNotice] = useState<string | null>(null);

  // Custom Calculator State
  const [calcArticle, setCalcArticle] = useState<string>('ABC-KuragaKor500');
  const [calcSalePrice, setCalcSalePrice] = useState<number>(2390);
  const [calcPurchasePrice, setCalcPurchasePrice] = useState<number>(425);
  const [calcLogistics, setCalcLogistics] = useState<number>(126);
  const [calcCommissionPct, setCalcCommissionPct] = useState<number>(20);
  const [calcTaxes, setCalcTaxes] = useState<number>(85.89);

  // Fetch initial finance data
  const loadFinanceData = async () => {
    setIsLoading(true);
    setFinanceError(null);
    setFinanceNotice(null);
    try {
      // 1. Balance
      const balRes = await api.getAccountBalance();
      setBalance(balRes.balance || null);
      if (balRes.error && !balRes.token_required) setFinanceNotice(balRes.error);
      if (balRes.token_required) {
        setTokenRequired(true);
        setIsTokenBannerOpen(true);
      }

      // 2. Sales Reports
      const now = new Date();
      const fromDate = new Date();
      fromDate.setDate(now.getDate() - daysFilter);
      const asLocalDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      setIsLoadingExpenseTotals(true);
      setExpenseDataNotice(null);

      const repRes = await api.getSalesReports({
        date_from: asLocalDate(fromDate),
        date_to: asLocalDate(now),
        period: periodType,
        limit: 50
      });
      setReports(repRes.reports || []);
      const reportList: SalesReportSummary[] = repRes.reports || [];
      setFinanceError(repRes.error || null);
      setFinanceNotice(repRes.error || repRes.notice || null);
      if (!repRes.has_token) {
        setTokenRequired(true);
        setIsTokenBannerOpen(true);
      }
      if (repRes.error && (repRes.status_code === 401 || repRes.status_code === 403)) {
        setTokenRequired(true);
      }

      // List summaries omit some expense fields. Fetch every paginated detail row and
      // aggregate real charge columns; keep opaque deductionSum separate to avoid double counting.
      if (reportList.length) {
        try {
          const detailResults = await Promise.all(reportList.map((report) => api.getAllReportDetails(report.reportId)));
          const rows = detailResults.flatMap((result) => result.rows || []);
          const sum = (field: keyof SalesReportDetailRow) => rows.reduce((total, row) => total + (Number.parseFloat(String(row[field] ?? 0)) || 0), 0);
          const delivery = sum('deliveryService');
          const penalties = sum('penalty');
          const storage = sum('paidStorage');
          const acceptance = sum('paidAcceptance');
          const deductions = sum('deduction');
          const paymentFees = sum('acquiringFee');
          const additionalPayments = sum('additionalPayment');
          const rowPayout = sum('forPay');
          const rowSales = sum('retailAmount');
          const wbCommission = sum('ppvzSalesCommission');
          const total = delivery + penalties + storage + acceptance + deductions + paymentFees;
          setExpenseTotals({ delivery, penalties, storage, acceptance, deductions, paymentFees, additionalPayments, wbCommission, total, uncategorized: Math.max(0, rowSales - rowPayout - wbCommission - delivery - penalties - storage - acceptance - deductions - paymentFees - additionalPayments) });
          if (detailResults.some((result) => result.truncated)) setExpenseDataNotice('Тафсилот аз лимити 10 000 сатр гузашт; рақамҳо барои чунин ҳисоботҳо пурра нестанд.');
          else if (rows.length === 0 && reportList.length) setExpenseDataNotice('Тафсилоти сатрӣ аз WB дастрас нашуд; нишондиҳандаҳо аз ҷамъбасти ҳисоботҳо истифода мебаранд.');
        } catch {
          setExpenseDataNotice('Тафсилоти хароҷот бор нашуд; ҳоло ҷамъбасти ҳисоботҳо нишон дода мешавад.');
        } finally {
          setIsLoadingExpenseTotals(false);
        }
      } else {
        setExpenseTotals(null);
        setIsLoadingExpenseTotals(false);
      }

      // 3. Unit Economics from Excel
      const ecoRes = await api.getUnitEconomics({
        search: economicsSearch,
        category: selectedCategory !== 'Ҳама' ? selectedCategory : undefined,
        limit: 150
      });
      setUnitEconomics(ecoRes.items || []);
      setCategories(ecoRes.categories || []);
      setEconomicsSummary(ecoRes.summary || null);

    } catch (err: any) {
      console.error('Error loading finance data:', err);
      setFinanceError(err.message || 'Ҳисоботҳои молиявӣ бор нашуданд.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadFinanceData();
  }, [daysFilter, periodType]);

  useEffect(() => {
    if (activeTab !== 'products') return;
    let cancelled = false;
    const loadProductProfit = async () => {
      setIsLoadingProductProfit(true);
      setProductProfitError(null);
      const to = new Date();
      const from = new Date();
      from.setDate(from.getDate() - daysFilter);
      const asDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      try {
        const result = await api.getProductProfit({
          date_from: asDate(from),
          date_to: asDate(to),
          period: periodType,
          refresh: productProfitRefreshKey > 0,
        });
        if (!cancelled) {
          setProductProfitRows(result.rows || []);
          setProductProfitSummary(result.summary || null);
          setProductProfitMock(result.is_mock);
          setProductProfitNotice(result.notice || null);
        }
      } catch (err: any) {
        if (!cancelled) setProductProfitError(err.message || 'Не удалось загрузить фактические данные WB');
      } finally {
        if (!cancelled) setIsLoadingProductProfit(false);
      }
    };
    loadProductProfit();
    return () => { cancelled = true; };
  }, [activeTab, daysFilter, periodType, productProfitRefreshKey]);

  // Load details of an individual report
  const handleToggleReportDetails = async (reportId: number) => {
    if (expandedReportId === reportId) {
      setExpandedReportId(null);
      return;
    }

    setExpandedReportId(reportId);
    if (!reportDetails[reportId]) {
      setIsLoadingDetails(reportId);
      try {
        const res = await api.getAllReportDetails(reportId);
        setReportDetails(prev => ({ ...prev, [reportId]: res.rows || [] }));
      } catch (err) {
        console.error('Failed to load report details:', err);
      } finally {
        setIsLoadingDetails(null);
      }
    }
  };

  const cleanNoticeMessage = (msg: string) => {
    if (!msg) return '';
    if (msg.includes('429') || msg.toLowerCase().includes('too many requests')) {
      return 'Сервери Wildberries маҳдудияти лимит (Rate Limit 429) муқаррар кардааст. Токен фаъол аст ва маълумотҳо аз рӯи кэш нишон дода мешаванд.';
    }
    if (msg.includes('403') || msg.toLowerCase().includes('forbidden')) {
      return 'Токен қабул шуд, аммо дар кабинети фурӯшанда бояд ҳуқуқи «Финансы» ё токени «Сервисный» фаъол бошад.';
    }
    return msg;
  };

  // Save new finance token
  const handleSaveToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!financeTokenInput.trim()) return;

    setIsSavingToken(true);
    setTokenNotice(null);
    try {
      const res = await api.saveFinanceToken(financeTokenInput.trim());
      if (res.success) {
        setTokenNotice({ success: true, message: cleanNoticeMessage(res.message) });
        setTokenRequired(false);
        setFinanceTokenInput('');
        await loadFinanceData();
      } else {
        setTokenNotice({ success: false, message: cleanNoticeMessage(res.message) });
      }
    } catch (err: any) {
      setTokenNotice({ success: false, message: cleanNoticeMessage(err.message || 'Хатогӣ ҳангоми сабти токен') });
    } finally {
      setIsSavingToken(false);
    }
  };

  // Calculations for summary metrics across loaded reports
  const totalRetail = reports.reduce((acc, r) => acc + (parseFloat(r.retailAmountSum) || 0), 0);
  const totalForPay = reports.reduce((acc, r) => acc + (parseFloat(r.forPaySum) || 0), 0);
  const totalDelivery = reports.reduce((acc, r) => acc + (parseFloat(r.deliveryServiceSum) || 0), 0);
  const totalPenalties = reports.reduce((acc, r) => acc + (parseFloat(r.penaltySum) || 0), 0);
  const totalStorage = reports.reduce((acc, r) => acc + (parseFloat(r.paidStorageSum) || 0), 0);
  const totalAcceptance = reports.reduce((acc, r) => acc + (parseFloat(r.paidAcceptanceSum) || 0), 0);
  const totalDeductions = reports.reduce((acc, r) => acc + (parseFloat(r.deductionSum) || 0), 0);
  const totalPaymentFees = expenseTotals?.paymentFees ?? 0;
  const totalExpenses = expenseTotals?.total ?? (totalDelivery + totalPenalties + totalStorage + totalAcceptance + totalDeductions);
  const totalWbCommission = expenseTotals?.wbCommission ?? Math.max(0, totalRetail - totalForPay - totalDelivery - totalPenalties - totalStorage - totalAcceptance - totalDeductions);
  const hasReportData = reports.length > 0;

  // Filter unit economics
  const filteredEconomics = unitEconomics.filter(item => {
    const s = economicsSearch.toLowerCase();
    const matchSearch = item.title.toLowerCase().includes(s) || item.article.toLowerCase().includes(s);
    const matchCat = selectedCategory === 'Ҳама' || item.category === selectedCategory;
    return matchSearch && matchCat;
  });

  const filteredProductProfitRows = productProfitRows.filter((item) => {
    const query = productProfitSearch.trim().toLowerCase();
    return !query || item.title.toLowerCase().includes(query) || item.article.toLowerCase().includes(query) || String(item.nm_id || '').includes(query);
  });
  const formatMoney = (amount: number | null | undefined) =>
    amount === null || amount === undefined ? '—' : `${amount.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽`;

  // Live Calculator result
  const calcWbCommRub = Math.round((calcSalePrice * (calcCommissionPct / 100)) * 100) / 100;
  const calcNetProfit = Math.round((calcSalePrice - calcPurchasePrice - calcLogistics - calcWbCommRub - calcTaxes) * 100) / 100;
  const calcMarginPct = calcSalePrice > 0 ? Math.round((calcNetProfit / calcSalePrice) * 10000) / 100 : 0;

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
              <Landmark className="w-3 h-3" />
              Wildberries Finance & Accounting API
            </span>
            <span className="text-xs text-slate-400 font-medium">finance-api.wildberries.ru</span>
          </div>
          <h2 className="text-xl font-extrabold text-slate-900 mt-1">
            Бухгалтерия ва Ҳисоботи Молиявии Wildberries
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Баланс, отчётҳои реализатсия, хароҷоти логистика, штрафҳо (пеналити), ва юнит-экономика аз рӯи Excel
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsTokenBannerOpen(!isTokenBannerOpen)}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl border transition-all flex items-center gap-1.5 cursor-pointer ${
              tokenRequired
                ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600 animate-pulse'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
            }`}
          >
            <Key className="w-3.5 h-3.5" />
            {tokenRequired ? 'Ворид кардани Токени Финансы' : 'Танзими Токен'}
          </button>

          <button
            onClick={loadFinanceData}
            disabled={isLoading}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-indigo-600/20 flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Навсозӣ
          </button>
        </div>
      </div>

      {(financeError || financeNotice) && (
        <div className={`rounded-xl border px-4 py-3 text-sm ${financeError ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-amber-200 bg-amber-50 text-amber-900'}`} role="status">
          <div className="font-bold">{financeError ? 'Ҳисобот аз Wildberries гирифта нашуд' : 'Маълумоти молиявӣ'}</div>
          <div className="mt-1">{financeError || financeNotice}</div>
          {financeError && (financeError.includes('403') || financeError.includes('401')) && (
            <div className="mt-1 text-xs">Токени категорияи «Финансы»-и ҳамин мағозаро дар «Склад → Мағозаҳои Wildberries» ворид карда, баъд аз як дақиқа нав кунед.</div>
          )}
        </div>
      )}

      {/* Finance Token Configuration Banner */}
      {isTokenBannerOpen && (
        <div className="bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-300 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500 text-white shrink-0">
                <Key className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Пайваст кардани Токени Категорияи «Финансы»
                </h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  Барои дидани баланси воқеӣ, ҳисоботҳои фурӯш ва штрафҳо, токени махсуси «Финансы» лозим аст.
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsTokenBannerOpen(false)}
              className="text-slate-400 hover:text-slate-600 font-bold p-1 cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div className="bg-white/80 p-3 rounded-xl border border-amber-200 text-xs text-slate-700 space-y-1">
            <p className="font-bold flex items-center gap-1.5 text-amber-900">
              <HelpCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              Дастурамали гирифтани токен аз кабинети Wildberries:
            </p>
            <ol className="list-decimal list-inside space-y-0.5 text-slate-600 text-[11px] pl-1">
              <li>Ба кабинети фурӯшанда ворид шавед: <a href="https://seller.wildberries.ru" target="_blank" rel="noreferrer" className="text-indigo-600 font-bold underline inline-flex items-center gap-0.5">seller.wildberries.ru <ExternalLink className="w-2.5 h-2.5" /></a></li>
              <li>Ба бахши <strong>Настройки ➔ Доступ к API</strong> гузаред</li>
              <li>Тугмаи <strong>«Создать новый токен»</strong>-ро пахш намоед</li>
              <li>Дар рӯйхати ҳуқуқҳо (scopes) ҳатман бахши <strong>«Финансы»</strong>-ро интихоб кунед</li>
              <li>Токени сохташударо нусха бардошта, дар сатри поён часпонед ва тугмаи «Сабт ва Санҷиш»-ро пахш кунед</li>
            </ol>
          </div>

          <form onSubmit={handleSaveToken} className="flex flex-col sm:flex-row gap-2">
            <input
              type="password"
              autoComplete="new-password"
              required
              placeholder="Токени Финансы-ро ворид кунед (eyJhbGci...)"
              value={financeTokenInput}
              onChange={(e) => setFinanceTokenInput(e.target.value)}
              className="flex-1 px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <button
              type="submit"
              disabled={isSavingToken}
              className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSavingToken ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              {isSavingToken ? 'Санҷида истодааст...' : 'Сабт ва Санҷиши Пайваст'}
            </button>
          </form>

          {tokenNotice && (
            <div className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
              tokenNotice.success
                ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                : 'bg-rose-100 text-rose-900 border border-rose-300'
            }`}>
              {tokenNotice.success ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <XCircle className="w-4 h-4 text-rose-600 shrink-0" />}
              <span>{tokenNotice.message}</span>
            </div>
          )}
        </div>
      )}

      {/* Finance summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Balance */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Баланси Ҷории Фурӯшанда</p>
            <h3 className="text-2xl font-black text-slate-900 mt-1">
              {balance ? balance.current.toLocaleString('ru-RU') : '—'}{' '}
              <span className="text-xs font-bold text-slate-500">{balance?.currency || 'RUB'}</span>
            </h3>
            <p className="text-[11px] text-emerald-600 font-semibold mt-1 flex items-center gap-1">
              <Wallet className="w-3 h-3" />
              Барои гирифтан: {balance ? balance.for_withdraw.toLocaleString('ru-RU') : '—'} ₽
            </p>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600">
            <Wallet className="w-6 h-6" />
          </div>
        </div>

        {/* Card 2: Total Revenue */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Маблағи Умумии Фурӯш</p>
            <h3 className="text-2xl font-black text-indigo-600 mt-1">
              {hasReportData ? totalRetail.toLocaleString('ru-RU') : '—'}{' '}
              <span className="text-xs font-bold text-slate-500">₽</span>
            </h3>
            <p className="text-[11px] text-slate-500 font-medium mt-1 flex items-center gap-1">
              <TrendingUp className="w-3 h-3 text-indigo-500" />
              Ба пардохт: {hasReportData ? totalForPay.toLocaleString('ru-RU') : '—'} ₽
            </p>
          </div>
          <div className="p-3 rounded-xl bg-indigo-50 text-indigo-600">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        {/* Card 3: Logistics Costs */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Хароҷоти Логистикаи WB</p>
            <h3 className="text-2xl font-black text-rose-600 mt-1">
              {hasReportData ? `-${totalDelivery.toLocaleString('ru-RU')}` : '—'}{' '}
              <span className="text-xs font-bold text-slate-500">₽</span>
            </h3>
            <p className="text-[11px] text-slate-500 font-medium mt-1 flex items-center gap-1">
              <Truck className="w-3 h-3 text-rose-500" />
              Нигаҳдорӣ: {hasReportData ? `-${totalStorage.toLocaleString('ru-RU')}` : '—'} ₽
            </p>
          </div>
          <div className="p-3 rounded-xl bg-rose-50 text-rose-600">
            <Truck className="w-6 h-6" />
          </div>
        </div>

        {/* Card 4: Penalties & Deductions */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Штрафҳо ва Санксияҳо</p>
            <h3 className="text-2xl font-black text-amber-600 mt-1">
              {hasReportData ? `-${totalPenalties.toLocaleString('ru-RU')}` : '—'}{' '}
              <span className="text-xs font-bold text-slate-500">₽</span>
            </h3>
            <p className="text-[11px] text-slate-500 font-medium mt-1 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3 text-amber-500" />
              Удержания: {hasReportData ? `-${totalDeductions.toLocaleString('ru-RU')}` : '—'} ₽
            </p>
          </div>
          <div className="p-3 rounded-xl bg-amber-50 text-amber-600">
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>
      </div>

      {activeTab === 'reports' && (
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-slate-900">Ҳамаи хароҷоти WB дар давраи интихобшуда</h3>
              <p className="text-xs text-slate-500 mt-1">Тафсилоти ҳар амалиёт ҷамъ карда мешавад; ҷарима ва нигоҳдошт аз сатрҳои воқеӣ гирифта мешаванд.</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Хароҷоти гурӯҳбандишуда</p>
              <p className="text-2xl font-black text-rose-600">{isLoadingExpenseTotals ? 'Ҳисоб шуда истодааст…' : hasReportData ? `-${totalExpenses.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽` : '—'}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
            {[
              ['Комиссияи WB', totalWbCommission], ['Логистика', expenseTotals?.delivery ?? totalDelivery],
              ['Қабули пардохтҳо / СБП', totalPaymentFees], ['Нигаҳдорӣ', expenseTotals?.storage ?? totalStorage],
              ['Қабули мол', expenseTotals?.acceptance ?? totalAcceptance], ['Ҷаримаҳо', expenseTotals?.penalties ?? totalPenalties],
              ['Дигар нигоҳдоштҳо', expenseTotals?.deductions ?? totalDeductions], ['Иловаҳо', expenseTotals?.additionalPayments ?? 0],
            ].map(([label, amount]) => (
              <div key={String(label)} className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                <p className="text-[11px] text-slate-500">{label}</p>
                <p className="mt-1 text-sm font-bold text-slate-800">{Number(amount) ? `${Number(amount).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽` : '0 ₽'}</p>
              </div>
            ))}
          </div>
          {(expenseDataNotice || (expenseTotals && totalPaymentFees === 0)) && (
            <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg p-2">
              {expenseDataNotice || 'Комиссияи пардохт дар тафсилоти ин давра алоҳида наомад. Ба пардохт дар ҳисоботи WB метавонад аллакай ин нигоҳдоштро дар бар гирад.'}
              {expenseTotals && totalPaymentFees > 0 ? ' Ҳисоботи WB барои корти бонкӣ, СБП, ҳамён ва қисмпардохт як маблағи умумӣ медиҳад.' : ''}
            </p>
          )}
        </section>
      )}

      {/* Main Tab Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setActiveTab('reports')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'reports'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            Отчётҳои Реализатсия ({reports.length})
          </button>

          <button
            onClick={() => setActiveTab('penalties')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'penalties'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Штрафҳо ва Хароҷотҳо
          </button>

          <button
            onClick={() => setActiveTab('products')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'products'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Фоида / зарар аз рӯи мол
          </button>

          <button
            onClick={() => setActiveTab('economics')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'economics'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Юнит-Экономика (Excel {unitEconomics.length} мол)
          </button>

          <button
            onClick={() => setActiveTab('calculator')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'calculator'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Калкулятори Фоида
          </button>
        </div>

        {/* Filters according to active tab */}
        {(activeTab === 'reports' || activeTab === 'products') && (
          <div className="flex items-center gap-2">
            <select
              value={periodType}
              onChange={(e) => setPeriodType(e.target.value as any)}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
            >
              <option value="weekly">Ҳафтаина (Weekly)</option>
              <option value="daily">Рӯзона (Daily)</option>
            </select>
            <select
              value={daysFilter}
              onChange={(e) => setDaysFilter(Number(e.target.value))}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
            >
              <option value={30}>30 рӯзи охир</option>
              <option value={60}>60 рӯзи охир</option>
              <option value={90}>90 рӯзи охир</option>
            </select>
          </div>
        )}

        {activeTab === 'economics' && (
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
            >
              <option value="Ҳама">Ҳамаи категорияҳо</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <div className="relative w-full sm:w-60">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Ҷустуҷӯи мол ё артикул..."
                value={economicsSearch}
                onChange={(e) => setEconomicsSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        )}
      </div>

      {/* ── TAB 1: Sales Reports Table ────────────────────────── */}
      {activeTab === 'reports' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">ID Ҳисобот</th>
                  <th className="px-4 py-3.5">Давра (Период)</th>
                  <th className="px-4 py-3.5 text-right">Фурӯш (Выручка)</th>
                  <th className="px-4 py-3.5 text-right text-emerald-700">Ба пардохт (К перечислению)</th>
                  <th className="px-4 py-3.5 text-right text-rose-600">Логистика WB</th>
                  <th className="px-4 py-3.5 text-right text-amber-600">Штрафҳо</th>
                  <th className="px-4 py-3.5 text-right">Хранение + Приёмка</th>
                  <th className="px-4 py-3.5 text-center">Тафсилот</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading && (
                  <tr>
                    <td colSpan={8} className="text-center py-8">
                      <Loader2 className="w-6 h-6 animate-spin text-indigo-600 mx-auto" />
                    </td>
                  </tr>
                )}

                {!isLoading && reports.map((r) => {
                  const isExpanded = expandedReportId === r.reportId;
                  const storagePlusAccept = (parseFloat(r.paidStorageSum) || 0) + (parseFloat(r.paidAcceptanceSum) || 0);

                  return (
                    <React.Fragment key={r.reportId}>
                      <tr className={`hover:bg-slate-50/80 transition-colors ${isExpanded ? 'bg-indigo-50/40' : ''}`}>
                        <td className="px-5 py-3.5 font-bold font-mono text-indigo-700">
                          #{r.reportId}
                        </td>
                        <td className="px-4 py-3.5 text-slate-700 font-medium">
                          {r.dateFrom} ➔ {r.dateTo}
                          <span className="block text-[10px] text-slate-400">Тавлид: {r.createDate}</span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-black text-slate-900">
                          {(parseFloat(r.retailAmountSum) || 0).toLocaleString('ru-RU')} ₽
                        </td>
                        <td className="px-4 py-3.5 text-right font-black text-emerald-600">
                          {(parseFloat(r.forPaySum) || 0).toLocaleString('ru-RU')} ₽
                        </td>
                        <td className="px-4 py-3.5 text-right font-bold text-rose-600">
                          -{(parseFloat(r.deliveryServiceSum) || 0).toLocaleString('ru-RU')} ₽
                        </td>
                        <td className="px-4 py-3.5 text-right font-bold text-amber-600">
                          {(parseFloat(r.penaltySum) || 0) > 0 ? `-${parseFloat(r.penaltySum).toLocaleString('ru-RU')} ₽` : '0 ₽'}
                        </td>
                        <td className="px-4 py-3.5 text-right font-medium text-slate-600">
                          -{storagePlusAccept.toLocaleString('ru-RU')} ₽
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <button
                            onClick={() => handleToggleReportDetails(r.reportId)}
                            className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 mx-auto"
                          >
                            {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                            {isExpanded ? 'Пӯшидан' : 'Тафсилот'}
                          </button>
                        </td>
                      </tr>

                      {/* Expanded Details Row */}
                      {isExpanded && (
                        <tr>
                          <td colSpan={8} className="p-4 bg-indigo-50/20 border-b border-indigo-100">
                            <div className="bg-white rounded-xl border border-indigo-200 p-4 shadow-xs space-y-3">
                              <div className="flex items-center justify-between">
                                <h5 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                                  <Receipt className="w-4 h-4 text-indigo-600" />
                                  Тафсилоти сатрии ҳисоботи #{r.reportId} (аз рӯи молҳо)
                                </h5>
                                <span className="text-[11px] text-slate-400">
                                  POST /api/finance/v1/sales-reports/detailed/{r.reportId}
                                </span>
                              </div>

                              {isLoadingDetails === r.reportId ? (
                                <div className="text-center py-6">
                                  <Loader2 className="w-5 h-5 animate-spin text-indigo-600 mx-auto" />
                                </div>
                              ) : (
                                <div className="overflow-x-auto">
                                  <table className="w-full text-left text-[11px]">
                                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                                      <tr>
                                        <th className="px-3 py-2">Мол / Артикул</th>
                                        <th className="px-3 py-2">Навъи амалиёт</th>
                                        <th className="px-3 py-2 text-right">Нархи фурӯш</th>
                                        <th className="px-3 py-2 text-right">Комиссия WB</th>
                                        <th className="px-3 py-2 text-right">Логистика</th>
                                        <th className="px-3 py-2 text-right">Штраф</th>
                                        <th className="px-3 py-2 text-right font-bold text-emerald-700">Ба пардохт</th>
                                        <th className="px-3 py-2">Сабаби штраф / Эзоҳ</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {(reportDetails[r.reportId] || []).map((row, idx) => (
                                        <tr key={idx} className="hover:bg-slate-50">
                                          <td className="px-3 py-2 font-medium text-slate-900">
                                            <span className="font-bold block">{row.title || row.vendorCode}</span>
                                            <span className="font-mono text-[10px] text-slate-400">{row.vendorCode} · #{row.nmId}</span>
                                          </td>
                                          <td className="px-3 py-2 text-slate-600">{row.docTypeName || 'Фурӯш'}</td>
                                          <td className="px-3 py-2 text-right font-bold text-slate-900">{row.retailAmount} ₽</td>
                                          <td className="px-3 py-2 text-right text-rose-600">-{row.ppvzSalesCommission} ₽ ({row.commissionPercent}%)</td>
                                          <td className="px-3 py-2 text-right text-rose-600">-{row.deliveryService} ₽</td>
                                          <td className="px-3 py-2 text-right font-bold text-amber-600">
                                            {parseFloat(row.penalty) > 0 ? `-${row.penalty} ₽` : '0 ₽'}
                                          </td>
                                          <td className="px-3 py-2 text-right font-black text-emerald-600">{row.forPay} ₽</td>
                                          <td className="px-3 py-2 text-slate-500 italic">{row.bonusTypeName || '—'}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}

                {reports.length === 0 && !isLoading && (
                  <tr>
                    <td colSpan={8} className="text-center py-8 text-slate-400 font-medium">
                      {financeError ? 'Хатои API — паёми боло сабабро нишон медиҳад' : financeNotice || 'Ҳеҷ ҳисоботи фурӯш ёфт нашуд'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB 2: Penalties and Deductions View ──────────────── */}
      {activeTab === 'penalties' && (
        <div className="space-y-4">
          <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div className="text-xs text-amber-950 font-medium">
              <span className="font-bold">Хароҷоти Wildberries:</span> логистика, комиссия, қабул ва нигоҳдорӣ, ҷарима ва дигар нигоҳдоштҳо дар ин ҷо ҷудо нишон дода мешаванд. Барои комиссияи пардохт WB метавонад корти бонкӣ, СБП, ҳамён ва қисмпардохтро якҷоя ҳисоб кунад.
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Логистика</span>
              <p className="text-xl font-black text-rose-600 mt-1">-{(expenseTotals?.delivery ?? totalDelivery).toLocaleString('ru-RU')} ₽</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Ҳамагӣ Штрафҳо (Штрафы)</span>
              <p className="text-xl font-black text-amber-600 mt-1">-{totalPenalties.toLocaleString('ru-RU')} ₽</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Нигаҳдории пулакӣ (Хранение)</span>
              <p className="text-xl font-black text-rose-600 mt-1">-{totalStorage.toLocaleString('ru-RU')} ₽</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Қабули пулакӣ (Приёмка)</span>
              <p className="text-xl font-black text-slate-800 mt-1">-{totalAcceptance.toLocaleString('ru-RU')} ₽</p>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Комиссияи пардохт / СБП</span>
              <p className="text-xl font-black text-indigo-600 mt-1">-{totalPaymentFees.toLocaleString('ru-RU')} ₽</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h4 className="font-bold text-slate-900 text-xs">Таърихи ҷаримаҳо ва удержанияҳо аз рӯи ҳисоботҳо</h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase">
                  <tr>
                    <th className="px-5 py-3">Ҳисобот ID</th>
                    <th className="px-4 py-3">Давра</th>
                    <th className="px-4 py-3 text-right">Штрафҳо (penaltySum)</th>
                    <th className="px-4 py-3 text-right">Хранение (paidStorage)</th>
                    <th className="px-4 py-3 text-right">Приёмка (paidAcceptance)</th>
                    <th className="px-4 py-3 text-right">Удержания (deductionSum)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reports.map((r) => (
                    <tr key={r.reportId} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-mono font-bold text-indigo-700">#{r.reportId}</td>
                      <td className="px-4 py-3 text-slate-700">{r.dateFrom} ➔ {r.dateTo}</td>
                      <td className="px-4 py-3 text-right font-black text-amber-600">
                        {(parseFloat(r.penaltySum) || 0) > 0 ? `-${parseFloat(r.penaltySum).toLocaleString('ru-RU')} ₽` : '0 ₽'}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-rose-600">
                        -{(parseFloat(r.paidStorageSum) || 0).toLocaleString('ru-RU')} ₽
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-700">
                        -{(parseFloat(r.paidAcceptanceSum) || 0).toLocaleString('ru-RU')} ₽
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-500">
                        -{(parseFloat(r.deductionSum) || 0).toLocaleString('ru-RU')} ₽
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── Product income, expenses and profit/loss ──────────── */}
      {activeTab === 'products' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-slate-900">Даромад, хароҷот ва фоида/зарар барои ҳар товар</h3>
              <p className="text-xs text-slate-500 mt-1">
                Фурӯш ва маблағи пардохти WB барои давраи интихобшуда. Арзиши харид аз Excel гирифта мешавад.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  value={productProfitSearch}
                  onChange={(event) => setProductProfitSearch(event.target.value)}
                  placeholder="Ҷустуҷӯи ном ё артикул..."
                  className="w-full pl-8 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <button
                onClick={() => setProductProfitRefreshKey((key) => key + 1)}
                disabled={isLoadingProductProfit}
                className="p-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                title="Нав кардани ҳисобот"
              >
                <RefreshCw className={`w-4 h-4 ${isLoadingProductProfit ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {productProfitNotice && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">{productProfitNotice}</div>
          )}
          {productProfitError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{productProfitError}</div>
          )}
          {isLoadingProductProfit && (
            <div className="flex items-center gap-2 p-8 justify-center text-sm text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Гирифтани ҳисоботи молиявӣ...</div>
          )}

          {productProfitSummary && !productProfitMock && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="bg-white p-4 rounded-xl border border-slate-200"><span className="text-[11px] font-bold text-slate-500 uppercase">Даромади фурӯш</span><p className="text-lg font-black text-indigo-700 mt-1">{formatMoney(productProfitSummary.revenue)}</p></div>
              <div className="bg-white p-4 rounded-xl border border-slate-200"><span className="text-[11px] font-bold text-slate-500 uppercase">Хароҷот бо арзиши мол</span><p className="text-lg font-black text-rose-600 mt-1">{formatMoney(productProfitSummary.total_expenses)}</p></div>
              <div className="bg-white p-4 rounded-xl border border-slate-200"><span className="text-[11px] font-bold text-slate-500 uppercase">Штрафҳо</span><p className="text-lg font-black text-amber-600 mt-1">{formatMoney(productProfitSummary.penalties)}</p></div>
              <div className="bg-white p-4 rounded-xl border border-slate-200"><span className="text-[11px] font-bold text-slate-500 uppercase">Маблағи WB</span><p className="text-lg font-black text-slate-800 mt-1">{formatMoney(productProfitSummary.wb_payout)}</p></div>
              <div className="bg-white p-4 rounded-xl border border-slate-200"><span className="text-[11px] font-bold text-slate-500 uppercase">Фоида / зарар</span><p className={`text-lg font-black mt-1 ${productProfitSummary.profit_loss >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{formatMoney(productProfitSummary.profit_loss)}</p></div>
            </div>
          )}

          {!productProfitMock && productProfitSummary && (
            <p className="text-[11px] text-slate-500">
                Молҳои фурӯхташуда дар ин давра: {productProfitSummary.matched_products} · фурӯшҳои бе нархи харид дар Excel: {productProfitSummary.unmatched_products} · ҳамагӣ дар рӯйхат: {productProfitSummary.products}
            </p>
          )}

          {!isLoadingProductProfit && productProfitRows.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto max-h-[70vh]">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase sticky top-0">
                    <tr>
                      <th className="px-4 py-3">Артикул / товар</th>
                      <th className="px-3 py-3 text-right">Шт.</th>
                      <th className="px-3 py-3 text-right">Даромад</th>
                      <th className="px-3 py-3 text-right">Комиссия WB</th>
                      <th className="px-3 py-3 text-right">Логистика</th>
                      <th className="px-3 py-3 text-right">Хранение</th>
                      <th className="px-3 py-3 text-right">Приемка</th>
                      <th className="px-3 py-3 text-right">Штраф</th>
                      <th className="px-3 py-3 text-right">Удержания</th>
                      <th className="px-3 py-3 text-right">Расходи товар</th>
                      <th className="px-3 py-3 text-right">Андоз (Excel)</th>
                      <th className="px-3 py-3 text-right">Ҳамагӣ хароҷот</th>
                      <th className="px-3 py-3 text-right">Ба пардохт</th>
                      <th className="px-4 py-3 text-right">Фоида / зарар</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredProductProfitRows.map((item, idx) => (
                      <tr key={`${item.article}-${item.nm_id || idx}`} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 max-w-[300px]">
                          <span className="block font-bold text-slate-900 truncate">{item.title}</span>
                          <span className="font-mono text-[10px] text-indigo-600">{item.article || 'Артикул нест'}</span>
                          {item.size && <span className="text-[10px] text-slate-400 ml-2">{item.size}</span>}
                        </td>
                        <td className="px-3 py-2.5 text-right">{item.has_actuals ? item.units_sold : '—'}</td>
                        <td className="px-3 py-2.5 text-right font-semibold">{formatMoney(item.has_actuals ? item.revenue : null)}</td>
                        <td className="px-3 py-2.5 text-right text-rose-600">{formatMoney(item.has_actuals ? item.commission : null)}</td>
                        <td className="px-3 py-2.5 text-right text-rose-600">{formatMoney(item.has_actuals ? item.logistics : null)}</td>
                        <td className="px-3 py-2.5 text-right text-rose-600">{formatMoney(item.has_actuals ? item.storage : null)}</td>
                        <td className="px-3 py-2.5 text-right text-rose-600">{formatMoney(item.has_actuals ? item.acceptance : null)}</td>
                        <td className="px-3 py-2.5 text-right text-amber-600">{formatMoney(item.has_actuals ? item.penalties : null)}</td>
                        <td className="px-3 py-2.5 text-right text-slate-600">{formatMoney(item.has_actuals ? item.deductions : null)}</td>
                        <td className="px-3 py-2.5 text-right text-slate-700">{formatMoney(item.cost_of_goods)}</td>
                        <td className="px-3 py-2.5 text-right text-slate-600">{formatMoney(item.taxes)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold">{formatMoney(item.total_expenses)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold">{formatMoney(item.has_actuals ? item.wb_payout : null)}</td>
                        <td className={`px-4 py-2.5 text-right font-black ${item.profit_loss === null ? 'text-slate-400' : item.profit_loss >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{formatMoney(item.profit_loss)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-4 py-2 border-t border-slate-100 text-[11px] text-slate-500">Намоиш: {filteredProductProfitRows.length} маҳсулот · маҷмӯъ аз Excel: {productProfitRows.length}</div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: Unit Economics from Excel ──────────────────── */}
      {activeTab === 'economics' && (
        <div className="space-y-4">
          {/* Summary Cards from Excel */}
          {economicsSummary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase">Ҳамагӣ мол дар Excel</span>
                <p className="text-xl font-black text-slate-900 mt-0.5">{economicsSummary.total_skus} намуд</p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase">Миёнаи Маржа (%)</span>
                <p className="text-xl font-black text-emerald-600 mt-0.5">+{economicsSummary.avg_margin_pct}%</p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase">Миёнаи Нархи Фурӯш</span>
                <p className="text-xl font-black text-indigo-600 mt-0.5">{economicsSummary.avg_sale_price} ₽</p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase">Миёнаи Соф Фоида/дона</span>
                <p className="text-xl font-black text-emerald-700 mt-0.5">+{economicsSummary.avg_profit_per_unit} ₽</p>
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3.5">Артикул / Мол</th>
                    <th className="px-4 py-3.5">Категория / Сорт</th>
                    <th className="px-4 py-3.5 text-right">Закупка</th>
                    <th className="px-4 py-3.5 text-right">Себестоимость</th>
                    <th className="px-4 py-3.5 text-right">Комиссия WB</th>
                    <th className="px-4 py-3.5 text-right">Логистика WB</th>
                    <th className="px-4 py-3.5 text-right font-black">Цена продажи</th>
                    <th className="px-4 py-3.5 text-right font-black text-emerald-600">Маржа %</th>
                    <th className="px-4 py-3.5 text-right font-black text-emerald-700">Соф фоида</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEconomics.slice(0, 100).map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 transition-colors">
                      <td className="px-5 py-3 font-medium text-slate-900">
                        <span className="font-extrabold block text-slate-900">{item.title}</span>
                        <span className="font-mono text-[10px] text-indigo-600 font-bold">{item.article}</span>
                        {item.nm_id && <span className="text-[10px] text-slate-400 ml-1">· #{item.nm_id}</span>}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        <span className="inline-block px-2 py-0.5 bg-slate-100 rounded-md text-[10px] font-semibold text-slate-700">
                          {item.category || '—'}
                        </span>
                        <span className="block text-[10px] text-slate-400 mt-0.5">{item.size || '—'}</span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-700">{item.purchase_price} ₽</td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-700">{item.cost_price} ₽</td>
                      <td className="px-4 py-3 text-right text-rose-600">{item.wb_commission_pct}%</td>
                      <td className="px-4 py-3 text-right text-rose-600">{item.wb_logistics} ₽</td>
                      <td className="px-4 py-3 text-right font-black text-slate-900">{item.final_sale_price} ₽</td>
                      <td className="px-4 py-3 text-right">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-black ${
                          item.margin_pct >= 8
                            ? 'bg-emerald-100 text-emerald-800'
                            : item.margin_pct >= 5
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}>
                          {item.margin_pct}%
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-black text-emerald-700">
                        +{item.net_profit} ₽
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 4: Interactive Profit Calculator ──────────────── */}
      {activeTab === 'calculator' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Input Panel */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-5 h-5 text-indigo-600" />
              <h3 className="font-extrabold text-slate-900 text-sm">
                Калкулятори Юнит-Экономика ва Фоидаи WB
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              Нархҳо ва хароҷотро тағйир диҳед, то фоидаи соф ва маржинальностро фавран бубинед.
            </p>

            <div className="space-y-3 pt-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Интихоби намунаи мол аз Excel:
                </label>
                <select
                  value={calcArticle}
                  onChange={(e) => {
                    const art = e.target.value;
                    setCalcArticle(art);
                    const found = unitEconomics.find(i => i.article === art);
                    if (found) {
                      setCalcSalePrice(found.final_sale_price);
                      setCalcPurchasePrice(found.purchase_price);
                      setCalcLogistics(found.wb_logistics);
                      setCalcCommissionPct(found.wb_commission_pct);
                      setCalcTaxes(found.taxes);
                    }
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
                >
                  {unitEconomics.slice(0, 100).map(item => (
                    <option key={item.article} value={item.article}>
                      {item.article} — {item.title} ({item.size})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Нархи фурӯш дар WB (₽)
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={calcSalePrice}
                    onChange={(e) => setCalcSalePrice(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Нархи харид / Закупка (₽)
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={calcPurchasePrice}
                    onChange={(e) => setCalcPurchasePrice(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Комиссия WB (%)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={calcCommissionPct}
                    onChange={(e) => setCalcCommissionPct(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Логистика WB (₽)
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={calcLogistics}
                    onChange={(e) => setCalcLogistics(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Андоз (₽)
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={calcTaxes}
                    onChange={(e) => setCalcTaxes(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Result Calculation Output Card */}
          <div className="app-gradient-hero p-6 rounded-2xl text-white shadow-xl flex flex-col justify-between space-y-6">
            <div>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white uppercase tracking-wider">
                Натиҷаи Ҳисобкунӣ
              </span>
              <h4 className="text-xl font-extrabold mt-2 text-white">
                Соф Фоида барои 1 дона мол:
              </h4>

              <div className="flex items-baseline gap-3 mt-3">
                <span className={`text-4xl font-black ${calcNetProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {calcNetProfit >= 0 ? `+${calcNetProfit}` : calcNetProfit} ₽
                </span>
                <span className={`px-2.5 py-1 rounded-full text-xs font-black ${
                  calcMarginPct >= 8 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                }`}>
                  Маржа: {calcMarginPct}%
                </span>
              </div>
            </div>

            {/* Breakdown */}
            <div className="bg-white/10 rounded-xl p-4 space-y-2 text-xs">
              <div className="flex justify-between text-slate-300">
                <span>Нархи фурӯш дар WB:</span>
                <span className="font-bold text-white">{calcSalePrice} ₽</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Нархи харид (Закупка):</span>
                <span className="font-bold text-rose-300">-{calcPurchasePrice} ₽</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Комиссияи WB ({calcCommissionPct}%):</span>
                <span className="font-bold text-rose-300">-{calcWbCommRub} ₽</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Логистикаи WB:</span>
                <span className="font-bold text-rose-300">-{calcLogistics} ₽</span>
              </div>
              <div className="flex justify-between text-slate-300 border-b border-white/10 pb-2">
                <span>Андоз:</span>
                <span className="font-bold text-rose-300">-{calcTaxes} ₽</span>
              </div>
              <div className="flex justify-between text-white font-extrabold pt-1">
                <span>Маблағи соф ба киса:</span>
                <span className="text-emerald-300 font-black">+{calcNetProfit} ₽</span>
              </div>
            </div>

            <div className="text-[11px] text-slate-400">
              <Lightbulb className="mr-1 inline h-3.5 w-3.5 text-amber-300" aria-hidden="true" /> Агар шумо дар 1 моҳ 1,000 дона аз ин мол фурӯшед, даромади соф: <strong className="text-emerald-300 font-extrabold">{Math.round(calcNetProfit * 1000).toLocaleString('ru-RU')} ₽</strong> мешавад.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
