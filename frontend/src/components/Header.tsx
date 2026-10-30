import React, { useState } from 'react';
import { KeyRound, RefreshCw, Sparkles, AlertCircle, Database, Menu, Sun, Moon, Search, Bell, X, Loader2 } from 'lucide-react';
import type { AppSettings } from '../types';
import type { Order } from '../types';
import { usePreferences } from '../preferences';

interface HeaderProps {
  activePage?: 'home' | 'dashboard' | 'products' | 'warehouse' | 'finance' | 'analytics' | 'niche' | 'advertising' | 'imageEnhancer' | 'settings';
  onToggleSidebar?: () => void;
  settings: AppSettings | null;
  onOpenTokenModal: () => void;
  onToggleDemoMode: () => void;
  onRefresh: () => void;
  onSyncAllToSqlite: () => void;
  isSyncingSqlite: boolean;
  sqliteProductCount?: number;
  isLoading: boolean;
  stats: {
    total: number;
    new: number;
    assembly: number;
    complete: number;
  };
  longDeliveryOrders?: Order[];
  accountControl?: React.ReactNode;
  shopControl?: React.ReactNode;
  onGlobalSearch?: (query: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  activePage = 'home',
  onToggleSidebar,
  settings,
  onOpenTokenModal,
  onToggleDemoMode,
  onRefresh,
  onSyncAllToSqlite,
  isSyncingSqlite,
  sqliteProductCount,
  isLoading,
  longDeliveryOrders = [],
  accountControl,
  shopControl,
  onGlobalSearch,
}) => {
  const { t, theme, toggleTheme } = usePreferences();
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [query, setQuery] = useState('');
  const isDemo = settings?.demo_mode || !settings?.has_token;

  const pageTitles: Record<string, { title: string; subtitle: string }> = {
    home: {
      title: t('homeTitle'),
      subtitle: t('homeSubtitle'),
    },
    warehouse: {
      title: t('warehouseTitle'),
      subtitle: t('warehouseSubtitle'),
    },
    finance: {
      title: t('financeTitle'),
      subtitle: t('financeSubtitle'),
    },
    dashboard: {
      title: t('dashboardTitle'),
      subtitle: t('dashboardSubtitle'),
    },
    products: {
      title: t('productsTitle'),
      subtitle: t('productsSubtitle'),
    },
    analytics: { title: 'Аналитик с ИИ', subtitle: 'Таҳлил ва хулоса аз маълумоти маркетплейс' },
    niche: { title: 'Анализи нишӣ', subtitle: 'Муқоисаи категорияҳо ва маҳсулоти Wildberries' },
    advertising: { title: 'Рекламаи Wildberries', subtitle: 'Маъракаҳо ва идоракунии бидҳои рекламавӣ' },
    imageEnhancer: { title: 'Сифати акс бо ИИ', subtitle: 'Беҳтар кардани аксҳои маҳсулот бо Real-ESRGAN' },
    settings: { title: t('settingsTitle'), subtitle: t('settingsDescription') },
  };

  const currentMeta = pageTitles[activePage] || pageTitles.home;

  return (
    <header className="app-topbar sticky top-0 z-20 border-b border-white/10 bg-surface-header text-white no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="header-main-row flex min-h-12 items-center justify-between gap-3 py-1.5">
          {/* Menu button & Title */}
          <div className="header-title-group flex min-w-0 flex-1 items-center gap-3">
            {onToggleSidebar && (
              <button
                onClick={onToggleSidebar}
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                title={t('menu')}
              >
                <Menu className="w-5 h-5" />
              </button>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-medium text-sm text-slate-100 tracking-tight">
                  {currentMeta.title}
                </h1>
                <span title={isDemo ? t('demo') : t('live')} className={`h-2 w-2 rounded-full ${isDemo ? 'bg-amber-400' : 'bg-emerald-400'}`} />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="header-actions flex shrink-0 items-center gap-1.5">
            {searchOpen && <form onSubmit={event => { event.preventDefault(); if (query.trim()) onGlobalSearch?.(query.trim()); setSearchOpen(false); }} className="header-search flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2">
              <input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder="Ҷустуҷӯ…" className="w-36 bg-transparent py-1.5 text-xs text-white outline-none placeholder:text-slate-400" />
              <button type="button" onClick={() => setSearchOpen(false)} className="p-1 text-slate-400 hover:text-white" aria-label="Пӯшидани ҷустуҷӯ"><X size={14} /></button>
            </form>}
            {shopControl}
            <button type="button" onClick={toggleTheme} className="header-icon-button" title={theme === 'dark' ? 'Мавзӯи равшан' : 'Мавзӯи торик'} aria-label={theme === 'dark' ? 'Гузариш ба режими рӯзона' : 'Гузариш ба режими шабона'} aria-pressed={theme === 'dark'} data-theme-toggle>{theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}</button>
            <button type="button" onClick={() => setSearchOpen(value => !value)} className="header-icon-button" title="Ҷустуҷӯ" aria-label="Ҷустуҷӯ"><Search size={16} /></button>
            <div className="relative">
              <button type="button" onClick={() => setNotificationOpen(value => !value)} className="header-icon-button relative" title="Уведомления" aria-label="Уведомления">
                <Bell size={16} />
                {longDeliveryOrders.length > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[9px] font-bold leading-4 text-white">{longDeliveryOrders.length}</span>}
              </button>
              {notificationOpen && (
                <div className="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-3 text-slate-800 shadow-xl">
                  <p className="text-xs font-bold">Уведомления</p>
                  {longDeliveryOrders.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">Нет товаров, которые находятся в доставке более 40 часов.</p>
                  ) : (
                    <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                      {longDeliveryOrders.slice(0, 20).map((order) => {
                        const closedAt = new Date(order.supplyClosedAt || '').getTime();
                        const hours = Number.isFinite(closedAt) ? Math.floor((Date.now() - closedAt) / 3600000) : 0;
                        return (
                          <li key={`${order.supplyId || 'supply'}-${order.id}`} className="rounded-lg border border-rose-100 bg-rose-50 p-2">
                            <p className="text-xs font-semibold text-rose-800">Товар находится в доставке более 40 часов</p>
                            <p className="mt-1 line-clamp-2 text-xs text-slate-700">{order.title || `Заказ № ${order.id}`}</p>
                            <p className="mt-1 text-[10px] text-slate-500">Заказ № {order.id} · Поставка {order.supplyId || 'не указана'} · {hours} ч.</p>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
            {/* Sync all products from WB to SQLite button */}
            <button
              data-header-sync
              onClick={onSyncAllToSqlite}
              disabled={isSyncingSqlite}
              className="header-icon-button disabled:opacity-50"
              title={t('sync')}
            >
              {isSyncingSqlite ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Database className="w-3.5 h-3.5" />
              )}
              <span className="sr-only">{isSyncingSqlite ? t('syncing') : t('sync')}</span>
              {sqliteProductCount !== undefined && sqliteProductCount > 0 && (
                <span className="absolute -right-1 -top-1 rounded-full bg-violet-500 px-1 text-[9px] text-white font-mono">
                  {sqliteProductCount}
                </span>
              )}
            </button>

            {/* Demo mode quick toggle */}
            <button
              data-header-demo
              onClick={onToggleDemoMode}
              className="header-icon-button"
              title={t('demoSwitch')}
            >
              <Sparkles className="w-4 h-4" /><span className="sr-only">{isDemo ? t('liveSwitch') : t('demoSwitch')}</span>
            </button>

            {/* Token Settings Button */}
            <button
              data-header-token
              onClick={onOpenTokenModal}
              className="header-icon-button"
            >
              <KeyRound className="w-3.5 h-3.5 text-slate-500" />
              {settings?.has_token ? (
                <span className="sr-only">Токен: {settings.token_masked}</span>
              ) : (
                <span className="sr-only">
                  <AlertCircle className="w-3.5 h-3.5" /> Ворид кардани Токен
                </span>
              )}
            </button>

            {/* Refresh Button */}
            <button
              onClick={onRefresh}
              disabled={isLoading}
              className="header-icon-button disabled:opacity-50"
              title={t('refresh')}
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-purple-600' : ''}`} />
            </button>
          </div>
          {accountControl}
        </div>

      </div>
    </header>
  );
};
