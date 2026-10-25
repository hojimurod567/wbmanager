import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, AlertCircle, ArrowDownWideNarrow, BrainCircuit, Boxes, MessageSquareText, RefreshCw, ShoppingBag, Sparkles, Star, TrendingUp } from 'lucide-react';
import type { Order, ProductItem } from '../types';
import { api, type MarketProduct } from '../services/api';

interface AnalyticsViewProps {
  orders: Order[];
  products: ProductItem[];
  stats: { total: number; new: number; assembly: number; complete: number };
  isLoading: boolean;
  isDemo: boolean;
  onRefresh: () => void;
}

const rub = (value: number) => `${value.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} ₽`;

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ orders, products, stats, isLoading, isDemo, onRefresh }) => {
  const [marketProducts, setMarketProducts] = useState<MarketProduct[]>([]);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState('');
  const [marketNotice, setMarketNotice] = useState('');
  const [marketSort, setMarketSort] = useState<'recommended' | 'reviews' | 'rating'>('recommended');
  const [marketVisibleCount, setMarketVisibleCount] = useState(24);
  const [purchaseCost, setPurchaseCost] = useState('');
  const [commissionPct, setCommissionPct] = useState('');
  const [logistics, setLogistics] = useState('');
  const recommendationsRequested = useRef(false);
  const orderedMarketProducts = useMemo(() => {
    const items = [...marketProducts];
    if (marketSort === 'reviews') return items.sort((a, b) => b.reviews - a.reviews || b.rating - a.rating);
    if (marketSort === 'rating') return items.sort((a, b) => b.rating - a.rating || b.reviews - a.reviews);
    return items.sort((a, b) => (b.recommendation_score || 0) - (a.recommendation_score || 0) || b.reviews - a.reviews);
  }, [marketProducts, marketSort]);

  const loadMarketRecommendations = async () => {
    setMarketLoading(true);
    setMarketError('');
    try {
      const result = await api.getMarketRecommendations();
      setMarketProducts(result.products || []);
      setMarketNotice(result.notice || '');
      setMarketVisibleCount(24);
    } catch (error: any) {
      setMarketError(error.message || 'Тавсияҳо гирифта нашуданд');
      setMarketProducts([]);
    } finally {
      setMarketLoading(false);
    }
  };
  useEffect(() => {
    if (recommendationsRequested.current) return;
    recommendationsRequested.current = true;
    void loadMarketRecommendations();
  }, []);
  const profitFor = (price: number) => {
    const cost = Number(purchaseCost);
    if (!purchaseCost || !Number.isFinite(cost)) return null;
    return price - cost - price * ((Number(commissionPct) || 0) / 100) - (Number(logistics) || 0);
  };
  const insights = useMemo(() => {
    const salesByArticle = new Map<string, { title: string; count: number; revenue: number }>();
    orders.forEach((order) => {
      const key = order.article || String(order.nmId || order.id);
      const item = salesByArticle.get(key) || { title: order.title || key, count: 0, revenue: 0 };
      item.count += 1;
      item.revenue += order.price || 0;
      salesByArticle.set(key, item);
    });
    const topProducts = [...salesByArticle.entries()]
      .map(([article, item]) => ({ article, ...item }))
      .sort((a, b) => b.count - a.count || b.revenue - a.revenue)
      .slice(0, 5);
    const totalRevenue = orders.reduce((sum, order) => sum + (order.price || 0), 0);
    return { topProducts, totalRevenue, averageCheck: orders.length ? totalRevenue / orders.length : 0 };
  }, [orders]);

  const cards = [
    { label: 'Фармоишҳо', value: stats.total.toLocaleString('ru-RU'), detail: `${stats.new} нав · ${stats.assembly} дар ҷамъоварӣ`, Icon: ShoppingBag, tone: 'text-violet-700 bg-violet-100' },
    { label: 'Фурӯш аз рӯи фармоишҳои боршуда', value: rub(insights.totalRevenue), detail: `Миёнаи фармоиш: ${rub(insights.averageCheck)}`, Icon: TrendingUp, tone: 'text-emerald-700 bg-emerald-100' },
    { label: 'Молҳо дар каталог', value: products.length.toLocaleString('ru-RU'), detail: 'Маълумоти каталоги маҳаллӣ', Icon: Boxes, tone: 'text-blue-700 bg-blue-100' },
    { label: 'Пайвасти маълумот', value: isDemo ? 'Demo' : 'Wildberries', detail: isDemo ? 'Рақамҳо метавонанд намунавӣ бошанд' : 'Фармоишҳои навшуда аз WB API', Icon: Activity, tone: 'text-amber-700 bg-amber-100' },
  ];

  return (
    <section className="space-y-5">
      <div className="app-gradient-hero rounded-3xl p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <span className="rounded-2xl bg-white/15 p-3"><BrainCircuit className="h-7 w-7" /></span>
            <div><div className="text-xs font-bold uppercase tracking-[.16em] text-violet-200">Market intelligence</div>
              <h2 className="mt-1 text-2xl font-extrabold">Аналитик Wildberries</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-white/75">Ҷустуҷӯи каталоги оммавӣ ва муқоисаи нарх, рейтинг ва отзывҳои маҳсулот.</p>
            </div>
          </div>
          <button type="button" onClick={onRefresh} className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold hover:bg-white/20">Нав кардани маълумот</button>
        </div>
        {isDemo && <div className="mt-5 flex items-start gap-2 rounded-xl border border-amber-200/25 bg-amber-300/10 p-3 text-xs leading-5 text-amber-100"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />Demo фаъол аст. Ин маълумот метавонад намунавӣ бошад ва сигнали бозори воқеиро нишон намедиҳад.</div>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, detail, Icon, tone }) => <article key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-500">{label}</span><span className={`rounded-xl p-2 ${tone}`}><Icon className="h-4 w-4" /></span></div>
          <div className="mt-3 text-2xl font-extrabold text-slate-900">{isLoading ? '…' : value}</div><div className="mt-1 text-xs text-slate-500">{detail}</div>
        </article>)}
      </div>

      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div><div className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-violet-600" /><h3 className="font-bold text-slate-900">Тавсияҳои худкори Wildberries</h3></div><p className="mt-1 text-xs text-slate-500">Аз категорияҳои маъруфи WB молҳоро худаш ҷамъ мекунад ва бо рейтинг, отзывҳо ва маъруфияти категория тавсия медиҳад.</p></div>
          <button type="button" onClick={loadMarketRecommendations} disabled={marketLoading} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-sm font-semibold text-violet-800 hover:bg-violet-100 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${marketLoading ? 'animate-spin' : ''}`} />Нав кардани тавсияҳо</button>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          <label className="text-xs text-slate-600">Арзиши хариди тахминӣ (₽)<input type="number" min="0" value={purchaseCost} onChange={event => setPurchaseCost(event.target.value)} placeholder="ворид кунед" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></label>
          <label className="text-xs text-slate-600">Комиссия + андоз (%)<input type="number" min="0" max="100" value={commissionPct} onChange={event => setCommissionPct(event.target.value)} placeholder="ихтиёрӣ" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></label>
          <label className="text-xs text-slate-600">Логистика барои дона (₽)<input type="number" min="0" value={logistics} onChange={event => setLogistics(event.target.value)} placeholder="ихтиёрӣ" className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" /></label>
        </div>
        {purchaseCost && <p className="mt-2 text-xs text-amber-700">Ҳисоби тахминӣ танҳо бо арзишҳои воридкардаи шумост; рақамҳои воқеии фурӯшанда ва комиссияи WB дастрас нестанд.</p>}
        {marketError && <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{marketError}</div>}
        {marketLoading && marketProducts.length === 0 && <div className="mt-8 flex items-center justify-center gap-3 py-10 text-sm font-medium text-slate-500"><RefreshCw className="h-5 w-5 animate-spin text-violet-600" />Категорияҳои WB санҷида, молҳои тавсияшаванда ҷамъ мешаванд…</div>}
        {!marketLoading && !marketError && marketProducts.length === 0 && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Ҳоло молҳои тавсияшаванда бор нашуданд. Тугмаи «Нав кардани тавсияҳо»-ро пахш кунед.</div>}
        {marketProducts.length > 0 && <>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs font-semibold text-slate-500">Тавсияҳои зинда: {marketProducts.length} маҳсулот аз категорияҳои WB</div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600"><ArrowDownWideNarrow className="h-4 w-4" />Ҷудокунӣ
              <select value={marketSort} onChange={event => setMarketSort(event.target.value as typeof marketSort)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                <option value="recommended">Тавсияшаванда</option><option value="reviews">Аз ҳама отзыв</option><option value="rating">Рейтинги баланд</option>
              </select>
            </label>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{orderedMarketProducts.slice(0, marketVisibleCount).map((item, index) => { const profit = profitFor(item.price); return <article key={item.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:-translate-y-0.5 hover:shadow-md">
            <a href={item.url} target="_blank" rel="noreferrer" className="relative block h-48 bg-slate-100">
              {item.image && <img src={item.image} alt={item.name} loading="lazy" onError={event => { event.currentTarget.style.display = 'none'; }} className="h-full w-full object-contain" />}
              <span className="absolute left-3 top-3 rounded-full bg-violet-700 px-2.5 py-1 text-[11px] font-bold text-white">#{index + 1} · {item.recommendation_score ?? 0}/100</span>
            </a>
            <div className="space-y-3 p-4">
              <div className="min-h-12"><a href={item.url} target="_blank" rel="noreferrer" className="line-clamp-2 text-sm font-bold text-slate-900 hover:text-violet-700">{item.name}</a><p className="mt-1 truncate text-xs text-slate-500">{item.brand || item.seller || `WB #${item.id}`}{item.category ? ` · ${item.category}` : ''}</p></div>
              <div className="flex items-end justify-between"><div><div className="text-lg font-extrabold text-slate-900">{rub(item.price)}</div>{item.old_price > item.price && <div className="text-xs text-slate-400 line-through">{rub(item.old_price)}</div>}</div><div className="text-right text-xs"><div className="font-bold text-amber-600"><Star className="mr-1 inline h-3.5 w-3.5 fill-current" />{item.rating || '—'}</div><div className="mt-1 text-slate-500"><MessageSquareText className="mr-1 inline h-3.5 w-3.5" />{item.reviews.toLocaleString('ru-RU')} отзыв</div></div></div>
              <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs"><span className="text-slate-500">Боқимонда: {item.stock ? item.stock.toLocaleString('ru-RU') : '—'}</span><span className={profit === null ? 'text-slate-400' : profit >= 0 ? 'font-semibold text-emerald-700' : 'font-semibold text-rose-700'}>{profit === null ? 'Фоидаро ҳисоб кунед' : `Фоида тахминан ${rub(profit)}`}</span></div>
            </div>
          </article>; })}</div>
          {marketVisibleCount < orderedMarketProducts.length && <div className="mt-4 text-center"><button type="button" onClick={() => setMarketVisibleCount(count => count + 24)} className="rounded-xl border border-violet-200 bg-violet-50 px-5 py-2.5 text-sm font-semibold text-violet-800 hover:bg-violet-100">Боз тавсияҳо нишон деҳ</button></div>}
          <p className="mt-3 text-xs leading-5 text-slate-500">{marketNotice}</p>
        </>}
      </article>

      <div className="grid gap-4 xl:grid-cols-5">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-3">
          <div className="mb-4 flex items-center gap-2"><TrendingUp className="h-5 w-5 text-violet-600" /><h3 className="font-bold text-slate-900">Молҳои серфармоиш</h3></div>
          {insights.topProducts.length ? <div className="divide-y divide-slate-100">{insights.topProducts.map((item, index) => <div key={item.article} className="flex items-center gap-3 py-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xs font-bold text-slate-600">{index + 1}</span>
            <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold text-slate-800">{item.title}</div><div className="text-xs text-slate-500">Артикул: {item.article}</div></div>
            <div className="text-right"><div className="text-sm font-bold text-slate-800">{item.count} фармоиш</div><div className="text-xs text-slate-500">{rub(item.revenue)}</div></div>
          </div>)}</div> : <div className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">Барои сохтани рӯйхат фармоишҳо бор карда шаванд.</div>}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-2">
          <div className="mb-4 flex items-center gap-2"><BrainCircuit className="h-5 w-5 text-indigo-600" /><h3 className="font-bold text-slate-900">Фаҳмишҳои ҳисобшуда</h3></div>
          <div className="space-y-3 text-sm text-slate-600">
            <div className="rounded-xl bg-indigo-50 p-3"><b className="text-indigo-900">Ҳисобот:</b> {stats.new} фармоиши нав, {stats.assembly} фармоиш дар ҷамъоварӣ ва {stats.complete} анҷомёфта.</div>
            <div className="rounded-xl bg-slate-50 p-3">{orders.length ? `Аз ${orders.length} фармоиши боршуда фурӯши умумӣ ${rub(insights.totalRevenue)} аст.` : 'Пас аз гирифтани фармоишҳо хулосаи фурӯш ҳисоб мешавад.'}</div>
            <p className="text-xs leading-5 text-slate-500">Инҳо ҷамъбастҳои арифметикӣ аз маълумоти дастрасанд, на хулосаи модели забонии ИИ. Пешгӯӣ барои талабот вақте илова мешавад, ки таърихи фурӯши мӯҳлатдор дастрас бошад.</p>
          </div>
        </article>
      </div>

      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="mb-3 font-bold text-slate-900">Пайвастшавӣ ба маркетплейсҳо</h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
          ['Wildberries', 'Пайвасти API дар лоиҳа мавҷуд аст', 'border-emerald-200 bg-emerald-50 text-emerald-800'],
          ['Ozon', 'API пайваст нашудааст', 'border-slate-200 bg-slate-50 text-slate-600'],
          ['Amazon', 'API пайваст нашудааст', 'border-slate-200 bg-slate-50 text-slate-600'],
          ['AliExpress', 'API пайваст нашудааст', 'border-slate-200 bg-slate-50 text-slate-600'],
        ].map(([name, status, tone]) => <div key={name} className={`rounded-xl border p-3 ${tone}`}><div className="text-sm font-bold">{name}</div><div className="mt-1 text-xs">{status}</div></div>)}</div>
        <div className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-500"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />Ҷустуҷӯи каталоги оммавӣ тавассути MCP-и ройгон кор мекунад. WB шумораи дақиқи фурӯши мағозаҳои рақибро дар ин манбаъ намедиҳад; барои ҳамин отзыв, рейтинг ва ҷойи натиҷаи WB ҳамчун нишондоди талабот нишон дода мешаванд.</div>
      </article>
    </section>
  );
};
