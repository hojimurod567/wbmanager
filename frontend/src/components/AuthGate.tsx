import React, { useEffect, useState } from 'react';
import { ShieldCheck, Store, ChevronDown, Plus, Trash2, X } from 'lucide-react';
import { setActiveShopId } from '../services/api';

declare global {
  interface Window { google?: { accounts: { id: { initialize: (options: any) => void; renderButton: (el: HTMLElement, options: any) => void } } } }
}

export interface AppUser { id: string; email: string; name: string; picture: string; role: 'admin' | 'seller'; blocked: boolean; approved: boolean }

interface Props { children: (user: AppUser, logout: () => Promise<void>) => React.ReactNode }

export const AuthGate: React.FC<Props> = ({ children }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [clientId, setClientId] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    try {
      const response = await fetch('/api/auth/me', { credentials: 'include' });
      const data = await response.json();
      setUser(data.user || null);
      setClientId(data.google_enabled ? (await (await fetch('/api/auth/config')).json()).google_client_id : '');
    } catch { setError('Сервер дастрас нест. Backend-ро оғоз кунед.'); }
    finally { setLoading(false); }
  };

  useEffect(() => { void refresh(); }, []);
  useEffect(() => {
    if (!clientId || user) return;
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    const existingScript = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
    const activeScript = existingScript || script;
    if (!existingScript) { activeScript.dataset.googleIdentity = 'true'; document.head.appendChild(activeScript); }
    const renderGoogleButton = () => {
      activeScript.dataset.loaded = 'true';
      const button = document.getElementById('google-sign-in-button');
      if (!button || !window.google) return;
      window.google.accounts.id.initialize({ client_id: clientId, callback: async ({ credential }: { credential: string }) => {
        setError('');
        const response = await fetch('/api/auth/google', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ credential }) });
        const data = await response.json();
        if (!response.ok) { setError(data.detail || 'Воридшавии Google иҷро нашуд.'); return; }
        setUser(data.user);
      } });
      window.google.accounts.id.renderButton(button, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', width: Math.min(320, Math.max(220, window.innerWidth - 64)) });
    };
    if (activeScript.dataset.loaded === 'true') renderGoogleButton();
    else activeScript.addEventListener('load', renderGoogleButton, { once: true });
    return () => { /* Keep Google Identity script loaded across sign-in state changes. */ };
  }, [clientId, user]);

  const logout = async () => { await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }); setUser(null); };
  if (loading) return <div className="auth-page grid min-h-screen place-items-center p-4 text-sm text-slate-500">Боркунии сессия…</div>;
  if (user) return <>{children(user, logout)}</>;

  return <main className="auth-page grid min-h-screen place-items-center p-4 sm:p-8">
    <div className="auth-layout grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-[28px] sm:grid-cols-2">
      <section className="auth-intro hidden flex-col justify-between p-9 text-white sm:flex lg:p-12">
        <div>
          <div className="flex items-center gap-3">
            <span className="auth-logo grid h-11 w-11 place-items-center rounded-2xl"><Store size={22} /></span>
            <span className="text-sm font-bold tracking-wide">WB Manager</span>
          </div>
          <p className="mt-16 text-xs font-bold uppercase tracking-[.2em] text-emerald-300">Панели идоракунии мағоза</p>
          <h1 className="mt-4 max-w-md text-4xl font-bold leading-tight tracking-tight">Фармоишҳо, молҳо ва анбор — дар як ҷо.</h1>
          <p className="mt-4 max-w-sm text-sm leading-6 text-slate-300">Ба кабинети худ ворид шавед, то маълумоти мағозаи Wildberries-ро идора кунед.</p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400"><ShieldCheck size={15} className="text-emerald-400" /> Дастрасии бехатар бо аккаунти Google</div>
      </section>
      <section className="auth-card flex flex-col justify-center p-6 text-center sm:p-9 lg:p-12">
        <div className="auth-mobile-brand mx-auto mb-7 flex w-fit items-center gap-2 sm:hidden">
          <span className="auth-logo grid h-10 w-10 place-items-center rounded-xl"><Store size={20} /></span>
          <span className="text-sm font-bold">WB Manager</span>
        </div>
        <div className="auth-card-icon mx-auto hidden h-14 w-14 place-items-center rounded-2xl sm:grid"><ShieldCheck size={24} /></div>
        <p className="mt-1 text-xs font-bold uppercase tracking-[.16em] text-emerald-600 sm:mt-6">Хуш омадед</p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Ба аккаунт ворид шавед</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">Барои идома ба панели кории худ бо аккаунти Google ворид шавед.</p>
        {clientId ? <div id="google-sign-in-button" className="google-sign-in mt-7 flex min-h-11 justify-center" /> : <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-left text-sm text-amber-900"><b>Google OAuth ҳанӯз танзим нашудааст.</b><p className="mt-1 text-xs leading-5">Дар файли backend/.env `GOOGLE_CLIENT_ID`-ро гузошта, JavaScript origin-и `http://localhost:5173`-ро дар Google Cloud Console иҷозат диҳед.</p></div>}
        {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        <div className="mt-7 border-t border-slate-200 pt-5">
          <p className="text-xs leading-5 text-slate-500">Нақшҳо: админ ва фурӯшанда. Нақши аввалин воридшаванда админ мешавад.</p>
        </div>
      </section>
    </div>
  </main>;
};

export const UserBadge: React.FC<{ user: AppUser; onLogout: () => void }> = ({ user, onLogout }) => {
  const [open, setOpen] = useState(false);
  return <div className="user-menu relative flex min-w-0 items-center gap-2 text-white">
    {user.picture ? <img src={user.picture} alt="" className="h-7 w-7 shrink-0 rounded-full" referrerPolicy="no-referrer" /> : <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-violet-500 text-white"><ShieldCheck size={15} /></span>}
    <div className="user-badge-copy min-w-0 text-left"><div className="max-w-32 truncate text-[11px] font-medium text-slate-100">{user.name}</div><div className="text-[9px] text-slate-400">{user.role === 'admin' ? 'Администратор' : 'Фурӯшанда'}</div></div>
    <button type="button" onClick={() => setOpen(value => !value)} className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white" title="Менюи аккаунт" aria-expanded={open}><ChevronDown size={13} /></button>
    {open && <div className="absolute right-0 top-full z-50 mt-2 w-52 rounded-xl border border-slate-200 bg-white p-2 text-slate-800 shadow-xl">
      <div className="border-b border-slate-100 px-2 pb-2"><div className="truncate text-xs font-semibold">{user.name}</div><div className="truncate text-[10px] text-slate-500">{user.email}</div></div>
      <button type="button" onClick={onLogout} className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs text-slate-600 hover:bg-rose-50 hover:text-rose-700"><X size={14} />Баромадан</button>
    </div>}
  </div>;
};

interface Shop { id: string; name: string; photo: string; token_hint: string }

export const ShopSwitcher: React.FC<{ onChange: () => void; userId: string }> = ({ onChange, userId }) => {
  const storageKey = `wb-manager-active-shop-${userId}`;
  const [shops, setShops] = useState<Shop[]>([]);
  const [active, setActive] = useState(localStorage.getItem(storageKey) || '__main__');
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [token, setToken] = useState('');
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = async () => {
    const response = await fetch('/api/auth/shops', { credentials: 'include' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || 'Мағозаҳо бор нашуданд');
    setShops(data.shops || []);
    if (active !== '__main__' && active && !(data.shops || []).some((shop: Shop) => shop.id === active)) {
      setActive('__main__'); setActiveShopId('__main__'); localStorage.removeItem(storageKey);
    }
  };
  useEffect(() => { void load().catch(e => setError(e.message)); }, []);
  const select = (shopId: string) => {
    setActive(shopId); setActiveShopId(shopId);
    if (shopId !== '__main__') localStorage.setItem(storageKey, shopId); else localStorage.removeItem(storageKey);
    setOpen(false); onChange();
  };
  const add = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const response = await fetch('/api/auth/shops', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, token, photo }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Мағоза пайваст нашуд');
      await load(); setName(''); setToken(''); setPhoto(''); setAdding(false); setOpen(false); select(data.shop.id);
    } catch (e: any) { setError(e.message || 'Хатогӣ ҳангоми пайваст кардани мағоза'); }
    finally { setBusy(false); }
  };
  const remove = async (shop: Shop) => {
    if (!window.confirm(`Мағозаи «${shop.name}»-ро нест мекунед?`)) return;
    const response = await fetch(`/api/auth/shops/${encodeURIComponent(shop.id)}`, { method: 'DELETE', credentials: 'include' });
    if (!response.ok) { const data = await response.json(); setError(data.detail || 'Мағоза нест карда нашуд'); return; }
    if (active === shop.id) select('__main__');
    await load();
  };
  const readPhoto = (file?: File) => {
    if (!file) return;
    if (file.size > 1_000_000) { setError('Сурат бояд аз 1 MB хурдтар бошад.'); return; }
    const reader = new FileReader(); reader.onload = () => setPhoto(String(reader.result || '')); reader.readAsDataURL(file);
  };
  const current = shops.find(shop => shop.id === active);

  return <div className="relative shop-switcher">
    <button type="button" onClick={() => setOpen(v => !v)} className="flex max-w-52 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
      {current?.photo ? <img src={current.photo} alt="" className="h-6 w-6 rounded-md object-cover" /> : <Store size={15} className="shrink-0 text-violet-600" />}
      <span className="max-w-32 truncate">{current?.name || 'Интихоби мағоза'}</span><ChevronDown size={14} />
    </button>
    {open && <div className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-2 text-slate-800 shadow-xl">
      <div className="px-2 py-2 text-xs font-bold text-slate-500">Мағозаҳои Wildberries</div>
      <button onClick={() => select('__main__')} className={`flex w-full items-center gap-2 rounded-lg p-2 text-left text-sm hover:bg-slate-50 ${active === '__main__' ? 'bg-violet-50 text-violet-800' : ''}`}><Store size={16} />Мағозаи асосӣ (токени асосӣ)</button>
      {shops.map(shop => <div key={shop.id} className="flex items-center gap-2 rounded-lg hover:bg-slate-50">
        <button onClick={() => select(shop.id)} className={`flex min-w-0 flex-1 items-center gap-2 p-2 text-left text-sm ${active === shop.id ? 'text-violet-800' : ''}`}>
          {shop.photo ? <img src={shop.photo} alt="" className="h-8 w-8 rounded-md object-cover" /> : <Store size={16} className="shrink-0" />}
          <span className="min-w-0 flex-1 truncate">{shop.name}<small className="block text-[10px] text-slate-400">{shop.token_hint}</small></span>
        </button><button title="Нест кардани мағоза" onClick={() => void remove(shop)} className="p-2 text-slate-400 hover:text-rose-600"><Trash2 size={15} /></button>
      </div>)}
      <button onClick={() => setAdding(true)} className="mt-1 flex w-full items-center gap-2 rounded-lg border-t p-3 text-sm font-semibold text-violet-700 hover:bg-violet-50"><Plus size={16} />Добавить магазин</button>
      {error && <p className="px-2 py-2 text-xs text-rose-700">{error}</p>}
    </div>}
    {adding && <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/50 p-4" onMouseDown={e => { if (e.target === e.currentTarget) setAdding(false); }}>
      <form onSubmit={add} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between"><h3 className="text-lg font-bold">Добавить магазин</h3><button type="button" onClick={() => setAdding(false)}><X size={18} /></button></div>
        <label className="block text-sm">Номи мағоза<input required maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder="Масалан: Магазини асосӣ" className="mt-1 w-full rounded-lg border p-2.5" /></label>
        <label className="block text-sm">Сурат ё логотип<input type="file" accept="image/*" onChange={e => readPhoto(e.target.files?.[0])} className="mt-1 block w-full text-xs" /></label>
        {photo && <img src={photo} alt="Пешнамоиши логотип" className="h-14 w-14 rounded-xl object-cover" />}
        <label className="block text-sm">Токени Wildberries<textarea required minLength={20} value={token} onChange={e => setToken(e.target.value)} rows={3} placeholder="Токенро аз кабинети WB гузоред" className="mt-1 w-full rounded-lg border p-2.5 font-mono text-xs" /></label>
        <p className="text-xs leading-5 text-slate-500">Токен дар сервер нигоҳ дошта мешавад ва дар браузер нишон дода намешавад. Барои фармоишҳо иҷозати «Заказы» лозим аст.</p>
        {error && <p className="text-sm text-rose-700">{error}</p>}
        <button disabled={busy} className="w-full rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Санҷиш ва пайваст…' : 'Санҷидан ва илова кардан'}</button>
      </form>
    </div>}
  </div>;
};
