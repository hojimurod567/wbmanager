import React from 'react';
import {
  Home, LayoutDashboard, Boxes, ChevronLeft, ChevronRight, Warehouse,
  Settings2, Database, LogOut, TrendingUp, Megaphone,
  ScanSearch,
  ImagePlus,
} from 'lucide-react';
import { usePreferences } from '../preferences';

export type NavPage = 'home' | 'dashboard' | 'products' | 'warehouse' | 'finance' | 'analytics' | 'niche' | 'advertising' | 'imageEnhancer' | 'settings';

interface SidebarProps {
  activePage: NavPage;
  onPageChange: (page: NavPage) => void;
  orderCount: number;
  newOrdersCount: number;
  productCount: number;
  isCollapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  onLogout: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activePage, onPageChange, orderCount, newOrdersCount, productCount,
  isCollapsed, mobileOpen, onToggleCollapse, onLogout,
}) => {
  const { t } = usePreferences();
  const sections = [
    {
      label: 'АСОСӢ',
      items: [
        { id: 'dashboard' as NavPage, label: t('dashboard'), icon: LayoutDashboard, badge: undefined },
        { id: 'home' as NavPage, label: t('home'), icon: Home, badge: orderCount || undefined },
        { id: 'products' as NavPage, label: t('products'), icon: Boxes, badge: productCount || undefined },
      ],
    },
    {
      label: 'ИДОРАКУНӢ',
      items: [
        { id: 'warehouse' as NavPage, label: t('warehouse'), icon: Warehouse, badge: undefined },
        { id: 'finance' as NavPage, label: t('finance'), icon: Database, badge: undefined },
        { id: 'analytics' as NavPage, label: 'Аналитик бо ИИ', icon: TrendingUp, badge: undefined },
        { id: 'niche' as NavPage, label: 'Анализи нишӣ', icon: ScanSearch, badge: undefined },
        { id: 'advertising' as NavPage, label: 'Рекламаи WB', icon: Megaphone, badge: undefined },
        { id: 'imageEnhancer' as NavPage, label: 'Сифати акс бо ИИ', icon: ImagePlus, badge: undefined },
      ],
    },
    {
      label: 'СИСТЕМА',
      items: [{ id: 'settings' as NavPage, label: t('settings'), icon: Settings2, badge: undefined }],
    },
  ];

  return <aside data-app-sidebar data-mobile-open={mobileOpen} className={`app-sidebar no-print sticky top-0 z-30 flex h-screen shrink-0 select-none flex-col justify-between border-r border-white/5 text-slate-300 transition-all duration-200 ${isCollapsed ? 'w-[72px]' : 'w-64'}`}>
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className={`flex h-12 items-center border-b border-white/5 ${isCollapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-violet-600 text-[10px] font-black text-white">WB</div>
          {!isCollapsed && <span className="truncate text-xs font-semibold tracking-wide text-slate-100">WB Manager</span>}
        </div>
        {!isCollapsed && <button type="button" onClick={onToggleCollapse} title="Пӯшондани меню" className="rounded-md p-1 text-slate-500 hover:bg-white/5 hover:text-white"><ChevronLeft size={15} /></button>}
      </div>

      <nav className={`space-y-4 py-4 ${isCollapsed ? 'px-2' : 'px-3'}`} aria-label="Навигатсия">
        {sections.map(section => <div key={section.label}>
          {!isCollapsed && <div className="mb-1.5 px-2 text-[9px] font-bold tracking-[.14em] text-slate-500">{section.label}</div>}
          <div className="space-y-0.5">
            {section.items.map(item => {
              const Icon = item.icon;
              const active = activePage === item.id;
              return <button key={item.id} type="button" onClick={() => onPageChange(item.id)} title={isCollapsed ? item.label : undefined} aria-current={active ? 'page' : undefined}
                className={`sidebar-nav-item group relative flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left text-[13px] transition-colors ${isCollapsed ? 'justify-center' : ''} ${active ? 'bg-emerald-500/15 text-white' : 'text-slate-400 hover:bg-white/[.055] hover:text-slate-100'}`}>
                {active && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-violet-400" />}
                <Icon size={16} strokeWidth={1.8} className={`shrink-0 ${active ? 'text-violet-300' : 'text-slate-500 group-hover:text-slate-300'}`} />
                {!isCollapsed && <><span className="min-w-0 flex-1 truncate">{item.label}</span>{item.id === 'home' && newOrdersCount > 0 && <span className="min-w-4 rounded bg-violet-500/20 px-1 text-center text-[9px] font-semibold text-violet-200">{newOrdersCount}</span>}{item.id === 'products' && item.badge !== undefined && <span className="text-[9px] text-slate-500">{item.badge}</span>}</>}
              </button>;
            })}
          </div>
          {section.label !== 'СИСТЕМА' && <div className={`mt-3 border-t border-white/[.06] ${isCollapsed ? 'mx-1' : 'mx-2'}`} />}
        </div>)}
      </nav>
    </div>

    <div className={`border-t border-white/[.07] py-2 ${isCollapsed ? 'px-2' : 'px-3'}`}>
      {isCollapsed && <button type="button" onClick={onToggleCollapse} title="Кушодани меню" className="mb-1 flex w-full justify-center rounded-lg p-2 text-slate-500 hover:bg-white/5 hover:text-white"><ChevronRight size={15} /></button>}
      <button type="button" onClick={onLogout} title="Баромадан" className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-xs text-slate-400 hover:bg-rose-500/10 hover:text-rose-300 ${isCollapsed ? 'justify-center' : ''}`}>
        <LogOut size={16} strokeWidth={1.8} className="shrink-0" />{!isCollapsed && <span>Баромадан</span>}
      </button>
    </div>
  </aside>;
};
