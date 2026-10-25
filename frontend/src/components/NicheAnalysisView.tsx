import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Boxes, ChartNoAxesCombined, MessageSquareText, RefreshCw, Search, Sparkles, Star, Store, Truck } from 'lucide-react';
import { api, type WbNicheAnalysis, type WbNicheCategory, type WbReviewAnalysis } from '../services/api';

const rub = (value: number) => `${value.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} ₽`;

export const NicheAnalysisView: React.FC = () => {
  const [categories, setCategories] = useState<WbNicheCategory[]>([]);
  const [categoryRoot, setCategoryRoot] = useState('top');
  const [categoriesTruncated, setCategoriesTruncated] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [categorySearch, setCategorySearch] = useState('');
  const [pages, setPages] = useState(3);
  const [analysis, setAnalysis] = useState<WbNicheAnalysis | null>(null);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [reviewFor, setReviewFor] = useState<number | null>(null);
  const [reviewAnalysis, setReviewAnalysis] = useState<WbReviewAnalysis | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState('');

  const loadCategories = async (root = categoryRoot) => {
    setLoadingCategories(true);
    setError('');
    try {
      const response = await api.getWbNicheCategories(root);
      setCategories(response.categories || []);
      setCategoriesTruncated(Boolean(response.truncated));
      setCategoryRoot(root);
      setCategoryId((current) => response.categories?.some((category) => category.id === current)
        ? current
        : (response.categories?.find((category) => category.available)?.id || response.categories?.[0]?.id || ''));
    } catch (err: any) {
      setError(err?.message || 'Категорияҳои Wildberries бор нашуданд.');
    } finally {
      setLoadingCategories(false);
    }
  };

  useEffect(() => { void loadCategories(); }, []);

  const selectedCategory = categories.find((category) => category.id === categoryId);
  const visibleCategories = useMemo(() => categories.filter((category) => category.path.toLocaleLowerCase().includes(categorySearch.trim().toLocaleLowerCase())), [categories, categorySearch]);

  const runAnalysis = async () => {
    if (!selectedCategory) return;
    setAnalyzing(true);
    setError('');
    setReviewAnalysis(null);
    setReviewFor(null);
    try {
      setAnalysis(await api.analyzeWbNiche(selectedCategory, pages));
    } catch (err: any) {
      setError(err?.message || 'Таҳлили ниша иҷро нашуд.');
      setAnalysis(null);
    } finally {
      setAnalyzing(false);
    }
  };

  const runReviewAnalysis = async (nmId: number) => {
    setReviewFor(nmId);
    setReviewLoading(true);
    setReviewError('');
    setReviewAnalysis(null);
    try {
      setReviewAnalysis(await api.analyzeWbProductReviews(nmId));
    } catch (err: any) {
      setReviewError(err?.message || 'Отзывҳо бор нашуданд.');
    } finally {
      setReviewLoading(false);
    }
  };

  const metrics = analysis?.metrics;
  const summaryCards = [
    { label: 'Ҳаҷми бозор аз рӯи фурӯш', value: 'Дастрас нест', detail: 'WB фурӯши рақибонро дар каталоги кушода намедиҳад', Icon: ChartNoAxesCombined, tone: 'text-violet-700 bg-violet-100' },
    { label: 'Арзиши тахминии остаток', value: metrics ? rub(metrics.stock_value_estimate) : '—', detail: `${metrics?.in_stock_products ?? 0} моли дорои остаток дар намуна`, Icon: Boxes, tone: 'text-blue-700 bg-blue-100' },
    { label: 'Фурӯшандагони алоҳида', value: metrics ? metrics.active_sellers_sampled.toLocaleString('ru-RU') : '—', detail: 'Фурӯшандагони муайяншуда дар намуна', Icon: Store, tone: 'text-emerald-700 bg-emerald-100' },
    { label: 'Молҳои дорои остаток', value: metrics ? `${metrics.in_stock_percent}%` : '—', detail: 'Нишондоди дастрасии мол, на ҳиссаи фурӯш', Icon: Truck, tone: 'text-amber-700 bg-amber-100' },
    { label: 'Нархи миёна', value: metrics ? rub(metrics.average_price) : '—', detail: `${metrics?.catalog_products_sampled ?? 0} мол таҳлил шуд`, Icon: ChartNoAxesCombined, tone: 'text-indigo-700 bg-indigo-100' },
    { label: 'Рейтинги миёна', value: metrics ? (metrics.average_rating ? metrics.average_rating.toFixed(2) : '—') : '—', detail: `Миёнаи отзыв: ${metrics?.average_reviews.toLocaleString('ru-RU') ?? '—'}`, Icon: Star, tone: 'text-orange-700 bg-orange-100' },
  ];

  return (
    <section className="space-y-5">
      <div className="app-gradient-hero rounded-3xl p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <span className="rounded-2xl bg-white/15 p-3"><Sparkles className="h-7 w-7" /></span>
            <div>
              <div className="text-xs font-bold uppercase tracking-[.16em] text-violet-200">Wildberries · live catalog</div>
              <h2 className="mt-1 text-2xl font-extrabold">Таҳлили ниша</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-white/75">Категорияро интихоб кунед: барнома молҳо, рақибон, нарх, остаток ва отзывҳоро ҷамъ карда таҳлил мекунад.</p>
            </div>
          </div>
          <button type="button" onClick={() => void loadCategories(categoryRoot)} disabled={loadingCategories} className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold hover:bg-white/20 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loadingCategories ? 'animate-spin' : ''}`} />Нав кардани категорияҳо</button>
        </div>
      </div>

      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex items-center gap-2"><Search className="h-5 w-5 text-violet-600" /><h3 className="font-bold text-slate-900">Интихоби категорияи WB</h3></div>
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_140px_auto]">
          <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={categorySearch} onChange={(event) => setCategorySearch(event.target.value)} placeholder="Категорияро ҷустуҷӯ кунед: орехи, косметика..." className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-800 outline-none focus:border-violet-400" /></div>
          <select value={pages} onChange={(event) => setPages(Number(event.target.value))} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800"><option value={1}>1 саҳифа (то 100 мол)</option><option value={3}>3 саҳифа (то 300 мол)</option><option value={5}>5 саҳифа (то 500 мол)</option></select>
          <button type="button" onClick={() => void runAnalysis()} disabled={!selectedCategory?.available || analyzing || loadingCategories} className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"><Sparkles className={`h-4 w-4 ${analyzing ? 'animate-pulse' : ''}`} />{analyzing ? 'Таҳлил шуда истодааст…' : 'Таҳлил кардани ниша'}</button>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} disabled={loadingCategories} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800">
            {visibleCategories.length === 0 && <option value="">Дар ин бахш категория ёфт нашуд</option>}
            {visibleCategories.map((category) => <option key={category.id} value={category.id}>{category.path}</option>)}
          </select>
          <div className="flex items-center gap-2">
            {visibleCategories.length === 0 && categorySearch.trim() ? <button type="button" onClick={() => setCategorySearch('')} className="shrink-0 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-xs font-semibold text-violet-800 hover:bg-violet-100">Тоза кардани ҷустуҷӯ</button> : null}
            {selectedCategory?.children_count ? <button type="button" onClick={() => void loadCategories(selectedCategory.url || selectedCategory.name)} disabled={loadingCategories} className="shrink-0 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-xs font-semibold text-violet-800 hover:bg-violet-100">Кушодани бахш ({selectedCategory.children_count})</button> : categoryRoot !== 'top' ? <button type="button" onClick={() => void loadCategories('top')} disabled={loadingCategories} className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Ҳамаи категорияҳо</button> : null}
            <p className="text-xs leading-5 text-slate-500">{categoriesTruncated ? 'Рӯйхат калон аст — бахшҳоро кушоед, то ба зеркатегорияи дилхоҳ расед.' : 'Категорияҳои бе фиди кушода барои таҳлили маҳсулот дастрас нестанд.'}</p>
          </div>
        </div>
      </article>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}

      {analysis && metrics && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {summaryCards.map(({ label, value, detail, Icon, tone }) => <article key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"><div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-500">{label}</span><span className={`rounded-xl p-2 ${tone}`}><Icon className="h-4 w-4" /></span></div><div className="mt-3 text-xl font-extrabold text-slate-900">{value}</div><div className="mt-1 text-xs text-slate-500">{detail}</div></article>)}
        </div>

        <div className="grid gap-4 xl:grid-cols-3">
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold text-slate-900">Ҳолати бозор: {analysis.category}</h3><p className="mt-1 text-xs text-slate-500">Намуна аз {analysis.sample_count} мол · ҷобаҷогузорӣ аз рӯи маъмулӣ дар WB</p></div><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">{metrics.unique_brands_sampled} бренд</span></div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-slate-50 p-3"><div className="text-xs text-slate-500">Ҳиссаи молҳои бо остаток</div><div className="mt-2 text-lg font-bold text-slate-900">{metrics.in_stock_percent}%</div><div className="mt-2 h-2 rounded-full bg-slate-200"><div className="h-2 rounded-full bg-emerald-500" style={{ width: `${metrics.in_stock_percent}%` }} /></div></div>
              <div className="rounded-xl bg-slate-50 p-3"><div className="text-xs text-slate-500">Молҳои дорои фурӯш</div><div className="mt-2 text-lg font-bold text-slate-900">{metrics.products_with_sales_percent === null ? 'Маълумот нест' : `${metrics.products_with_sales_percent}%`}</div><div className="mt-1 text-[11px] text-slate-500">Аз API-и кушода рақами фурӯш намеояд</div></div>
              <div className="rounded-xl bg-slate-50 p-3"><div className="text-xs text-slate-500">Рақобат дар намуна</div><div className="mt-2 text-lg font-bold text-slate-900">{metrics.active_sellers_sampled} фурӯшанда</div><div className="mt-1 text-[11px] text-slate-500">{metrics.catalog_products_sampled} мол аз {analysis.sample_pages} саҳифа</div></div>
            </div>
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{analysis.notice}</div>
          </article>
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="font-bold text-slate-900">Брендҳои бисёрнамоён</h3><p className="mt-1 text-xs text-slate-500">Шумори молҳо дар намуна</p>
            {analysis.top_brands.length ? <div className="mt-4 space-y-3">{analysis.top_brands.slice(0, 7).map((brand) => <div key={brand.name}><div className="mb-1 flex justify-between gap-2 text-xs"><span className="truncate font-medium text-slate-700">{brand.name}</span><span className="text-slate-500">{brand.products}</span></div><div className="h-1.5 rounded-full bg-slate-100"><div className="h-full rounded-full bg-violet-500" style={{ width: `${Math.max(5, 100 * brand.products / Math.max(analysis.top_brands[0].products, 1))}%` }} /></div></div>)}</div> : <div className="mt-4 text-sm text-slate-500">Дар натиҷа номи бренд нест.</div>}
          </article>
        </div>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-bold text-slate-900">Маҳсулоти ниша ва рақибон</h3><p className="mt-1 text-xs text-slate-500">Карточка интихоб кунед, то намунаи отзывҳояш таҳлил шавад.</p></div><span className="text-xs text-slate-500">Арзиши захира дар ҷамъбаст бо нарх × остаток ҳисоб шудааст</span></div>
          {analysis.products.length === 0 ? <div className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500">Дар фиди ин категория маҳсулот ёфт нашуд.</div> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{analysis.products.slice(0, 90).map((product, index) => <article key={product.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="flex gap-3 p-3"><a href={product.url} target="_blank" rel="noreferrer" className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-100">{product.image && <img src={product.image} alt={product.name} loading="lazy" className="h-full w-full object-contain" />}<span className="absolute left-1 top-1 rounded bg-slate-900/80 px-1.5 py-0.5 text-[9px] font-bold text-white">#{index + 1}</span></a><div className="min-w-0 flex-1"><a href={product.url} target="_blank" rel="noreferrer" className="line-clamp-2 text-xs font-bold text-slate-900 hover:text-violet-700">{product.name}</a><div className="mt-1 truncate text-[10px] text-slate-500">{product.brand || product.seller || `WB #${product.id}`}</div><div className="mt-2 flex items-center justify-between"><b className="text-sm text-slate-900">{rub(product.price)}</b><span className="text-[10px] font-bold text-amber-700">★ {product.rating || '—'}</span></div><div className="mt-1 flex justify-between text-[10px] text-slate-500"><span>{product.reviews.toLocaleString('ru-RU')} отзыв</span><span>Остаток: {product.stock.toLocaleString('ru-RU')}</span></div></div></div>
            <button type="button" onClick={() => void runReviewAnalysis(product.id)} className="flex w-full items-center justify-center gap-2 border-t border-slate-100 bg-slate-50 px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-50"><MessageSquareText className="h-3.5 w-3.5" />Таҳлили отзывҳо</button>
          </article>)}</div>}
        </article>
      </>}

      {(reviewLoading || reviewError || reviewAnalysis) && <article className="rounded-2xl border border-violet-200 bg-white p-5 shadow-xs">
        <div className="flex items-start justify-between gap-3"><div><h3 className="font-bold text-slate-900">Таҳлили отзывҳо · WB #{reviewFor}</h3><p className="mt-1 text-xs text-slate-500">То 100 отзыви дастрас, гурӯҳбандӣ аз рӯи рейтинг ва калимаҳои шикоят.</p></div><button type="button" onClick={() => { setReviewFor(null); setReviewAnalysis(null); setReviewError(''); }} className="text-xs text-slate-500 hover:text-slate-900">Пӯшидан</button></div>
        {reviewLoading && <div className="flex items-center gap-2 py-8 text-sm text-slate-500"><RefreshCw className="h-4 w-4 animate-spin" />Отзывҳо гирифта ва ҷамъбаст мешаванд…</div>}
        {reviewError && <div className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{reviewError}</div>}
        {reviewAnalysis && <><div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-emerald-50 p-3 text-sm"><div className="text-xs text-emerald-800">Мусбат · 4–5★</div><b className="mt-1 block text-lg text-emerald-900">{reviewAnalysis.positive_percent}% ({reviewAnalysis.positive})</b></div><div className="rounded-xl bg-amber-50 p-3 text-sm"><div className="text-xs text-amber-800">Миёна · 3★</div><b className="mt-1 block text-lg text-amber-900">{reviewAnalysis.neutral}</b></div><div className="rounded-xl bg-rose-50 p-3 text-sm"><div className="text-xs text-rose-800">Манфӣ · 1–2★</div><b className="mt-1 block text-lg text-rose-900">{reviewAnalysis.negative_percent}% ({reviewAnalysis.negative})</b></div></div>
          <div className="mt-4 grid gap-4 md:grid-cols-2"><div><h4 className="text-sm font-bold text-slate-800">Шикоятҳои такроршаванда</h4>{reviewAnalysis.complaint_themes.length ? <div className="mt-2 flex flex-wrap gap-2">{reviewAnalysis.complaint_themes.map((theme) => <span key={theme.name} className="rounded-full bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-800">{theme.name} · {theme.count}</span>)}</div> : <p className="mt-2 text-xs text-slate-500">Дар намунаи отзывҳои пастбаҳо мавзӯи шикояти маъмул ёфт нашуд.</p>}</div><p className="text-xs leading-5 text-slate-500">{reviewAnalysis.notice} Таҳлили матн бо калимаҳои калидӣ аст; ин модели забонии ИИ нест. Тақсимоти рейтинг аз намунаи отзывҳо ҳисоб мешавад, на тамоми таърихи ҳар отзыв.</p></div>
          {reviewAnalysis.reviews.length > 0 && <details className="mt-4"><summary className="cursor-pointer text-xs font-semibold text-violet-700">Намоиши намунаи отзывҳо ({reviewAnalysis.sample_count})</summary><div className="mt-2 max-h-64 space-y-2 overflow-y-auto">{reviewAnalysis.reviews.slice(0, 20).map((review, index) => <div key={`${review.date}-${index}`} className="rounded-lg border border-slate-100 p-3"><div className="text-xs font-bold text-amber-700">★ {review.rating} {review.date && <span className="font-normal text-slate-400">· {review.date}</span>}</div>{review.text && <p className="mt-1 text-xs text-slate-700">{review.text}</p>}{review.cons && <p className="mt-1 text-xs text-rose-700">Минус: {review.cons}</p>}</div>)}</div></details>}</>}
      </article>}
    </section>
  );
};
