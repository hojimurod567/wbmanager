import React, { useEffect, useRef, useState } from 'react';
import { Download, ImagePlus, LoaderCircle, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import { api } from '../services/api';

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

export const ImageEnhancerView: React.FC = () => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [scale, setScale] = useState<2 | 4>(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [sourceDimensions, setSourceDimensions] = useState<{ width: number; height: number } | null>(null);
  const [optimized, setOptimized] = useState(false);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
  }, [resultUrl]);

  const chooseFile = (candidate?: File) => {
    if (!candidate) return;
    if (!candidate.type.startsWith('image/')) {
      setError('Файлро дар формати JPG, PNG ё WebP интихоб кунед.');
      return;
    }
    if (candidate.size > MAX_IMAGE_BYTES) {
      setError('Ҳаҷми акс бояд аз 25 МБ кам бошад.');
      return;
    }
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setResultUrl(null);
    setDimensions(null);
    setSourceDimensions(null);
    setOptimized(false);
    setError('');
    setFile(candidate);
  };

  const enhance = async () => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const result = await api.upscaleProductImage(file, scale);
      const url = URL.createObjectURL(result.blob);
      setResultUrl(url);
      setSourceDimensions({ width: result.originalWidth, height: result.originalHeight });
      setDimensions({ width: result.width, height: result.height });
      setOptimized(result.originalWidth !== result.processedWidth || result.originalHeight !== result.processedHeight);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Хатои номаълум ҳангоми беҳтар кардани акс.');
    } finally {
      setBusy(false);
    }
  };

  const onDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    chooseFile(event.dataTransfer.files[0]);
  };

  return <section className="space-y-5">
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 px-6 py-7 text-white shadow-lg sm:px-8">
      <div className="absolute -right-12 -top-20 h-64 w-64 rounded-full bg-violet-500/20 blur-3xl" />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-2xl">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-violet-200"><Sparkles size={13} /> FREE OPEN-SOURCE AI</div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Сифати аксро бо ИИ беҳтар кунед</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">Real-ESRGAN аксҳои молро равшан мекунад ва андозаи онҳоро 2 ё 4 маротиба зиёд мекунад. Коркарди акс дар сервери худи барнома иҷро мешавад.</p>
        </div>
        <div className="flex shrink-0 items-center gap-2 rounded-2xl border border-emerald-300/20 bg-emerald-300/10 px-4 py-3 text-xs font-medium text-emerald-100"><ShieldCheck size={17} /> Бепул · бе токени беруна</div>
      </div>
    </div>

    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_330px]">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-800">Пешнамоиши акс</h2>
          {file && <span className="max-w-[65%] truncate text-xs text-slate-500">{file.name}</span>}
        </div>
        {!file ? <div onDrop={onDrop} onDragOver={(event) => event.preventDefault()} onClick={() => inputRef.current?.click()} className="flex min-h-[360px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 text-center transition hover:border-violet-400 hover:bg-violet-50/40">
          <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-violet-100 text-violet-700"><ImagePlus size={25} /></div>
          <p className="font-semibold text-slate-800">Аксро ин ҷо гузоред</p>
          <p className="mt-1 text-xs text-slate-500">ё барои интихоб кардан пахш кунед · JPG, PNG, WebP · то 25 МБ</p>
          <button type="button" className="mt-5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white">Интихоби акс</button>
        </div> : <div className="grid min-h-[360px] gap-4 md:grid-cols-2">
          <div className="flex min-h-[300px] flex-col overflow-hidden rounded-xl bg-slate-50">
            <div className="border-b border-slate-200 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Асли акс</div>
            <div className="flex flex-1 items-center justify-center p-3"><img src={previewUrl ?? undefined} alt="Асли акс" className="max-h-[520px] max-w-full rounded-lg object-contain" /></div>
          </div>
          <div className="flex min-h-[300px] flex-col overflow-hidden rounded-xl bg-slate-50">
            <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500"><span>Натиҷаи ИИ</span>{dimensions && <span className="normal-case tracking-normal">{dimensions.width} × {dimensions.height}</span>}</div>
            <div className="flex flex-1 items-center justify-center p-3">
              {resultUrl ? <img src={resultUrl} alt="Акс баъди коркарди ИИ" className="max-h-[520px] max-w-full rounded-lg object-contain" /> : <div className="text-center text-slate-400"><ImagePlus size={27} className="mx-auto mb-2 opacity-60" /><span className="text-xs">Натиҷа баъди коркард ин ҷо пайдо мешавад</span></div>}
            </div>
          </div>
        </div>}
        {file && <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500">{(file.size / 1024 / 1024).toFixed(2)} МБ{sourceDimensions ? ` · асл ${sourceDimensions.width} × ${sourceDimensions.height} px` : ''}{dimensions ? ` · натиҷа ${dimensions.width} × ${dimensions.height} px` : ''}</p>
          <button type="button" onClick={() => inputRef.current?.click()} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Акси дигар</button>
        </div>}
        {optimized && <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">Барои коркарди устувор, андозаи акс пеш аз фиристодан ба модел мутобиқ карда шуд. Натиҷа аз рӯи андозаи намоишшуда ҳосил шудааст.</p>}
        <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => chooseFile(event.target.files?.[0])} />
      </div>

      <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">Танзими коркард</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">Real-ESRGAN x4plus · барои аксҳои воқеӣ</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          {([2, 4] as const).map((value) => <button key={value} type="button" onClick={() => setScale(value)} className={`rounded-xl border px-3 py-3 text-left transition ${scale === value ? 'border-violet-500 bg-violet-50 ring-2 ring-violet-100' : 'border-slate-200 hover:border-slate-300'}`}>
            <span className="block text-lg font-bold text-slate-900">{value}×</span><span className="text-[11px] text-slate-500">{value === 2 ? '2 маротиба' : '4 маротиба'}</span>
          </button>)}
        </div>
        <button type="button" disabled={!file || busy} onClick={enhance} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:bg-slate-300">
          {busy ? <><LoaderCircle size={17} className="animate-spin" /> Моделро кор карда истодааст…</> : <><Sparkles size={16} /> Беҳтар кардани акс</>}
        </button>
        {busy && <p className="mt-2 text-center text-[11px] leading-5 text-slate-500">Коркард метавонад чанд дақиқа гирад. Аксҳои калон ба таври худкор барои пешгирӣ аз қатъшавӣ мутобиқ карда мешаванд.</p>}
        {resultUrl && <a href={resultUrl} download={`${file?.name.replace(/\.[^.]+$/, '') || 'image'}-enhanced.png`} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Download size={16} /> Боргирии натиҷа</a>}
        {error && <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-800">{error}</div>}
        <div className="mt-5 border-t border-slate-100 pt-4">
          <div className="flex gap-2 text-xs leading-5 text-slate-500"><Upload size={14} className="mt-0.5 shrink-0" />Акс ба API-и беруна фиристода намешавад. Коркард дар backend-и WB Manager сурат мегирад.</div>
          <a className="mt-3 inline-block text-xs font-medium text-violet-700 hover:underline" href="https://github.com/xinntao/Real-ESRGAN" target="_blank" rel="noreferrer">Real-ESRGAN дар GitHub ↗</a>
        </div>
      </aside>
    </div>
  </section>;
};
