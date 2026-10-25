import React, { useEffect, useState } from 'react';
import { AlertCircle, TrendingUp, RefreshCw } from 'lucide-react';
import { api } from '../services/api';

type Scope = 'daily' | 'weekly' | 'annually';
type Trend = Awaited<ReturnType<typeof api.getSalesTrend>>;

const money = (value: number) => `${value.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} ₽`;

export const SalesTrendChart: React.FC = () => {
  const [scope, setScope] = useState<Scope>('annually');
  const [data, setData] = useState<Trend | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(''); setHoverIndex(null);
    api.getSalesTrend(scope).then(result => { if (!cancelled) setData(result); })
      .catch((e: any) => { if (!cancelled) setError(e.message || 'Ҳисоботи фурӯш дастрас нест.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [scope, refresh]);

  const points = data?.points || [];
  const maxValue = Math.max(1, ...points.map(point => point.value));
  const width = 1000, height = 330, left = 20, right = 70, top = 20, bottom = 42;
  const plotWidth = width - left - right, plotHeight = height - top - bottom;
  const coords = points.map((point, index) => ({
    x: left + (points.length <= 1 ? plotWidth / 2 : index / (points.length - 1) * plotWidth),
    y: top + (1 - point.value / maxValue) * plotHeight,
    point,
  }));
  const line = coords.map((point, index) => `${index ? 'L' : 'M'} ${point.x} ${point.y}`).join(' ');
  const area = coords.length ? `${line} L ${coords[coords.length - 1].x} ${top + plotHeight} L ${coords[0].x} ${top + plotHeight} Z` : '';
  const selected = hoverIndex === null ? null : coords[hoverIndex];
  const percent = data?.change_pct;
  const axisValues = [0, .25, .5, .75, 1];

  return <section className="app-chart-panel overflow-hidden rounded-3xl border border-white/[.06] bg-surface-card p-5 text-slate-100 shadow-sm sm:p-7">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
      <div>
        <p className="text-sm font-medium text-slate-400">Гардиши фурӯш</p>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-3xl font-black tracking-tight text-white">{loading ? '…' : money(data?.total || 0)}</h2>
          {!loading && percent !== null && percent !== undefined && <span className={`text-sm font-bold ${percent >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{percent >= 0 ? '↗' : '↘'} {Math.abs(percent)}%</span>}
          {!loading && percent !== null && percent !== undefined && <span className="text-xs uppercase tracking-wider text-slate-400">дар муқоиса бо давраи пеш</span>}
        </div>
        {!loading && data?.previous_total ? <p className="mt-1 text-xs text-slate-500">Давраи муқоисавӣ: {money(data.previous_total)}</p> : null}
      </div>
      <div className="flex shrink-0 rounded-2xl bg-surface-inset p-1">
        {([['daily', 'Рӯзона'], ['weekly', 'Ҳафтаина'], ['annually', 'Солона']] as const).map(([id, label]) => <button key={id} onClick={() => setScope(id)} className={`rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${scope === id ? 'bg-emerald-500 text-slate-950 shadow-sm' : 'text-slate-400 hover:text-white'}`}>{label}</button>)}
        <button onClick={() => setRefresh(value => value + 1)} disabled={loading} aria-label="Нав кардани график" className="ml-1 rounded-xl p-2 text-slate-400 hover:bg-white/10 disabled:opacity-40"><RefreshCw size={15} className={loading ? 'animate-spin' : ''} /></button>
      </div>
    </div>

    {error && <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
    {!error && !loading && !data?.has_data && <div className="mt-5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><AlertCircle size={17} className="mt-0.5 shrink-0" />{data?.notice || 'Барои ҳисоботи фурӯш токени WB бо ҳуқуқи «Финансы» илова кунед.'}</div>}

    {data?.has_data && <div className="relative mt-4">
      <svg viewBox={`0 0 ${width} ${height}`} className={`h-[250px] w-full overflow-visible sm:h-[320px] ${loading ? 'opacity-50' : ''}`} role="img" aria-label="Графики гардиши фурӯш аз ҳисоботи Wildberries">
        <defs><linearGradient id="sales-area-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#22c55e" stopOpacity=".25" /><stop offset="100%" stopColor="#22c55e" stopOpacity="0" /></linearGradient></defs>
        {axisValues.map(ratio => { const y = top + ratio * plotHeight; return <g key={ratio}><line x1={left} x2={width - right + 8} y1={y} y2={y} stroke="#414256" strokeWidth="1" /><text x={width - right + 20} y={y + 5} fill="#9b9caf" fontSize="14">{money(maxValue * (1 - ratio))}</text></g>; })}
        {area && <path d={area} fill="url(#sales-area-fill)" />}
        {line && <path d={line} fill="none" stroke="#22c55e" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />}
        {selected && <><line x1={selected.x} x2={selected.x} y1={selected.y} y2={top + plotHeight} stroke="#22c55e" strokeWidth="2" /><circle cx={selected.x} cy={selected.y} r="7" fill="#22c55e" stroke="white" strokeWidth="3" /></>}
        {coords.map((point, index) => <rect key={point.point.key} x={point.x - Math.max(6, plotWidth / coords.length / 2)} y={top} width={Math.max(12, plotWidth / coords.length)} height={plotHeight} fill="transparent" onMouseEnter={() => setHoverIndex(index)} onFocus={() => setHoverIndex(index)} tabIndex={0} aria-label={`${point.point.label}: ${money(point.point.value)}`} />)}
        {coords.map((point, index) => (scope !== 'daily' || index % 5 === 0 || index === coords.length - 1) && <text key={`label-${point.point.key}`} x={point.x} y={height - 8} textAnchor="middle" fill="#a0a1b4" fontSize="13">{point.point.label}</text>)}
      </svg>
      {selected && <div className="pointer-events-none absolute top-1 rounded-xl bg-slate-950 px-3 py-2 text-xs text-white shadow-lg" style={{ left: `${Math.min(76, Math.max(2, selected.x / width * 100))}%` }}>
        <div className="text-white/70">{selected.point.label}</div><div className="font-bold">{money(selected.point.value)}</div><div className="text-white/60">Пеш: {money(selected.point.previous_value)}</div>
      </div>}
    </div>}
    <div className="mt-3 flex items-center gap-2 text-xs text-slate-400"><TrendingUp size={14} />{data?.notice || 'Манбаъ: ҳисоботи фурӯши Wildberries; маблағ гардиши умумӣ аст, на фоидаи соф.'}</div>
  </section>;
};
