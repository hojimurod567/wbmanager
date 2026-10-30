import React, { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from 'react';
import { Header } from './components/Header';
import { Sidebar, type NavPage } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { ProductManagementView } from './components/ProductManagementView';
import { WarehouseView } from './components/WarehouseView';
import { FinanceView } from './components/FinanceView';
import { TokenModal } from './components/TokenModal';
import { OrderList } from './components/OrderList';
import { StickerModal } from './components/StickerModal';
import { ProductLabelModal } from './components/ProductLabelModal';
import { SettingsView } from './components/SettingsView';
import { AnalyticsView } from './components/AnalyticsView';
import { NicheAnalysisView } from './components/NicheAnalysisView';
import { AdvertisingView } from './components/AdvertisingView';
import { ImageEnhancerView } from './components/ImageEnhancerView';
import type { Order, AppSettings, ProductItem, GroupedOrder } from './types';
import { api, setActiveShopId } from './services/api';
import { Sparkles, Key, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { usePreferences } from './preferences';
import { AuthGate, ShopSwitcher, UserBadge, type AppUser } from './components/AuthGate';

export const App: React.FC = () => {
  return <AuthGate>{(user, logout) => <AuthenticatedApp user={user} logout={logout} />}</AuthGate>;
};

const AuthenticatedApp: React.FC<{ user: AppUser; logout: () => Promise<void> }> = ({ user, logout }) => {
  const shopStorageKey = `wb-manager-active-shop-${user.id}`;
  const [selectedShopId, setSelectedShopId] = useState(() => localStorage.getItem(shopStorageKey) || '__main__');
  const ordersFetchVersion = useRef(0);
  const productsFetchVersion = useRef(0);
  useLayoutEffect(() => {
    setActiveShopId(selectedShopId);
  }, [selectedShopId]);
  const { t } = usePreferences();
  const pagePaths: Record<NavPage, string> = {
    home: '/',
    dashboard: '/dashboard',
    products: '/products',
    warehouse: '/warehouse',
    finance: '/finance',
    analytics: '/analytics',
    niche: '/niche-analysis',
    advertising: '/advertising',
    imageEnhancer: '/image-enhancer',
    settings: '/settings',
  };
  const homeTabPaths: Record<string, string> = {
    all: '/',
    new: '/new',
    assembly: '/assembly',
    complete: '/complete',
    excel: '/excel',
  };
  const pageFromPath = (pathname: string): NavPage => {
    if (Object.values(homeTabPaths).includes(pathname.replace(/\/$/, '') || '/')) return 'home';
    if (pathname.replace(/\/$/, '') === '/users') return 'settings';
    const match = (Object.entries(pagePaths) as [NavPage, string][]).find(([, path]) => path === pathname.replace(/\/$/, '') || (path === '/' && pathname === '/'));
    return match?.[0] ?? 'home';
  };
  const tabFromPath = (pathname: string): string =>
    Object.entries(homeTabPaths).find(([, path]) => path === (pathname.replace(/\/$/, '') || '/'))?.[0] ?? 'all';
  const [activePage, setActivePage] = useState<NavPage>(() => pageFromPath(window.location.pathname));
  const [financeInitialTab, setFinanceInitialTab] = useState<'reports' | 'products'>('reports');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Orders State
  const [orders, setOrders] = useState<Order[]>([]);
  const [longDeliveryOrders, setLongDeliveryOrders] = useState<Order[]>([]);
  const [supplyGroupingOrders, setSupplyGroupingOrders] = useState<Order[]>([]);
  const [isLoadingSupplyGrouping, setIsLoadingSupplyGrouping] = useState(false);
  const [supplyGroupingError, setSupplyGroupingError] = useState<string | null>(null);
  const [groupedOrders, setGroupedOrders] = useState<GroupedOrder[]>([]);
  const [stats, setStats] = useState({ total: 0, new: 0, assembly: 0, complete: 0 });
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  // Products State (from SQLite database)
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);
  // Start empty while loading the real SQLite count; 240 was a stale hardcoded demo value.
  const [sqliteProductCount, setSqliteProductCount] = useState<number>(0);

  // Modals State
  const [isTokenModalOpen, setIsTokenModalOpen] = useState(false);
  const [isStickerModalOpen, setIsStickerModalOpen] = useState(false);
  const [stickerTargetIds, setStickerTargetIds] = useState<number[]>([]);

  // Product Marking Label Modal (58x60 mm)
  const [isProductLabelModalOpen, setIsProductLabelModalOpen] = useState(false);
  const [productLabelOrderIds, setProductLabelOrderIds] = useState<number[]>([]);

  // SQLite sync state
  const [isSyncingSqlite, setIsSyncingSqlite] = useState(false);
  const [syncToastMessage, setSyncToastMessage] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [activeTab, setActiveTab] = useState<string>(() => pageFromPath(window.location.pathname) === 'home' ? tabFromPath(window.location.pathname) : 'all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    const syncPageFromUrl = () => {
      const page = pageFromPath(window.location.pathname);
      setActivePage(page);
      if (window.location.pathname === '/users' && user.role === 'admin') window.history.replaceState({}, '', '/settings');
      if (page === 'home') setActiveTab(tabFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', syncPageFromUrl);
    return () => window.removeEventListener('popstate', syncPageFromUrl);
  }, []);

  const navigateToPage = (page: NavPage) => {
    const path = pagePaths[page];
    if (window.location.pathname !== path) window.history.pushState({}, '', path);
    setActivePage(page);
  };

  const navigateToHomeTab = (tab: string) => {
    const path = homeTabPaths[tab] ?? '/';
    if (window.location.pathname !== path) window.history.pushState({}, '', path);
    setActiveTab(tab);
  };

  // Map for fast order lookup
  const ordersMap = useMemo(() => {
    const map: Record<number, Order> = {};
    orders.forEach((o) => {
      map[o.id] = o;
    });
    supplyGroupingOrders.forEach((o) => {
      map[o.id] = o;
    });
    return map;
  }, [orders, supplyGroupingOrders]);

  // Load initial settings
  const loadInitialSettings = async () => {
    try {
      const data = await api.getSettings();
      setSettings(data);
    } catch (e) {
      console.error('Failed to load settings', e);
    }
  };

  // Fetch products catalog from SQLite
  const fetchProducts = useCallback(async () => {
    const requestVersion = ++productsFetchVersion.current;
    setIsLoadingProducts(true);
    try {
      const res = await api.getSqliteProducts();
      if (requestVersion !== productsFetchVersion.current) return;
      setProducts(res.products || []);
      setSqliteProductCount(res.total || (res.products ? res.products.length : 0));
    } catch (err) {
      if (requestVersion !== productsFetchVersion.current) return;
      console.error('Failed to fetch sqlite products:', err);
    } finally {
      if (requestVersion === productsFetchVersion.current) setIsLoadingProducts(false);
    }
  }, [selectedShopId]);

  // Fetch orders from API
  const fetchOrders = useCallback(async () => {
    const requestVersion = ++ordersFetchVersion.current;
    setIsLoading(true);
    try {
      const data = await api.getOrders(activeTab, searchQuery);
      if (requestVersion !== ordersFetchVersion.current) return;
      setOrders(data.orders);
      setGroupedOrders(data.grouped || []);
      // The header counters represent global status totals, not the currently
      // selected tab. A filtered response (new/assembly/complete) is only for
      // the list and must not overwrite the all-orders summary.
      if (activeTab === 'all') {
        if (searchQuery) {
          // Keep summary counters global while the visible list is searched.
          api.getOrderStatusStats().then((summary) => {
            if (requestVersion !== ordersFetchVersion.current) return;
            setStats((current) => ({
              ...current,
              new: summary.new,
              assembly: summary.assembly,
              complete: summary.complete ?? current.complete,
              total: summary.total ?? summary.new + summary.assembly + current.complete,
            }));
          }).catch(() => {});
        } else {
          setStats(data.stats);
        }
      } else {
        // Filtered tab responses only contain that status (for example, the
        // "new" response naturally reports assembly=0). Refresh global counters
        // separately so the header never displays tab-local counts as totals.
        api.getOrderStatusStats().then((summary) => {
          if (requestVersion !== ordersFetchVersion.current) return;
          setStats((current) => ({
            ...current,
            new: summary.new,
            assembly: summary.assembly,
            complete: summary.complete ?? current.complete,
            total: summary.total ?? summary.new + summary.assembly + current.complete,
          }));
        }).catch(() => {});
      }
      setApiError(data.error || null);
    } catch (err: any) {
      if (requestVersion !== ordersFetchVersion.current) return;
      console.error('Error fetching orders:', err);
      setApiError(err.message || 'Хатогӣ ҳангоми гирифтани маълумот аз сервер');
    } finally {
      if (requestVersion === ordersFetchVersion.current) setIsLoading(false);
    }
  }, [activeTab, searchQuery, selectedShopId]);

  useEffect(() => {
    loadInitialSettings();
    fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Keep the notification bell informed about orders handed to WB delivery
  // more than 40 hours ago, even while the user is on another page.
  useEffect(() => {
    let cancelled = false;
    const refreshLongDeliveryOrders = async () => {
      try {
        const response = await api.getOrders('complete');
        if (cancelled) return;
        const threshold = Date.now() - 40 * 60 * 60 * 1000;
        setLongDeliveryOrders((response.orders || []).filter((order) => {
          if (order.status !== 'complete' || !order.supplyClosedAt) return false;
          const closedAt = new Date(order.supplyClosedAt).getTime();
          return Number.isFinite(closedAt) && closedAt < threshold;
        }));
      } catch (error) {
        console.warn('Could not refresh delivery notifications:', error);
      }
    };
    void refreshLongDeliveryOrders();
    const timer = window.setInterval(() => void refreshLongDeliveryOrders(), 5 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [selectedShopId]);

  // The assembly response already combines orders from every active WB supply.
  // Reuse it for grouping instead of requesting every supply's orders again;
  // parallel per-supply requests caused partial results when WB rate-limited them.
  useEffect(() => {
    if (activeTab !== 'assembly') {
      setSupplyGroupingOrders([]);
      setSupplyGroupingError(null);
      setIsLoadingSupplyGrouping(false);
      return;
    }
    setSupplyGroupingOrders(orders.filter((order) => order.status === 'assembly'));
    setSupplyGroupingError(apiError);
    setIsLoadingSupplyGrouping(isLoading);
  }, [activeTab, orders, apiError, isLoading]);

  // Auto refresh interval (every 60s)
  useEffect(() => {
    const interval = setInterval(() => {
      fetchOrders();
    }, 60000);
    return () => clearInterval(interval);
  }, [fetchOrders, activeTab]);

  // Sync all products from WB to SQLite
  const handleSyncAllToSqlite = async () => {
    setIsSyncingSqlite(true);
    setSyncToastMessage(null);
    try {
      const res = await api.syncAllProductsToSqlite();
      setSqliteProductCount(res.total_in_db);
      setSyncToastMessage(res.message);
      // Refresh both orders and product catalog
      fetchOrders();
      fetchProducts();
      setTimeout(() => {
        setSyncToastMessage(null);
      }, 7000);
    } catch (err: any) {
      alert(err.message || 'Хатогӣ ҳангоми синхронизатсияи молҳо ба SQLite');
    } finally {
      setIsSyncingSqlite(false);
    }
  };

  // Toggle demo mode
  const handleToggleDemoMode = async () => {
    if (!settings) return;
    const newDemoState = !settings.demo_mode;
    try {
      const res = await api.updateSettings({ demo_mode: newDemoState });
      setSettings(res.settings);
      setApiError(null);
      setSelectedIds([]);
      fetchOrders();
    } catch (err: any) {
      alert(err.message || 'Хатогӣ ҳангоми ивази реҷа');
    }
  };

  // Toggle single item selection
  const handleToggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Select all visible orders
  const handleSelectAll = () => {
    setSelectedIds(orders.map((o) => o.id));
  };

  // Clear selection
  const handleClearSelection = () => {
    setSelectedIds([]);
  };

  // Open sticker modal for selected orders (or explicitly provided IDs)
  const handlePrintSelected = (targetIds?: number[]) => {
    const ids = targetIds && targetIds.length > 0 ? targetIds : selectedIds;
    if (ids.length === 0) return;
    setStickerTargetIds(ids);
    setIsStickerModalOpen(true);
  };

  // Open sticker modal for single order
  const handlePrintSingle = (order: Order) => {
    setStickerTargetIds([order.id]);
    setIsStickerModalOpen(true);
  };

  // Open product label (маркировка) modal for selected orders (or explicitly provided IDs)
  const handlePrintProductLabelsSelected = (targetIds?: number[]) => {
    const ids = targetIds && targetIds.length > 0 ? targetIds : selectedIds;
    if (ids.length === 0) return;
    setProductLabelOrderIds(ids);
    setIsProductLabelModalOpen(true);
  };

  // Open product label (маркировка) modal for single order
  const handlePrintProductLabelSingle = (order: Order) => {
    setProductLabelOrderIds([order.id]);
    setIsProductLabelModalOpen(true);
  };

  // Move order to assembly
  const handleMoveToAssembly = async (orderId: number) => {
    try {
      await api.updateOrderStatus(orderId, 'assembly');
      fetchOrders();
    } catch (e: any) {
      alert(e.message || 'Хатогӣ ҳангоми ивази статус');
    }
  };

  const isDemo = settings?.demo_mode || !settings?.has_token;

  return (
    <div data-app-shell className="app-shell min-h-screen flex font-sans">
      {/* Sidebar Navigation */}
      <Sidebar
        activePage={activePage}
        onPageChange={(page) => { setFinanceInitialTab('reports'); navigateToPage(page); setIsMobileSidebarOpen(false); }}
        orderCount={orders.length}
        newOrdersCount={stats.new}
        productCount={sqliteProductCount}
        isCollapsed={isSidebarCollapsed}
        mobileOpen={isMobileSidebarOpen}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        onLogout={() => { void logout(); }}
      />

      {isMobileSidebarOpen && (
        <button
          type="button"
          className="mobile-sidebar-backdrop no-print"
          aria-label="Close navigation"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <Header
          activePage={activePage}
          onToggleSidebar={() => {
            if (window.matchMedia('(max-width: 760px)').matches) {
              setIsMobileSidebarOpen((prev) => !prev);
            } else {
              setIsSidebarCollapsed((prev) => !prev);
            }
          }}
          settings={settings}
          onOpenTokenModal={() => setIsTokenModalOpen(true)}
          onToggleDemoMode={handleToggleDemoMode}
          onRefresh={() => {
            fetchOrders();
            fetchProducts();
          }}
          onSyncAllToSqlite={handleSyncAllToSqlite}
          isSyncingSqlite={isSyncingSqlite}
          sqliteProductCount={sqliteProductCount}
          isLoading={isLoading || isLoadingProducts}
          stats={stats}
          longDeliveryOrders={longDeliveryOrders}
          shopControl={<ShopSwitcher userId={user.id} onChange={() => {
            const nextShopId = localStorage.getItem(shopStorageKey) || '__main__';
            ordersFetchVersion.current += 1;
            productsFetchVersion.current += 1;
            setActiveShopId(nextShopId);
            setSelectedShopId(nextShopId);
            setOrders([]);
            setGroupedOrders([]);
            setSupplyGroupingOrders([]);
            setStats({ total: 0, new: 0, assembly: 0, complete: 0 });
            setApiError(null);
            setSqliteProductCount(0);
            setSelectedIds([]);
          }} />}
          accountControl={<UserBadge user={user} onLogout={() => { void logout(); }} />}
          onGlobalSearch={(query) => { navigateToPage('home'); setActiveTab('all'); setSearchQuery(query); }}
        />

        {/* Dynamic Main Body */}
        <main className="app-content max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 w-full space-y-4">
          {/* Sync Success Toast Banner */}
          {syncToastMessage && (
            <div className="no-print bg-emerald-50 border border-emerald-300 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-xs animate-in fade-in">
              <div className="flex items-center gap-3 text-emerald-900 text-xs font-semibold">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>{syncToastMessage}</span>
              </div>
              <button
                onClick={() => setSyncToastMessage(null)}
                className="text-xs text-emerald-700 hover:text-emerald-900 font-bold px-2 py-1"
              >
                ✕
              </button>
            </div>
          )}

          {/* Error Notification Banner if WB API failed */}
          {apiError && (
            <div className="no-print bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
              <div className="flex items-start gap-3">
                <div className="p-2 bg-rose-600 text-white rounded-xl shadow-xs shrink-0 mt-0.5">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-rose-950">
                    {t('connectionWarning')}
                  </h4>
                  <p className="text-xs text-rose-800 whitespace-pre-line mt-0.5">
                    {apiError}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleToggleDemoMode}
                  className="px-3 py-1.5 bg-white hover:bg-rose-100 text-rose-800 border border-rose-300 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Гузариш ба Demo
                </button>
                <button
                  onClick={() => setIsTokenModalOpen(true)}
                  className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Key className="w-3.5 h-3.5" />
                  Танзими Токен
                </button>
              </div>
            </div>
          )}

          {/* Banner if Demo mode is active */}
          {isDemo && !apiError && activePage === 'home' && (
            <div className="no-print bg-gradient-to-r from-purple-50 via-indigo-50 to-purple-50 border border-purple-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-600 text-white rounded-xl shadow-xs shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-purple-950">
                    Шумо ҳоло дар Реҷаи Санҷишӣ (Demo Mode) ҳастед
                  </h4>
                  <p className="text-xs text-purple-800">
                    Дар ин реҷа шумо метавонед заказҳои намунавӣ бо аксҳо ва номҳои воқеӣ, генерацияи этикеткаҳо (штрихкодҳо)-ро озодона бинед ва чоп намоед.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsTokenModalOpen(true)}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold rounded-xl transition-colors shrink-0 shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Key className="w-3.5 h-3.5" />
                Пайваст кардани Токен
              </button>
            </div>
          )}

          {/* Page 1: Home (Саҳифаи асосӣ - Сборочные задания & Excel Orders) */}
          {activePage === 'home' && (
            <OrderList
              userId={user.id}
              shopId={selectedShopId}
              orderCounts={stats}
              orders={orders}
              groupingOrders={activeTab === 'assembly' ? supplyGroupingOrders : orders}
              isLoadingSupplyGrouping={isLoadingSupplyGrouping}
              supplyGroupingError={supplyGroupingError}
              groupedOrders={groupedOrders}
              isLoading={isLoading}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onSelectAll={handleSelectAll}
              onClearSelection={handleClearSelection}
              onSelectIds={setSelectedIds}
              onPrintSelected={handlePrintSelected}
              onPrintSingle={handlePrintSingle}
              onPrintProductLabelsSelected={handlePrintProductLabelsSelected}
              onPrintProductLabelSingle={handlePrintProductLabelSingle}
              onMoveToAssembly={handleMoveToAssembly}
              onRefreshOrders={() => {
                fetchOrders();
                fetchProducts();
              }}
              activeTab={activeTab}
              onTabChange={navigateToHomeTab}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
            />
          )}

          {/* Page: Warehouse (Амбор / Склад - Модули 2: Остатка, Приход ва Хуруҷ) */}
          {activePage === 'warehouse' && (
            <WarehouseView
              onOrderProcessed={() => {
                fetchOrders();
              }}
            />
          )}

          {/* Page: Finance & Accounting (Бухгалтерия ва Ҳисоботи Молиявии WB) */}
          {activePage === 'finance' && (
            <FinanceView initialTab={financeInitialTab} />
          )}

          {/* Page 2: Dashboard (Дашборд - Таҳлил ва Омор) */}
          {activePage === 'dashboard' && (
            <DashboardView
              orders={orders}
              stats={stats}
              products={products}
              isLoading={isLoading}
              onRefresh={() => {
                fetchOrders();
                fetchProducts();
              }}
              onNavigate={(page) => {
                if (page === 'finance') setFinanceInitialTab('products');
                navigateToPage(page);
              }}
              onPrintOrder={handlePrintSingle}
              onPrintProductLabel={handlePrintProductLabelSingle}
              onSyncSqlite={handleSyncAllToSqlite}
              isSyncingSqlite={isSyncingSqlite}
            />
          )}

          {/* Page 3: Product Management (Управление товарами - Каталог дар SQLite) */}
          {activePage === 'products' && (
            <ProductManagementView
              products={products}
              onReloadProducts={fetchProducts}
              isLoading={isLoadingProducts}
              onSyncSqlite={handleSyncAllToSqlite}
              isSyncingSqlite={isSyncingSqlite}
            />
          )}

          {activePage === 'settings' && <SettingsView isAdmin={user.role === 'admin'} />}
          {activePage === 'analytics' && (
            <AnalyticsView
              orders={orders}
              products={products}
              stats={stats}
              isLoading={isLoading || isLoadingProducts}
              isDemo={Boolean(isDemo)}
              onRefresh={() => { fetchOrders(); fetchProducts(); }}
            />
          )}
          {activePage === 'niche' && <NicheAnalysisView />}
          {activePage === 'advertising' && <AdvertisingView />}
          {activePage === 'imageEnhancer' && <ImageEnhancerView />}
        </main>

        {/* Footer */}
        <footer className="no-print bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-500">
          {t('footer')}{sqliteProductCount}
        </footer>
      </div>

      {/* Token Modal */}
      <TokenModal
        isOpen={isTokenModalOpen}
        onClose={() => setIsTokenModalOpen(false)}
        settings={settings}
        onSettingsSaved={(updated) => {
          setSettings(updated);
          setApiError(null);
          fetchOrders();
        }}
      />

      {/* Sticker Printing Modal (WB FBS Barcode & Part A / Part B) */}
      <StickerModal
        isOpen={isStickerModalOpen}
        onClose={() => setIsStickerModalOpen(false)}
        onPrinted={(ids) => window.dispatchEvent(new CustomEvent('wb-stickers-printed', {
          detail: { ids, userId: user?.id, shopId: selectedShopId },
        }))}
        orderIds={stickerTargetIds}
        ordersMap={ordersMap}
        defaultWidth={settings?.label_width || 58}
        defaultHeight={settings?.label_height || 40}
      />

      {/* Product Marking Label Modal (Title, Country, Weight, ShelfLife from SQLite: 58x60 mm) */}
      <ProductLabelModal
        isOpen={isProductLabelModalOpen}
        onClose={() => setIsProductLabelModalOpen(false)}
        orderIds={productLabelOrderIds}
        ordersMap={ordersMap}
      />
    </div>
  );
};

export default App;
