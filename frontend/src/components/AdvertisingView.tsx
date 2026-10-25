import React, { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, BarChart3, Check, CircleDollarSign, Clock3, Megaphone, RefreshCw, Save, ShieldCheck, Sparkles } from 'lucide-react';
import { api, type AdvertisingCampaign, type AdvertisingCampaignCounts, type AdvertisingDailyStats, type AdvertisingRun, type AdvertisingSettings } from '../services/api';

const DEFAULT_SETTINGS: AdvertisingSettings = { strategy: 'economy', only_reduce: true, max_items_per_run: 5, max_bid_kopecks: 100000, min_change_kopecks: 100 };
const rub = (kopecks: number | null | undefined) => kopecks == null ? '—' : `${(kopecks / 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽`;
const money = (amount: number) => `${amount.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ₽`;

export const AdvertisingView: React.FC = () => {
  const [settings, setSettings] = useState<AdvertisingSettings>(DEFAULT_SETTINGS);
  const [campaigns, setCampaigns] = useState<AdvertisingCampaign[]>([]);
  const [campaignCounts, setCampaignCounts] = useState<AdvertisingCampaignCounts | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [run, setRun] = useState<AdvertisingRun | null>(null);
  const [report, setReport] = useState<(AdvertisingRun & { created_at: number })[]>([]);
  const [stats, setStats] = useState<{ campaign_id: number; views: number; clicks: number; orders: number; spend: number; sum_price: number; add_to_cart: number }[]>([]);
  const [dailyStats, setDailyStats] = useState<AdvertisingDailyStats[]>([]);
  const [statsDays, setStatsDays] = useState(7);
  const [tokenInput, setTokenInput] = useState('');
  const [tokenStatus, setTokenStatus] = useState<{ has_promotion_token: boolean; promotion_token_masked: string; has_marketplace_token: boolean; token_type: string; promotion_scope: boolean; read_only: boolean; expired: boolean }>({ has_promotion_token: false, promotion_token_masked: '', has_marketplace_token: false, token_type: 'номаълум', promotion_scope: false, read_only: false, expired: false });
  const [tokenSaving, setTokenSaving] = useState(false);
  const [limitRub, setLimitRub] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = useCallback(async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      const [settingsResult, tokenResult] = await Promise.all([api.getAdvertisingSettings(), api.getAdvertisingTokenStatus()]);
      setSettings(settingsResult);
      setTokenStatus(tokenResult);
      const [campaignsResult, reportResult, countsResult] = await Promise.allSettled([
        api.getAdvertisingCampaigns(), api.getAdvertisingReport(7), api.getAdvertisingCampaignCounts(),
      ]);
      if (campaignsResult.status === 'fulfilled') {
        const campaignRows = campaignsResult.value.campaigns || [];
        setCampaigns(campaignRows);
        setSelected(current => current.filter(id => campaignRows.some(campaign => campaign.id === id)));
        try {
          const statsResult = await api.getAdvertisingStats(statsDays, campaignRows.map(campaign => campaign.id));
          setStats(statsResult.campaigns || []);
          setDailyStats(statsResult.daily || []);
        } catch { setStats([]); setDailyStats([]); }
      } else {
        setCampaigns([]);
        setStats([]);
        setDailyStats([]);
        setError(campaignsResult.reason?.message || 'Маъракаҳои реклама гирифта нашуданд');
      }
      setReport(reportResult.status === 'fulfilled' ? reportResult.value.actions || [] : []);
      setCampaignCounts(countsResult.status === 'fulfilled' ? countsResult.value : null);
    } catch (err: any) { setError(err.message || 'Маълумоти реклама дастрас нест'); }
    finally { setBusy(false); }
  }, [statsDays]);

  useEffect(() => { void refresh(); }, [refresh]);

  const saveSettings = async () => {
    setSaving(true); setError(''); setNotice('');
    try { setSettings(await api.saveAdvertisingSettings(settings)); setNotice('Танзимот сабт шуд.'); }
    catch (err: any) { setError(err.message || 'Танзимот сабт нашуд'); }
    finally { setSaving(false); }
  };

  const savePromotionToken = async () => {
    if (!tokenInput.trim()) { setError('Токени WB API-ро ворид кунед.'); return; }
    setTokenSaving(true); setError(''); setNotice('');
    try {
      await api.saveAdvertisingToken(tokenInput.trim());
      setTokenStatus(await api.getAdvertisingTokenStatus());
      setTokenInput('');
      setNotice('Токени реклама сабт шуд. Маъракаҳоро нав кунед.');
      await refresh();
    } catch (err: any) { setError(err.message || 'Токени реклама сабт нашуд'); }
    finally { setTokenSaving(false); }
  };

  const runAnalysis = async (apply: boolean) => {
    if (apply && !window.confirm('Бидҳои камшаванда ба кабинети Wildberries фиристода мешаванд. Идома медиҳед?')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await api.runAdvertising(apply, selected);
      setRun(result);
      const [history, freshStats] = await Promise.all([api.getAdvertisingReport(7), api.getAdvertisingStats(statsDays, selected)]);
      setReport(history.actions || []);
      setStats(freshStats.campaigns || []);
      setDailyStats(freshStats.daily || []);
      setNotice(apply ? 'Дархости тағйири бид ба Wildberries фиристода шуд.' : 'Ҳисоб танҳо санҷишӣ буд; ягон бид иваз нашуд.');
    } catch (err: any) { setError(err.message || 'Таҳлили реклама иҷро нашуд'); }
    finally { setBusy(false); }
  };

  const setLimit = async (enabled: boolean) => {
    if (!selected.length) { setError('Аввал як ё чанд маъракаро интихоб кунед.'); return; }
    const amount = Number(limitRub);
    if (enabled && (!Number.isFinite(amount) || amount <= 0)) { setError('Маблағи мусбати лимити рӯзонаро ворид кунед.'); return; }
    const action = enabled ? `лимити ${amount} ₽-ро барои ${selected.length} маърака фаъол` : `лимити рӯзонаро барои ${selected.length} маърака хомӯш`;
    if (!window.confirm(`Дар кабинети WB ${action} мекунед?`)) return;
    setBusy(true); setError(''); setNotice('');
    try { await api.setAdvertisingDailyLimits(selected, enabled, enabled ? amount : undefined); setNotice(enabled ? 'Лимити рӯзона фаъол шуд.' : 'Лимити рӯзона хомӯш шуд.'); }
    catch (err: any) { setError(err.message || 'Лимити рӯзона тағйир дода нашуд'); }
    finally { setBusy(false); }
  };

  const toggle = (id: number) => setSelected(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
  const totals = stats.reduce((total, row) => ({
    views: total.views + row.views, clicks: total.clicks + row.clicks, add_to_cart: total.add_to_cart + row.add_to_cart,
    orders: total.orders + row.orders, spend: total.spend + row.spend, sum_price: total.sum_price + row.sum_price,
  }), { views: 0, clicks: 0, add_to_cart: 0, orders: 0, spend: 0, sum_price: 0 });
  const campaignById = new Map(campaigns.map(campaign => [campaign.id, campaign]));
  const spendPeak = Math.max(1, ...dailyStats.map(row => row.spend));
  const revenuePeak = Math.max(1, ...dailyStats.map(row => row.sum_price));
  return <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3"><span className="rounded-xl bg-violet-100 p-3 text-violet-700"><Megaphone size={22}/></span><div><h2 className="text-lg font-bold text-slate-900">Идоракунии рекламаи Wildberries</h2><p className="mt-1 text-sm text-slate-500">Маъракаҳоро бинед, тавсияи WB-ро санҷед ва бидро идора кунед.</p></div></div>
        <button type="button" onClick={() => void refresh()} disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={16} className={busy ? 'animate-spin' : ''}/>Нав кардан</button>
      </div>
      <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900"><ShieldCheck size={17} className="mt-0.5 shrink-0"/>Ҳолати пешфарз танҳо санҷишӣ аст. Ҳар татбиқи воқеӣ тасдиқи алоҳида мепурсад; бо танзими пешфарз танҳо бидҳои пасттар иҷозатанд.</div>
    </section>

    {campaignCounts && <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {[
        { status: null, name: 'Ҳамаи маъракаҳо', count: campaignCounts.all, tone: 'text-slate-900 bg-slate-100' },
        { status: 9, name: 'Фаъол', count: campaignCounts.by_status.find(row => row.status === 9)?.count || 0, tone: 'text-emerald-800 bg-emerald-50' },
        { status: 11, name: 'Таваққуф', count: campaignCounts.by_status.find(row => row.status === 11)?.count || 0, tone: 'text-amber-800 bg-amber-50' },
        { status: 4, name: 'Барои оғоз тайёр', count: campaignCounts.by_status.find(row => row.status === 4)?.count || 0, tone: 'text-blue-800 bg-blue-50' },
        { status: 7, name: 'Анҷомёфта', count: campaignCounts.by_status.find(row => row.status === 7)?.count || 0, tone: 'text-violet-800 bg-violet-50' },
      ].map(item => <article key={item.status ?? 'all'} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="text-xs font-medium text-slate-500">{item.name}</div><div className={`mt-2 inline-flex min-w-10 justify-center rounded-lg px-2.5 py-1 text-lg font-extrabold ${item.tone}`}>{item.count}</div></article>)}
    </section>}

    <section className="rounded-2xl border border-violet-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div><h3 className="font-bold text-slate-900">Токени алоҳида барои реклама</h3><p className="mt-1 max-w-3xl text-xs leading-5 text-slate-600">Дар кабинети WB: «Интеграции по API» → «Создать токен» → навъи <b>Personal</b>, категорияи «Продвижение» ва сатҳи <b>Read/Write</b>-ро интихоб кунед. Токени Base метавонад ҳатто бо нишонаи Promotion аз ҷониби WB барои ин API рад шавад. Токен танҳо барои мағозаи ҳозира нигоҳ дошта мешавад.</p>
          <a className="mt-1 inline-block text-xs font-semibold text-violet-700 underline" href="https://seller.wildberries.ru/instructions/ru/ru/material/how-to-create-update-or-delete-a-wb-api-token" target="_blank" rel="noreferrer">Роҳнамои расмии сохтани токени WB</a>
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${tokenStatus.has_promotion_token ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{tokenStatus.has_promotion_token ? `Токени ҷудогона ${tokenStatus.promotion_token_masked} · ${tokenStatus.token_type}` : `Ҳоло токени мағоза истифода мешавад · ${tokenStatus.token_type}`}</span>
      </div>
      <p className="mt-2 text-xs text-slate-500">Санҷиши даъвоҳои токен: Promotion {tokenStatus.promotion_scope ? 'ҳаст' : 'нест'} · танҳо хондан {tokenStatus.read_only ? 'ҳа' : 'не'} · муҳлат {tokenStatus.expired ? 'гузаштааст' : 'фаъол'}.</p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row"><input type="password" autoComplete="new-password" value={tokenInput} onChange={event => setTokenInput(event.target.value)} placeholder="WB API token бо дастрасии «Продвижение»" className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm"/><button type="button" onClick={() => void savePromotionToken()} disabled={tokenSaving || !tokenInput.trim()} className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-700 disabled:opacity-50">{tokenSaving ? 'Сабт...' : 'Сабт кардани токен'}</button></div>
    </section>

    <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-3"><div><h3 className="font-bold text-slate-900">Маъракаҳои фаъол</h3><p className="mt-1 text-xs text-slate-500">Интихоб накунед — ҳамаи маъракаҳои фаъол истифода мешаванд.</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">{campaigns.length}</span></div>
        {error && <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertTriangle size={17} className="mt-0.5 shrink-0"/>{error}</div>}
        {notice && <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><Check size={17}/>{notice}</div>}
        {!campaigns.length && !busy ? <div className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500">Маъракаи фаъол ёфт нашуд. Токени WB бояд дастрасии реклама дошта бошад.</div> : <div className="space-y-2">{campaigns.map(campaign => <label key={campaign.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${selected.includes(campaign.id) ? 'border-violet-300 bg-violet-50' : 'border-slate-200 hover:bg-slate-50'}`}>
          <input type="checkbox" checked={selected.includes(campaign.id)} onChange={() => toggle(campaign.id)} className="h-4 w-4 accent-violet-600"/>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-800">{campaign.name}</span><span className="text-xs text-slate-500">ID {campaign.id} · {campaign.products_count} мол · {campaign.bid_type || 'bid'}</span></span>
          <span className="text-xs text-slate-500">{campaign.placements.length} ҷойгиркунӣ</span>
        </label>)}</div>}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => void runAnalysis(false)} disabled={busy || !campaigns.length} className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-700 disabled:opacity-50"><Sparkles size={16}/>Ҳисоб кардани тавсия</button>
          <button type="button" onClick={() => void runAnalysis(true)} disabled={busy || !campaigns.length} className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50"><Activity size={16}/>Татбиқи бидҳо дар WB</button>
        </div>
      </section>

      <section className="space-y-5">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="font-bold text-slate-900">Стратегия ва маҳдудият</h3>
          <label className="mt-4 block text-xs font-medium text-slate-600">Стратегия<select value={settings.strategy} onChange={event => setSettings({ ...settings, strategy: event.target.value as AdvertisingSettings['strategy'] })} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"><option value="economy">Иқтисодӣ · competitiveBid</option><option value="max_impressions">Намоиши бештар · leadersBid</option><option value="top3">TOP‑3 тахминӣ · top2/leaders</option></select></label>
          <label className="mt-3 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={settings.only_reduce} onChange={event => setSettings({ ...settings, only_reduce: event.target.checked })} className="accent-violet-600"/>Танҳо кам кардани бид</label>
          <label className="mt-3 block text-xs font-medium text-slate-600">Мол барои як давр<input type="number" min="1" max="20" value={settings.max_items_per_run} onChange={event => setSettings({ ...settings, max_items_per_run: Number(event.target.value) })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"/></label>
          <label className="mt-3 block text-xs font-medium text-slate-600">Ҳадди аксари бид (₽)<input type="number" min="1" value={settings.max_bid_kopecks / 100} onChange={event => setSettings({ ...settings, max_bid_kopecks: Math.round(Number(event.target.value) * 100) })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"/></label>
          <label className="mt-3 block text-xs font-medium text-slate-600">Тағйироти ҳадди ақал (₽)<input type="number" min="0.01" step="0.01" value={settings.min_change_kopecks / 100} onChange={event => setSettings({ ...settings, min_change_kopecks: Math.max(1, Math.round(Number(event.target.value) * 100)) })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"/></label>
          <button type="button" onClick={() => void saveSettings()} disabled={saving} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Save size={15}/>{saving ? 'Сабт...' : 'Сабти танзимот'}</button>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2"><CircleDollarSign size={18} className="text-emerald-600"/><h3 className="font-bold text-slate-900">Лимити рӯзонаи CPC</h3></div>
          <p className="mt-2 text-xs leading-5 text-slate-500">Лимити интихобшуда ба кабинети WB фиристода мешавад.</p>
          <input type="number" min="1" value={limitRub} onChange={event => setLimitRub(event.target.value)} placeholder="Маблағ бо ₽" className="mt-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"/>
          <button type="button" disabled={busy} onClick={() => void setLimit(true)} className="mt-2 w-full rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">Фаъол кардани лимит</button>
          <button type="button" disabled={busy} onClick={() => void setLimit(false)} className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Хомӯш кардани лимит</button>
        </article>
      </section>
    </div>

    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><div className="flex items-center gap-2"><BarChart3 size={19} className="text-violet-600"/><h3 className="font-bold text-slate-900">Таҳлили самаранокии реклама</h3></div><p className="mt-1 text-xs text-slate-500">Нишондиҳандаҳои воқеӣ аз омори WB ва бо интихоби маъракаҳо нав мешаванд.</p></div>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-600">Давра<select value={statsDays} onChange={event => setStatsDays(Number(event.target.value))} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"><option value={7}>7 рӯзи охир</option><option value={14}>14 рӯзи охир</option><option value={30}>30 рӯзи охир</option></select></label>
      </div>
      {stats.length ? <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: 'Намоиш', value: totals.views.toLocaleString('ru-RU'), note: 'Ҳамаи нишондиҳандаҳо аз WB' },
            { label: 'Клик', value: totals.clicks.toLocaleString('ru-RU'), note: `CTR ${totals.views ? (totals.clicks / totals.views * 100).toFixed(2) : '0.00'}%` },
            { label: 'Ба сабад', value: totals.add_to_cart.toLocaleString('ru-RU'), note: `${totals.clicks ? (totals.add_to_cart / totals.clicks * 100).toFixed(2) : '0.00'}% аз клик` },
            { label: 'Фармоиш', value: totals.orders.toLocaleString('ru-RU'), note: `${totals.clicks ? (totals.orders / totals.clicks * 100).toFixed(2) : '0.00'}% аз клик` },
            { label: 'Маблағи фармоиш', value: money(totals.sum_price), note: 'Фармоишҳои дар омори реклама' },
            { label: 'Хароҷот', value: money(totals.spend), note: `CPC ${money(totals.clicks ? totals.spend / totals.clicks : 0)}` },
            { label: 'DRR', value: `${totals.sum_price ? (totals.spend / totals.sum_price * 100).toFixed(2) : '0.00'}%`, note: 'Хароҷот ÷ маблағи фармоиш' },
            { label: 'Арзиши фармоиш', value: money(totals.orders ? totals.spend / totals.orders : 0), note: 'Хароҷот ÷ фармоиш' },
          ].map(metric => <article key={metric.label} className="rounded-xl border border-slate-100 bg-slate-50 p-4"><div className="text-xs font-medium text-slate-500">{metric.label}</div><div className="mt-1 text-xl font-extrabold text-slate-900">{metric.value}</div><div className="mt-1 text-[11px] text-slate-500">{metric.note}</div></article>)}
        </div>

        {!!dailyStats.length && <article className="rounded-xl border border-slate-100 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h4 className="text-sm font-bold text-slate-800">Хароҷот ва фармоишҳо аз рӯи рӯз</h4><p className="mt-1 text-xs text-slate-500">Миқёс барои ҳар нишондиҳанда алоҳида.</p></div><div className="flex gap-4 text-xs text-slate-500"><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-violet-500"/>Хароҷот</span><span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-emerald-500"/>Фармоиш</span></div></div>
          <div className="overflow-x-auto"><div className="flex h-40 min-w-[620px] items-end gap-1 border-b border-slate-200 px-1">{dailyStats.map((day, index) => <div key={day.date || index} title={`${day.date} · хароҷот ${money(day.spend)} · фармоиш ${money(day.sum_price)}`} className="flex h-full min-w-4 flex-1 items-end justify-center gap-0.5 pt-2"><div className="w-1/3 rounded-t bg-violet-500" style={{ height: `${Math.max(day.spend ? 4 : 0, day.spend / spendPeak * 100)}%` }}/><div className="w-1/3 rounded-t bg-emerald-500" style={{ height: `${Math.max(day.sum_price ? 4 : 0, day.sum_price / revenuePeak * 100)}%` }}/></div>)}</div><div className="mt-2 flex min-w-[620px] justify-between text-[10px] text-slate-400"><span>{dailyStats[0]?.date}</span><span>{dailyStats[Math.floor(dailyStats.length / 2)]?.date}</span><span>{dailyStats[dailyStats.length - 1]?.date}</span></div></div>
        </article>}

        <article className="overflow-hidden rounded-xl border border-slate-100">
          <div className="border-b border-slate-100 px-4 py-3"><h4 className="text-sm font-bold text-slate-800">Муқоисаи маъракаҳо</h4><p className="mt-1 text-xs text-slate-500">Кампанияҳое, ки барои ин давра дар омори WB маълумот доранд.</p></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-xs"><thead className="bg-slate-50 text-slate-500"><tr><th className="px-4 py-3">Маърака</th><th className="px-3 py-3 text-right">Намоиш</th><th className="px-3 py-3 text-right">CTR</th><th className="px-3 py-3 text-right">Ба сабад</th><th className="px-3 py-3 text-right">Фармоиш</th><th className="px-3 py-3 text-right">Даромади фармоиш</th><th className="px-3 py-3 text-right">Хароҷот</th><th className="px-4 py-3 text-right">DRR</th></tr></thead><tbody>{[...stats].sort((a, b) => b.spend - a.spend).map(row => {
            const campaign = campaignById.get(Number(row.campaign_id));
            const drr = row.sum_price ? row.spend / row.sum_price * 100 : 0;
            return <tr key={row.campaign_id} className="border-t border-slate-100"><td className="max-w-[260px] px-4 py-3"><span className="block truncate font-semibold text-slate-800">{campaign?.name || `Маъракаи #${row.campaign_id}`}</span><span className="text-[10px] text-slate-400">ID {row.campaign_id}</span></td><td className="px-3 py-3 text-right">{row.views.toLocaleString('ru-RU')}</td><td className="px-3 py-3 text-right">{row.views ? (row.clicks / row.views * 100).toFixed(2) : '0.00'}%</td><td className="px-3 py-3 text-right">{row.add_to_cart.toLocaleString('ru-RU')}</td><td className="px-3 py-3 text-right">{row.orders.toLocaleString('ru-RU')}</td><td className="px-3 py-3 text-right">{money(row.sum_price)}</td><td className="px-3 py-3 text-right">{money(row.spend)}</td><td className="px-4 py-3 text-right font-semibold">{drr.toFixed(2)}%</td></tr>;
          })}</tbody></table></div>
        </article>
        <p className="text-[11px] leading-5 text-slate-500">CTR = клик ÷ намоиш · DRR = хароҷоти реклама ÷ маблағи фармоишҳои дар омори WB сабтшуда. Маблағи фармоиш маънои пардохти ниҳоии тасдиқшуда надорад.</p>
      </> : <p className="rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500">Омори реклама барои давраи интихобшуда дастрас нест. Токени WB бояд ҳуқуқи реклама дошта бошад ва худи WB маълумотро баргардонад.</p>}
    </section>

    {run && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex items-center gap-2"><Activity size={18} className="text-violet-600"/><h3 className="font-bold text-slate-900">Натиҷаи охирин {run.dry_run ? '· санҷишӣ' : '· ба WB фиристода шуд'}</h3><span className="ml-auto text-xs text-slate-500">Санҷид: {run.checked} · тағйир: {run.changed} · гузашт: {run.skipped} · хато: {run.errors}</span></div>
      {run.items.length ? <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-xs"><thead className="bg-slate-50 text-slate-500"><tr><th className="p-3">Маърака</th><th className="p-3">Артикули WB</th><th className="p-3">Ҷойгиркунӣ</th><th className="p-3">Биди ҳозира</th><th className="p-3">Тавсия</th><th className="p-3">Натиҷа</th></tr></thead><tbody>{run.items.map((item, index) => <tr key={`${item.campaign_id}-${item.nm_id}-${item.placement}-${index}`} className="border-t border-slate-100"><td className="p-3">{item.campaign_name || `#${item.campaign_id}`}</td><td className="p-3">{item.nm_id}</td><td className="p-3">{item.placement}</td><td className="p-3">{rub(item.current_bid_kopecks)}</td><td className="p-3 font-semibold">{rub(item.target_bid_kopecks)}</td><td className="max-w-sm p-3 text-slate-600">{item.reason}</td></tr>)}</tbody></table></div> : <p className="text-sm text-slate-500">Моли мувофиқ барои санҷиш набуд.</p>}</section>}

    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-3 flex items-center gap-2"><Clock3 size={18} className="text-slate-500"/><h3 className="font-bold text-slate-900">Таърихи 7 рӯзи охир</h3></div>{report.length ? <div className="space-y-2">{report.map((entry, index) => <div key={`${entry.created_at}-${index}`} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600"><span className="font-semibold text-slate-800">{new Date(entry.created_at * 1000).toLocaleString('ru-RU')}</span><span>{entry.dry_run ? 'Санҷишӣ' : 'Реалӣ'}</span><span>Санҷид {entry.checked}, тағйир {entry.changed}, хато {entry.errors}</span></div>)}</div> : <p className="text-sm text-slate-500">Ҳоло таърихи амалҳо нест.</p>}</section>
  </div>;
};
