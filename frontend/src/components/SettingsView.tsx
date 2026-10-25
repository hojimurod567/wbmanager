import React from 'react';
import { Check, Languages, Moon, Sun, SlidersHorizontal } from 'lucide-react';
import { usePreferences, type AppLanguage, type AppTheme } from '../preferences';
import { UserAdminView } from './UserAdminView';

export const SettingsView: React.FC<{ isAdmin?: boolean }> = ({ isAdmin = false }) => {
  const { language, theme, setLanguage, setTheme, t } = usePreferences();
  const languages: { id: AppLanguage; native: string; detail: string; flag: string }[] = [
    { id: 'tg', native: t('tajik'), detail: 'Tajik', flag: 'То' },
    { id: 'ru', native: t('russian'), detail: 'Русский', flag: 'RU' },
    { id: 'en', native: t('english'), detail: 'English', flag: 'EN' },
  ];
  const themes: { id: AppTheme; name: string; description: string; Icon: typeof Sun }[] = [
    { id: 'light', name: t('light'), description: t('lightDescription'), Icon: Sun },
    { id: 'dark', name: t('dark'), description: t('darkDescription'), Icon: Moon },
  ];

  return (
    <section className="settings-page space-y-6">
      <div className="settings-hero rounded-3xl p-6 sm:p-8 text-white shadow-lg">
        <div className="flex items-start gap-4">
          <div className="rounded-2xl bg-white/15 p-3"><SlidersHorizontal className="h-6 w-6" /></div>
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight">{t('settingsTitle')}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-white/80">{t('settingsDescription')}</p>
          </div>
        </div>
      </div>

      <div className="settings-panel rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-5 flex items-start gap-3">
          <span className="rounded-xl bg-violet-100 p-2.5 text-violet-700"><Languages className="h-5 w-5" /></span>
          <div>
            <h3 className="text-base font-bold text-slate-900">{t('language')}</h3>
            <p className="mt-1 text-sm text-slate-500">{t('languageDescription')}</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {languages.map((item) => {
            const selected = language === item.id;
            return <button key={item.id} type="button" aria-pressed={selected} onClick={() => setLanguage(item.id)}
              className={`choice-card flex min-h-20 items-center gap-3 rounded-2xl border p-4 text-left transition-all ${selected ? 'selected' : ''}`}>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xs font-extrabold text-slate-600">{item.flag}</span>
              <span className="min-w-0 flex-1"><span className="block font-bold">{item.native}</span><span className="mt-0.5 block text-xs opacity-70">{item.detail}</span></span>
              {selected && <Check className="h-5 w-5 shrink-0 text-violet-600" />}
            </button>;
          })}
        </div>
      </div>

      {isAdmin && <div className="settings-panel rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <UserAdminView />
      </div>}

      <div className="settings-panel rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-5 flex items-start gap-3">
          <span className="rounded-xl bg-amber-100 p-2.5 text-amber-700"><Sun className="h-5 w-5" /></span>
          <div>
            <h3 className="text-base font-bold text-slate-900">{t('theme')}</h3>
            <p className="mt-1 text-sm text-slate-500">{t('themeDescription')}</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {themes.map(({ id, name, description, Icon }) => {
            const selected = theme === id;
            return <button key={id} type="button" aria-pressed={selected} onClick={() => setTheme(id)}
              className={`choice-card flex min-h-24 items-center gap-4 rounded-2xl border p-4 text-left transition-all ${selected ? 'selected' : ''}`}>
              <span className={`rounded-xl p-3 ${id === 'dark' ? 'bg-slate-800 text-amber-300' : 'bg-amber-100 text-amber-700'}`}><Icon className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block font-bold">{name}</span><span className="mt-1 block text-xs opacity-70">{description}</span></span>
              {selected && <Check className="h-5 w-5 shrink-0 text-violet-600" />}
            </button>;
          })}
        </div>
      </div>

      <p className="px-1 text-xs text-slate-500">{t('saved')}</p>
    </section>
  );
};
