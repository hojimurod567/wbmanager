import React, { useMemo, useState, useEffect } from 'react';
import {
  TrendingUp,
  PackageCheck,
  Clock,
  CheckCircle2,
  Boxes,
  Globe2,
  Weight,
  Layers,
  ArrowRight,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  BarChart2,
  Loader2,
  CircleDollarSign,
  AlertTriangle,
} from 'lucide-react';
import type { Order, ProductItem, ProductProfitRow, ProductProfitSummary } from '../types';
import { api } from '../services/api';
import { SalesTrendChart } from './SalesTrendChart';

interface DashboardViewProps {
  orders: Order[];
  stats: { total: number; new: number; assembly: number; complete: number };
  products: ProductItem[];
  isLoading: boolean;
  onRefresh: () => void;
  onNavigate: (page: 'home' | 'products' | 'finance') => void;
  onPrintOrder: (order: Order) => void;
  onPrintProductLabel: (order: Order) => void;
  onSyncSqlite: () => void;
  isSyncingSqlite: boolean;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  orders,
  stats,
  products,
  isLoading,
  onRefresh,
  onNavigate,
  onPrintOrder,
  onPrintProductLabel,
  onSyncSqlite,
  isSyncingSqlite,
}) => {
  const [profitRows, setProfitRows] = useState<ProductProfitRow[]>([]);
  const [profitSummary, setProfitSummary] = useState<ProductProfitSummary | null>(null);
  const [profitLoading, setProfitLoading] = useState(false);
  const [profitError, setProfitError] = useState<string | null>(null);
  const [profitNotice, setProfitNotice] = useState<string | null>(null);
  const [profitIsMock, setProfitIsMock] = useState(false);
  const [profitRefresh, setProfitRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const loadProfit = async () => {
      setProfitLoading(true);
      setProfitError(null);
      const end = new Date();
      const start = new Date();
      start.setDate(start.getDate() - 60);
      const asDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      try {
        const result = await api.getProductProfit({ date_from: asDate(start), date_to: asDate(end), period: 'weekly' });
        if (!cancelled) {
          setProfitRows(result.rows || []);
          setProfitSummary(result.summary || null);
          setProfitNotice(result.notice || null);
          setProfitIsMock(result.is_mock || !result.has_actuals);
        }
      } catch (error: any) {
        if (!cancelled) setProfitError(error.message || 'Ҳисоботи молиявӣ бор нашуд.');
      } finally {
        if (!cancelled) setProfitLoading(false);
      }
    };
    loadProfit();
    return () => { cancelled = true; };
  }, [profitRefresh]);

  const topProfitProducts = useMemo(() => profitRows
    .filter(row => row.has_actuals && row.profit_loss !== null)
    .sort((a, b) => b.units_sold - a.units_sold)
    .slice(0, 8), [profitRows]);

  const formatRub = (value: number | null | undefined) => value === null || value === undefined
    ? '—' : `${value.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽`;

  // Total sales calculation
  const actualRevenue = profitSummary && !profitIsMock ? profitSummary.revenue : null;

  // Country distribution calculation
  const countryStats = useMemo(() => {
    const counts: Record<string, number> = {};
    products.forEach((p) => {
      const c = p.country?.trim() || 'Россия';
      counts[c] = (counts[c] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, count]) => ({
        name,
        count,
        percent: products.length ? Math.round((count / products.length) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);
  }, [products]);

  // Weight distribution calculation
  const weightStats = useMemo(() => {
    const counts: Record<string, number> = {};
    products.forEach((p) => {
      const w = p.weight?.trim() || '500 гр.';
      counts[w] = (counts[w] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([name, count]) => ({
        name,
        count,
        percent: products.length ? Math.round((count / products.length) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);
  }, [products]);

  return (
    <div className="space-y-5 animate-in fade-in duration-200 text-slate-100">
      {/* Top Banner & Header */}
      <div className="bg-surface-card rounded-3xl p-6 shadow-sm border border-white/[.06] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 uppercase tracking-wider">
            <BarChart2 className="w-4 h-4" />
            Маркази таҳлил ва идоракунӣ
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
            Омор ва Нишондиҳандаҳои Асосӣ (KPI)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ҳолати фаврии сборочные задания, тақсимоти кишварҳо, вазнҳо ва каталоги молҳо
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={onSyncSqlite}
            disabled={isSyncingSqlite}
            className="px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold rounded-xl border border-emerald-200 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            title="Ҳамаи молҳоро бо Wildberries синхронизатсия кунед"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSqlite ? 'animate-spin' : ''}`} />
            <span>Синхронизатсия бо WB</span>
          </button>

          <button
            onClick={onRefresh}
            disabled={isLoading}
            className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors cursor-pointer"
            title="Навсозии маълумот"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {/* 1. All Orders */}
        <div className="bg-surface-card p-4 rounded-2xl border border-white/[.06] shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Ҳамаи заказҳо
            </span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">{stats.total}</div>
          <div className="text-[10px] text-slate-400">Сборочные задания</div>
        </div>

        {/* 2. New Orders */}
        <div className="bg-surface-card p-4 rounded-2xl border border-amber-200/80 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider">
              Нав (К сборке)
            </span>
            <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-amber-900">{stats.new}</div>
          <div className="text-[10px] text-amber-600 font-medium">Мунтазири васлкунӣ</div>
        </div>

        {/* 3. In Assembly */}
        <div className="bg-surface-card p-4 rounded-2xl border border-emerald-200/80 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
              Дар васлкунӣ
            </span>
            <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
              <PackageCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-900">{stats.assembly}</div>
          <div className="text-[10px] text-emerald-600 font-medium">Ҳозир бастабандӣ мешавад</div>
        </div>

        {/* 4. Complete */}
        <div className="bg-surface-card p-4 rounded-2xl border border-emerald-200/80 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
              Ҷамъоварда
            </span>
            <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-900">{stats.complete}</div>
          <div className="text-[10px] text-emerald-600 font-medium">Омода ба интиқол</div>
        </div>

        {/* 5. Total Revenue */}
        <div className="bg-surface-card p-4 rounded-2xl border border-emerald-200/80 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
              Ҳаҷми маблағ
            </span>
            <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-black text-emerald-900 truncate">
            {actualRevenue === null ? '—' : formatRub(actualRevenue)}
          </div>
          <div className="text-[10px] text-emerald-600 font-medium">Фурӯши воқеӣ аз ҳисоботи WB</div>
        </div>

        {/* 6. SQLite Catalog Count */}
        <div className="bg-surface-card p-4 rounded-2xl border border-emerald-200/80 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
              Базаи молҳо
            </span>
            <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
              <Boxes className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-900">{products.length}</div>
          <div className="text-[10px] text-emerald-600 font-medium">Дар SQLite сабт аст</div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-8"><SalesTrendChart /></div>
        <aside className="xl:col-span-4 rounded-3xl border border-white/[.06] bg-surface-card p-5">
          <div className="flex items-center justify-between mb-4"><div><h3 className="font-bold text-slate-900">Молҳои серфурӯш</h3><p className="text-xs text-slate-400 mt-1">Аз ҳисоботи воқеии 60 рӯзи охир</p></div><TrendingUp className="w-5 h-5 text-emerald-400" /></div>
          {profitLoading ? <div className="py-8 text-center text-xs text-slate-400">Маълумот бор мешавад…</div> : profitIsMock ? <div className="rounded-xl bg-surface-inset p-4 text-xs leading-5 text-slate-400">Барои нишон додани молҳои серфурӯш токени WB бо ҳуқуқи «Финансы»-ро пайваст кунед.</div> : topProfitProducts.length ? <div className="space-y-4">{topProfitProducts.slice(0, 7).map((row, index) => { const max = Math.max(1, ...topProfitProducts.map(item => item.units_sold)); return <div key={`${row.article}-${row.nm_id || index}`}><div className="flex justify-between gap-3 text-xs"><span className="truncate text-slate-300">{row.title}</span><b className="shrink-0 text-slate-900">{row.units_sold} дона</b></div><div className="mt-2 h-1.5 rounded-full bg-surface-inset"><div className="h-full rounded-full bg-emerald-500" style={{width: `${Math.max(3, row.units_sold / max * 100)}%`}} /></div></div>})}</div> : <div className="py-8 text-center text-xs text-slate-400">Дар ин давра фурӯш сабт нашудааст.</div>}
          <button onClick={() => onNavigate('finance')} className="mt-5 w-full rounded-xl bg-white/[.06] px-3 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/[.1]">Кушодани таҳлили молиявӣ</button>
        </aside>
      </div>

      {/* Real profit/loss across the connected WB shops */}
      <section className="bg-surface-card rounded-3xl p-5 sm:p-6 border border-white/[.06] shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700"><CircleDollarSign className="w-5 h-5" /></div>
            <div>
              <h3 className="font-extrabold text-slate-900">Фоида ва зарари молҳои фурӯхташуда</h3>
              <p className="text-xs text-slate-500">60 рӯзи охир · мағозаҳои пайвастшуда · хароҷот аз Excel ва ҳисоботи WB</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
          <button onClick={() => onNavigate('finance')} className="px-3 py-2 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl">Ҳисоботи пурра</button>
            <button onClick={() => setProfitRefresh(value => value + 1)} disabled={profitLoading} className="p-2 border border-slate-200 rounded-xl text-slate-600 disabled:opacity-50" title="Нав кардани фоида ва зарар">
              <RefreshCw className={`w-4 h-4 ${profitLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {profitLoading && <div className="flex items-center gap-2 justify-center py-5 text-sm text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Ҳисоботи ҳамаи мағозаҳо бор мешавад...</div>}
        {!profitLoading && profitError && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{profitError}</div>}
        {!profitLoading && profitNotice && <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">{profitNotice}</div>}

        {profitSummary && !profitLoading && !profitError && (
          <>
            {profitIsMock ? (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-xs flex items-start gap-2"><AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" /><span>Ҳисоботи фурӯши воқеӣ нест. Барои ҳисоб кардани фоида/зарар токени «Финансы»-и ҳар мағозаро дар бахши Склад пайваст кунед.</span></div>
            ) : (
              <div className="grid grid-cols-2 xl:grid-cols-5 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100"><span className="text-[10px] font-bold uppercase text-slate-500">Фурӯш</span><p className="text-lg font-black text-emerald-700">{formatRub(profitSummary.revenue)}</p></div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100"><span className="text-[10px] font-bold uppercase text-slate-500">Хароҷоти WB</span><p className="text-lg font-black text-amber-700">{formatRub(profitSummary.wb_expenses)}</p></div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100"><span className="text-[10px] font-bold uppercase text-slate-500">Арзиши мол + андоз</span><p className="text-lg font-black text-slate-800">{formatRub(profitSummary.cost_of_goods + profitSummary.taxes)}</p></div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100"><span className="text-[10px] font-bold uppercase text-slate-500">Ҳамагӣ хароҷот</span><p className="text-lg font-black text-rose-700">{formatRub(profitSummary.total_expenses)}</p></div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100"><span className="text-[10px] font-bold uppercase text-slate-500">Фоида / зарар</span><p className={`text-lg font-black ${profitSummary.profit_loss >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{formatRub(profitSummary.profit_loss)}</p></div>
              </div>
            )}
            {!profitIsMock && topProfitProducts.length > 0 && <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 uppercase"><tr><th className="px-3 py-2">Моли серфурӯш</th><th className="px-3 py-2 text-right">Фурӯш, дона</th><th className="px-3 py-2 text-right">Фоида / зарар</th><th className="px-3 py-2">Ҳолат</th></tr></thead>
                <tbody className="divide-y divide-slate-100">{topProfitProducts.map((row, index) => <tr key={`${row.article}-${row.nm_id || index}`}>
                  <td className="px-3 py-2"><span className="block font-bold text-slate-800 truncate max-w-[340px]">{row.title}</span><span className="font-mono text-[10px] text-slate-500">{row.article}{row.shops?.length ? ` · ${row.shops.join(', ')}` : ''}</span></td>
                  <td className="px-3 py-2 text-right font-semibold">{row.units_sold}</td>
                  <td className={`px-3 py-2 text-right font-black ${Number(row.profit_loss) < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{formatRub(row.profit_loss)}</td>
                  <td className="px-3 py-2">{Number(row.profit_loss) < 0 ? <span className="text-rose-700 font-semibold">Зарар</span> : <span className="text-emerald-700 font-semibold">Фоида</span>}</td>
                </tr>)}</tbody>
              </table>
            </div>}
            {!profitIsMock && <p className="text-[10px] text-slate-400">Ҳисоб: пардохти WB − арзиши пурраи мол аз Excel − андози Excel. Хароҷоти WB аз фарқи фурӯш ва пардохт гирифта мешавад, аз ҷумла комиссия, логистика, нигоҳдорӣ, приемка, удержания ва штрафҳо.</p>}
          </>
        )}
      </section>

      {/* Main Charts & Breakdown Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Country of Origin Breakdown */}
        <div className="bg-surface-card rounded-3xl p-6 border border-white/[.06] shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                <Globe2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">Кишварҳои истеҳсолкунанда</h3>
                <p className="text-[11px] text-slate-400">Тақсимоти молҳо дар базаи SQLite</p>
              </div>
            </div>
            <span className="text-xs font-extrabold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-lg">
              {countryStats.length} кишвар
            </span>
          </div>

          <div className="space-y-3 pt-2">
            {countryStats.slice(0, 6).map((c) => (
              <div key={c.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">{c.name}</span>
                  <span className="text-slate-500 font-mono">
                    {c.count} мол ({c.percent}%)
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-green-500 rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(c.percent, 4)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={() => onNavigate('products')}
            className="w-full mt-2 py-2 text-xs font-bold text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>Дидани ҳамаи молҳо</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Weight Distribution Breakdown */}
        <div className="bg-surface-card rounded-3xl p-6 border border-white/[.06] shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                <Weight className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">Тақсимоти вазнҳо (Фасовка)</h3>
                <p className="text-[11px] text-slate-400">Вазнҳои асосии молҳо дар этикеткаҳо</p>
              </div>
            </div>
            <span className="text-xs font-extrabold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-lg">
              {weightStats.length} намуд
            </span>
          </div>

          <div className="space-y-3 pt-2">
            {weightStats.slice(0, 6).map((w) => (
              <div key={w.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">{w.name}</span>
                  <span className="text-slate-500 font-mono">
                    {w.count} мол ({w.percent}%)
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-green-500 rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(w.percent, 4)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={() => onNavigate('products')}
            className="w-full mt-2 py-2 text-xs font-bold text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>Идоракунии вазнҳо дар каталог</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Quick Actions Hub */}
        <div className="app-gradient-hero rounded-3xl p-6 text-white shadow-md flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-white/10 rounded-xl backdrop-blur-xs">
                <TrendingUp className="w-5 h-5 text-emerald-300" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-white">Амалҳои фаврӣ (Quick Hub)</h3>
                <p className="text-[11px] text-emerald-100/70">Гузариш ва чопи босуръат</p>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                onClick={() => onNavigate('home')}
                className="w-full p-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 transition-all flex items-center justify-between text-left cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <Printer className="w-4 h-4 text-emerald-300 group-hover:scale-110 transition-transform" />
                  <div>
                    <div className="text-xs font-bold text-white">Чопи сборочные задания</div>
                    <div className="text-[10px] text-emerald-100/70">
                      {stats.new} закази нав мунтазири чоп
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-emerald-200 group-hover:translate-x-1 transition-transform" />
              </button>

              <button
                onClick={() => onNavigate('products')}
                className="w-full p-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 transition-all flex items-center justify-between text-left cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <Boxes className="w-4 h-4 text-emerald-300 group-hover:scale-110 transition-transform" />
                  <div>
                    <div className="text-xs font-bold text-white">Управление товарами</div>
                    <div className="text-[10px] text-emerald-100/70">
                      Таҳрири кишвар, вазн ва нархҳо
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-emerald-200 group-hover:translate-x-1 transition-transform" />
              </button>

              <button
                onClick={() => onNavigate('home')}
                className="w-full p-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 transition-all flex items-center justify-between text-left cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400 group-hover:scale-110 transition-transform" />
                  <div>
                    <div className="text-xs font-bold text-white">Заказҳо аз Excel</div>
                    <div className="text-[10px] text-emerald-100/70">
                      Боркунӣ ва тавлиди тамғаҳои 58×60 мм
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-emerald-300 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-white/10 text-[11px] text-emerald-100/60 text-center">
            Ҳамаи этикеткаҳо ба қолаби стандартии <b>58 × 60 мм</b> (Times New Roman) мувофиқанд.
          </div>
        </div>
      </div>

      {/* Recent Orders Overview */}
      <div className="bg-surface-card rounded-3xl p-6 border border-white/[.06] shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base text-slate-900">Фармоишҳои охирин (Сборочные задания)</h3>
            <p className="text-xs text-slate-500">Заказҳои фаъоли воридшуда аз Wildberries</p>
          </div>
          <button
            onClick={() => onNavigate('home')}
            className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <span>Ҳамаи заказҳо ({orders.length})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {orders.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-xs">
            Ягон фармоиш ёфт нашуд.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] font-bold border-y border-slate-100">
                <tr>
                  <th className="py-3 px-3">Заказ / Акс</th>
                  <th className="py-3 px-3">Номи мол</th>
                  <th className="py-3 px-3">Артикул WB</th>
                  <th className="py-3 px-3">Нарх</th>
                  <th className="py-3 px-3">Ҳолат</th>
                  <th className="py-3 px-3 text-right">Чопи фаврӣ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.slice(0, 5).map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        {order.photoUrl ? (
                          <img
                            src={order.photoUrl}
                            alt=""
                            className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 font-bold shrink-0">
                            #
                          </div>
                        )}
                        <div>
                          <span className="font-bold text-slate-900 block">#{order.id}</span>
                          <span className="text-[10px] text-slate-400">
                            {order.partA} {order.partB}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-3 font-medium text-slate-800 max-w-xs truncate">
                      {order.title}
                    </td>

                    <td className="py-3 px-3 font-mono text-slate-600">
                      {order.nmId || order.article}
                    </td>

                    <td className="py-3 px-3 font-bold text-slate-900">
                      {order.price ? `${order.price.toLocaleString()} ₽` : '—'}
                    </td>

                    <td className="py-3 px-3">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          order.status === 'new'
                            ? 'bg-amber-100 text-amber-800'
                            : order.status === 'assembly'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {order.statusText}
                      </span>
                    </td>

                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => onPrintOrder(order)}
                          className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                          title="Чопи стикери WB"
                        >
                          Стикер
                        </button>
                        <button
                          onClick={() => onPrintProductLabel(order)}
                          className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                          title="Чопи этикеткаи 58×60 мм (Times New Roman)"
                        >
                          Этикетка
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
    </div>
  );
};
