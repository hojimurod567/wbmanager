import React, { useEffect, useState } from 'react';
import { Ban, ShieldCheck, Users } from 'lucide-react';
import type { AppUser } from './AuthGate';

export const UserAdminView: React.FC = () => {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [error, setError] = useState('');
  const load = async () => {
    const response = await fetch('/api/auth/users', { credentials: 'include' });
    const data = await response.json();
    if (!response.ok) { setError(data.detail || 'Корбарон бор нашуданд.'); return; }
    setUsers(data.users);
  };
  useEffect(() => { void load(); }, []);
  const updateRole = async (user: AppUser, role: AppUser['role']) => {
    const response = await fetch(`/api/auth/users/${encodeURIComponent(user.id)}/role`, {
      method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role }),
    });
    const data = await response.json();
    if (!response.ok) { setError(data.detail || 'Нақш иваз карда нашуд.'); return; }
    setError('');
    await load();
  };
  const updateBlocked = async (user: AppUser) => {
    setError('');
    const response = await fetch(`/api/auth/users/${encodeURIComponent(user.id)}/block`, {
      method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blocked: !user.blocked }),
    });
    const data = await response.json();
    if (!response.ok) { setError(data.detail || 'Ҳолати аккаунт иваз карда нашуд.'); return; }
    await load();
  };
  const updateApproval = async (user: AppUser) => {
    setError('');
    const response = await fetch(`/api/auth/users/${encodeURIComponent(user.id)}/approval`, {
      method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approved: !user.approved }),
    });
    const data = await response.json();
    if (!response.ok) { setError(data.detail || 'Иҷозати аккаунт иваз карда нашуд.'); return; }
    await load();
  };
  return <section className="space-y-5">
    <div className="app-gradient-hero rounded-3xl p-6 text-white"><div className="flex items-center gap-3"><span className="rounded-xl bg-white/10 p-3"><ShieldCheck /></span><div><h2 className="text-2xl font-extrabold">Истифодабарандагон</h2><p className="mt-1 text-sm text-white/75">Нақши ҳар аккаунти Google-ро идора кунед.</p></div></div></div>
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="flex items-center gap-2 border-b p-4 font-bold"><Users size={18} /> Корбарон: {users.length}</div>
      {users.map(user => <div key={user.id} className="flex flex-col gap-3 border-b p-4 last:border-0 sm:flex-row sm:items-center">
        {user.picture ? <img src={user.picture} className="h-10 w-10 rounded-full" referrerPolicy="no-referrer" /> : <span className="grid h-10 w-10 place-items-center rounded-full bg-violet-100 text-violet-800">{user.name.slice(0, 1)}</span>}
        <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="truncate text-sm font-semibold">{user.name}</span>{user.blocked && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">Баста</span>}{!user.approved && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">Интизори иҷозат</span>}</div><div className="truncate text-xs text-slate-500">{user.email}</div></div>
        <select aria-label={`Нақши ${user.name}`} value={user.role} onChange={event => void updateRole(user, event.target.value as AppUser['role'])} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
          <option value="admin">Администратор</option><option value="seller">Фурӯшанда</option>
        </select>
        <button type="button" onClick={() => void updateApproval(user)} className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${user.approved ? 'bg-amber-50 text-amber-800 hover:bg-amber-100' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}>
          <ShieldCheck size={16} />{user.approved ? 'Бекор кардани иҷозат' : 'Иҷозат додан'}
        </button>
        <button type="button" onClick={() => void updateBlocked(user)} className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${user.blocked ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'bg-rose-50 text-rose-700 hover:bg-rose-100'}`}>
          {user.blocked ? <ShieldCheck size={16} /> : <Ban size={16} />}{user.blocked ? 'Кушодан' : 'Бастан'}
        </button>
      </div>)}
      {!users.length && !error && <p className="p-5 text-sm text-slate-500">Аккаунти дигари Google вақте дарояд, дар ин рӯйхат пайдо мешавад.</p>}
      {error && <p className="p-4 text-sm text-rose-700">{error}</p>}
    </div>
  </section>;
};
