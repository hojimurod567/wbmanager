import React, { useState } from 'react';
import {
  Search,
  Printer,
  PackageCheck,
  CheckSquare,
  Square,
  PackageOpen,
  Tag,
  Sparkles,
  ArrowUpDown,
  CheckCircle2,
  Layers,
  List,
  LayoutGrid,
  X,
  Plus,
  Share2,
  FileSpreadsheet,
  Truck,
} from 'lucide-react';
import type { Order, GroupedOrder } from '../types';
import { OrderCard } from './OrderCard';
import { ExcelOrdersView } from './ExcelOrdersView';
import { SuppliesView } from './SuppliesView';
import { CreateSupplyModal } from './CreateSupplyModal';
import { api } from '../services/api';

interface OrderListProps {
  userId: string;
  shopId: string;
  orderCounts: { total: number; new: number; assembly: number; complete: number };
  orders: Order[];
  groupingOrders?: Order[];
  isLoadingSupplyGrouping?: boolean;
  supplyGroupingError?: string | null;
  groupedOrders?: GroupedOrder[];
  isLoading: boolean;
  selectedIds: number[];
  onToggleSelect: (id: number) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onSelectIds?: (ids: number[]) => void;
  onPrintSelected: (ids?: number[]) => void;
  onPrintSingle: (order: Order) => void;
  onPrintProductLabelsSelected: (ids?: number[]) => void;
  onPrintProductLabelSingle: (order: Order) => void;
  onMoveToAssembly: (orderId: number) => void;
  onRefreshOrders?: () => void;
  activeTab: string;
  onTabChange: (tab: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
}

const isDeliveryOlderThanHours = (order: Order, hours: number) => {
  if (order.status !== 'complete' || !order.supplyClosedAt) return false;
  const closedAt = new Date(order.supplyClosedAt).getTime();
  return Number.isFinite(closedAt) && Date.now() - closedAt > hours * 60 * 60 * 1000;
};

export const OrderList: React.FC<OrderListProps> = ({
  userId,
  shopId,
  orderCounts,
  orders,
  groupingOrders,
  isLoadingSupplyGrouping = false,
  supplyGroupingError,
  isLoading,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onClearSelection,
  onSelectIds,
  onPrintSelected,
  onPrintSingle,
  onPrintProductLabelsSelected,
  onPrintProductLabelSingle,
  onMoveToAssembly,
  onRefreshOrders,
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
}) => {
  const [isProcessingWb, setIsProcessingWb] = useState(false);
  const [processBannerMessage, setProcessBannerMessage] = useState<string | null>(null);
  const [processBannerTone, setProcessBannerTone] = useState<'success' | 'warning'>('success');
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<string | null>(null);
  const [groupViewMode, setGroupViewMode] = useState<'list' | 'grid'>('grid');
  const [groupSearchQuery, setGroupSearchQuery] = useState('');
  const [isCreateSupplyOpen, setIsCreateSupplyOpen] = useState(false);
  const [deliveryHoursInput, setDeliveryHoursInput] = useState('38');
  const [deliveryThresholdHours, setDeliveryThresholdHours] = useState(38);
  const [showOnlyLongDelivery, setShowOnlyLongDelivery] = useState(false);
  const [newAssemblyOrderIds, setNewAssemblyOrderIds] = useState<number[]>([]);
  const assemblySeenStorageKey = `wb-assembly-seen-orders-${userId}-${shopId}`;
  const assemblyNewStorageKey = `wb-assembly-new-orders-${userId}-${shopId}`;
  const receivedGroupsStorageKey = `wb-received-product-groups-${userId}`;
  const [receivedProductGroups, setReceivedProductGroups] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(`wb-received-product-groups-${userId}`);
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
    } catch {
      return [];
    }
  });

  const tabs = [
    { id: 'all', label: 'Ҳамаи заказҳо', count: orderCounts.total },
    { id: 'new', label: 'Нав (Новые)', count: orderCounts.new },
    { id: 'assembly', label: 'Дар ҷамъоварӣ (На сборке)', count: orderCounts.assembly },
    { id: 'complete', label: 'Дар доставка (Фиристода)', count: orderCounts.complete },
    { id: 'excel', label: 'Заказҳо аз Excel' },
  ];

  // Filter orders by group if a group pill is selected
  const displayedOrders = React.useMemo(() => {
    return orders.filter((order) => {
      if (selectedGroupFilter && order.title !== selectedGroupFilter) return false;
      if (activeTab === 'complete' && showOnlyLongDelivery) {
        return isDeliveryOlderThanHours(order, deliveryThresholdHours);
      }
      return true;
    });
  }, [orders, selectedGroupFilter, activeTab, showOnlyLongDelivery, deliveryThresholdHours]);

  const displayedOrderIds = React.useMemo(
    () => displayedOrders.map((o) => o.id),
    [displayedOrders]
  );

  const completedSupplyGroups = React.useMemo(() => {
    const groups = new Map<string, Order[]>();
    displayedOrders.forEach((order) => {
      const supplyId = order.supplyId || 'Поставка номаълум';
      groups.set(supplyId, [...(groups.get(supplyId) || []), order]);
    });
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, 'ru'));
  }, [displayedOrders]);

  const selectedDisplayedIds = React.useMemo(
    () => selectedIds.filter((id) => displayedOrderIds.includes(id)),
    [selectedIds, displayedOrderIds]
  );

  const isAllDisplayedSelected =
    displayedOrders.length > 0 &&
    displayedOrderIds.every((id) => selectedIds.includes(id));

  // 1. Омӯзиши раванди кор (ТЗ): Қабули заказҳо аз WB -> Сортировка бо алифбо -> Авто-списаниеи остатка
  const handleAcceptAndProcessWB = async () => {
    setIsProcessingWb(true);
    setProcessBannerMessage(null);
    try {
      const res = await api.acceptAndProcessOrders();
      setProcessBannerTone('success');
      setProcessBannerMessage(
        `Муваффақият: ${res.orders_count} заказ бо тартиби алифбо (А-Я) қабул шуд ва ${res.deductions_count} адад аз остаткаи амбор худкор каср (списание) гардид.`
      );
      if (onRefreshOrders) {
        onRefreshOrders();
      }
    } catch (err: any) {
      alert(err.message || 'Хатогӣ ҳангоми қабули заказҳо аз WB');
    } finally {
      setIsProcessingWb(false);
    }
  };

  const handleCollectAllNewOrders = async () => {
    if (!window.confirm('Заказҳои нави Wildberries аз рӯи склад ҷудо мешаванд. Агар барои склад поставкаи фаъоли «На сборке» бошад, заказҳо ба ҳамон илова мешаванд; агар набошад, поставкаи нав сохта мешавад. Заказҳои аллакай дар поставка буда такрор илова намешаванд. Идома диҳем?')) return;
    setIsProcessingWb(true);
    setProcessBannerMessage(null);
    try {
      const result = await api.collectAllNewOrdersByWarehouse();
      const failedGroups = result.groups.filter((group) => group.error);
      const details = [
        result.message,
        ...failedGroups.map((group) => `${group.warehouse_name}: ${group.orders_added}/${group.orders_count} заказ; ${group.error}`),
        ...(result.skipped_count ? [`${result.skipped_count} заказ бе ID-и склад ҷамъ нашуд.`] : []),
      ];
      setProcessBannerTone(failedGroups.length || result.skipped_count ? 'warning' : 'success');
      setProcessBannerMessage(details.join(' '));
      if (onRefreshOrders) onRefreshOrders();
    } catch (err: any) {
      setProcessBannerTone('warning');
      setProcessBannerMessage(err.message || 'Хатогӣ ҳангоми ҷамъ кардани заказҳо');
    } finally {
      setIsProcessingWb(false);
    }
  };

  // Keep product grouping scoped to the selected status. New orders are not in
  // supplies yet, so group them directly from the new-orders feed.
  const supplyOrders = React.useMemo(
    () => {
      const sourceOrders = activeTab === 'new' ? orders : (groupingOrders || orders);
      return sourceOrders.filter((order) => {
        if (activeTab === 'new') return order.status === 'new' && !order.supplyId;
        // The assembly endpoint assigns this status from WB's supply order IDs;
        // keep the order visible even if WB omitted its supplyId field.
        if (activeTab === 'assembly') return order.status === 'assembly';
        if (!order.supplyId) return false;
        if (activeTab === 'complete') return order.status === 'complete';
        return order.status === 'assembly' || order.status === 'complete';
      });
    },
    [groupingOrders, orders, activeTab]
  );
  const supplyOrderIds = React.useMemo(() => supplyOrders.map((order) => order.id), [supplyOrders]);
  const supplyOrderIdSet = React.useMemo(() => new Set(supplyOrderIds), [supplyOrderIds]);
  const selectedSupplyIds = React.useMemo(
    () => selectedDisplayedIds.filter((id) => supplyOrderIdSet.has(id)),
    [selectedDisplayedIds, supplyOrderIdSet]
  );

  const displayGroups = React.useMemo(() => {
    const map: Record<string, GroupedOrder> = {};
    supplyOrders.forEach((o) => {
      const title = o.title || `Заказ #${o.id}`;
      if (!map[title]) {
        map[title] = {
          title,
          count: 0,
          order_ids: [],
          article: o.article || '',
          photoUrl: o.photoUrl,
          warehouseStock: o.warehouseStock ?? 0,
          warehouseUnit: o.warehouseUnit || 'кг',
          isDeducted: !!o.isDeducted,
        };
      }
      map[title].count += 1;
      map[title].order_ids.push(o.id);
    });
    return Object.values(map).sort((a, b) => a.title.localeCompare(b.title, 'ru'));
  }, [supplyOrders]);

  // Track order IDs that appear in an existing assembly list after its initial
  // snapshot. This catches a second same-product order once it is moved from
  // New to Assembly, and scopes the history to the signed-in user and shop.
  React.useEffect(() => {
    if (activeTab !== 'assembly') {
      setNewAssemblyOrderIds([]);
      return;
    }
    const currentIds = [...new Set(supplyOrders.map((order) => order.id))];
    if (currentIds.length === 0) {
      setNewAssemblyOrderIds([]);
      return;
    }

    const readIds = (key: string): number[] => {
      try {
        const value = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(value) ? value.filter((id): id is number => Number.isFinite(id)) : [];
      } catch {
        return [];
      }
    };
    const hasBaseline = localStorage.getItem(assemblySeenStorageKey) !== null;
    const seen = readIds(assemblySeenStorageKey);
    const pending = readIds(assemblyNewStorageKey);
    const currentSet = new Set(currentIds);
    const newlyArrived = hasBaseline ? currentIds.filter((id) => !seen.includes(id)) : [];
    const stillPending = [...new Set([...pending.filter((id) => currentSet.has(id)), ...newlyArrived])];
    const nextSeen = [...new Set([...seen, ...currentIds])].slice(-5000);
    try {
      localStorage.setItem(assemblySeenStorageKey, JSON.stringify(nextSeen));
      localStorage.setItem(assemblyNewStorageKey, JSON.stringify(stillPending));
    } catch {
      // Keep the assembly list usable if browser storage is unavailable.
    }
    setNewAssemblyOrderIds(stillPending);
  }, [activeTab, supplyOrders, assemblySeenStorageKey, assemblyNewStorageKey]);

  const newIdsForGroup = (group: GroupedOrder) =>
    activeTab === 'assembly' ? group.order_ids.filter((id) => newAssemblyOrderIds.includes(id)) : [];

  React.useEffect(() => {
    const handleStickersPrinted = (event: Event) => {
      const detail = (event as CustomEvent<{ ids?: number[]; userId?: string; shopId?: string }>).detail;
      if (detail?.userId !== userId || detail?.shopId !== shopId || !Array.isArray(detail.ids)) return;
      const printedIds = new Set(detail.ids);
      setNewAssemblyOrderIds((current) => {
        const remaining = current.filter((id) => !printedIds.has(id));
        try {
          localStorage.setItem(assemblyNewStorageKey, JSON.stringify(remaining));
        } catch {
          // Keep the visible assembly list usable if browser storage is unavailable.
        }
        return remaining;
      });
    };
    window.addEventListener('wb-stickers-printed', handleStickersPrinted);
    return () => window.removeEventListener('wb-stickers-printed', handleStickersPrinted);
  }, [userId, shopId, assemblyNewStorageKey]);

  const filteredGroups = React.useMemo(() => {
    if (!groupSearchQuery.trim()) return displayGroups;
    const q = groupSearchQuery.toLowerCase();
    return displayGroups.filter((g) => g.title.toLowerCase().includes(q));
  }, [displayGroups, groupSearchQuery]);
  const selectedProductGroup = selectedGroupFilter
    ? displayGroups.find((group) => group.title === selectedGroupFilter)
    : undefined;

  const toggleProductReceived = (title: string) => {
    setReceivedProductGroups((current) => {
      const normalized = title.trim().toLocaleLowerCase();
      const next = current.includes(normalized)
        ? current.filter((item) => item !== normalized)
        : [...current, normalized];
      try {
        localStorage.setItem(receivedGroupsStorageKey, JSON.stringify(next));
      } catch {
        // Keep the current page usable if browser storage is unavailable.
      }
      return next;
    });
  };

  // Click group pill: filters to this group AND selects ONLY this group's orders
  const handleGroupClick = (groupTitle: string, groupOrderIds: number[]) => {
    if (selectedGroupFilter === groupTitle) {
      // Toggle off: show all orders in the current status group.
      setSelectedGroupFilter(null);
      if (onSelectIds) {
        onSelectIds(supplyOrderIds);
      }
    } else {
      // Filter to this group: select ONLY this group's orders
      setSelectedGroupFilter(groupTitle);
      if (onSelectIds) {
        onSelectIds(groupOrderIds);
      }
    }
  };

  const renderOrderCard = (order: Order) => (
    <OrderCard
      key={order.id}
      order={order}
      isSelected={selectedIds.includes(order.id)}
      onToggleSelect={onToggleSelect}
      onPrintSingle={onPrintSingle}
      onPrintProductLabel={onPrintProductLabelSingle}
      onMoveToAssembly={onMoveToAssembly}
      deliveryThresholdHours={deliveryThresholdHours}
    />
  );

  const handleShowAll = () => {
    setSelectedGroupFilter(null);
    if (onSelectIds) {
      onSelectIds(supplyOrderIds);
    }
  };

  // Toggle select all on currently displayed orders
  const handleToggleSelectAll = () => {
    if (isAllDisplayedSelected) {
      // Deselect currently displayed orders
      const remaining = selectedIds.filter((id) => !displayedOrderIds.includes(id));
      if (onSelectIds) {
        onSelectIds(remaining);
      } else {
        onClearSelection();
      }
    } else {
      // Select all currently displayed orders
      const merged = Array.from(new Set([...selectedIds, ...displayedOrderIds]));
      if (onSelectIds) {
        onSelectIds(merged);
      } else {
        onSelectAll();
      }
    }
  };

  return (
    <div className="space-y-4 no-print">
      {/* Action Notification Banner */}
      {processBannerMessage && (
        <div className={`${processBannerTone === 'warning' ? 'bg-amber-50 border-amber-300' : 'bg-emerald-50 border-emerald-300'} border rounded-2xl p-4 flex items-center justify-between gap-3 shadow-sm animate-in fade-in`}>
          <div className={`flex items-center gap-3 ${processBannerTone === 'warning' ? 'text-amber-950' : 'text-emerald-950'} font-bold text-xs sm:text-sm`}>
            <CheckCircle2 className={`w-5 h-5 ${processBannerTone === 'warning' ? 'text-amber-600' : 'text-emerald-600'} shrink-0`} />
            <span>{processBannerMessage}</span>
          </div>
          <button
            onClick={() => setProcessBannerMessage(null)}
            className={`${processBannerTone === 'warning' ? 'text-amber-700 hover:text-amber-950' : 'text-emerald-700 hover:text-emerald-950'} font-bold px-2 py-1`}
          >
            ✕
          </button>
        </div>
      )}

      {/* Top Main Action Bar: TZ Primary Workflow Buttons */}
      {activeTab !== 'excel' && (
        <div className="app-gradient-hero text-white p-4 sm:p-5 rounded-2xl shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-500/30 text-purple-200 border border-purple-400/30 uppercase tracking-wider">
                Модули 1: WB FBS & Алифбо
              </span>
              <span className="text-xs text-purple-200/80 font-medium flex items-center gap-1">
                <ArrowUpDown className="w-3 h-3 text-purple-300" />
                Тартиби алифбо (А-Я) фаъол аст
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-black tracking-tight">
              Коркарди супоришҳо ва Чопи этикеткаҳо (58х40 мм)
            </h2>
            <p className="text-xs text-purple-200/70 max-w-xl">
              Супоришҳо бо номи мол бо тартиби алифбо навъбандӣ шуда, этикеткаҳои PDF айнан ба ҳамин тартиб чоп карда мешаванд.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap w-full md:w-auto">
            {/* 1. Button: Қабули заказҳо аз WB */}
            <button
              onClick={handleAcceptAndProcessWB}
              disabled={isProcessingWb}
              className="flex-1 md:flex-initial px-4 py-2.5 bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-purple-900/40 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              title="Гирифтани заказҳои нав аз WB API, гурӯҳбандӣ бо алифбо ва хуруҷи худкори остатка"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              {isProcessingWb ? 'Қабул шуда истодааст...' : 'Қабули заказҳо аз WB'}
            </button>

            {activeTab === 'new' && <button
              type="button"
              onClick={() => void handleCollectAllNewOrders()}
              disabled={isProcessingWb || isLoading}
              className="flex-1 md:flex-initial px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-lg shadow-emerald-900/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              title="Ҳамаи заказҳои нави WB-ро аз рӯи склад ҷудо карда, барои ҳар склад поставка месозад"
            >
              <PackageCheck className="w-4 h-4" />
              {isProcessingWb ? 'Ҷамъ шуда истодааст...' : 'Собрать все заказы'}
            </button>}

            {/* WB prints only stickers generated for orders already inside a supply. */}
            {activeTab !== 'new' && <button
              onClick={() => onPrintSelected(supplyOrderIds)}
              disabled={supplyOrderIds.length === 0}
              className="flex-1 md:flex-initial px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-900 font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
              title="Гирифтани стикерҳои расмӣ аз WB барои заказҳои дохили поставка"
            >
              <Printer className="w-4 h-4 text-purple-600" />
              {`Стикерҳои расмии WB (${supplyOrderIds.length})`}
            </button>}
          </div>
        </div>
      )}

      {/* Grouped Alphabetical Overview (Гуруҳбандӣ бо тартиби алифбо А-Я) - Таг ба таг */}
      {activeTab !== 'excel' && (displayGroups.length > 0 || activeTab === 'assembly') && (
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 font-bold text-slate-800 text-xs sm:text-sm">
              <Layers className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>{activeTab === 'new' ? 'Молҳои заказҳои нав, гурӯҳбандӣ бо алифбо (А-Я):' : 'Молҳои дохили поставкаҳо, гурӯҳбандӣ бо алифбо (А-Я):'}</span>
              <span className="text-xs font-normal text-slate-500">
                ({displayGroups.length} номгӯй · {supplyOrders.length} заказ · {displayGroups.filter((group) => receivedProductGroups.includes(group.title.trim().toLocaleLowerCase())).length} гирифта шуд
                {activeTab === 'assembly' && newAssemblyOrderIds.length > 0 ? ` · ${newAssemblyOrderIds.length} фармоиши нави сборка` : ''})
              </span>
          </div>

          {activeTab === 'assembly' && supplyOrders.length < orderCounts.assembly && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
              Дар рӯйхати заказҳо {supplyOrders.length} аз {orderCounts.assembly} заказ нишон дода шуд. Маълумоти боқимонда аз Wildberries ҳанӯз нарасидааст; «Янгилаш»-ро пахш кунед.
            </div>
          )}
          {activeTab === 'assembly' && supplyGroupingError && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {supplyGroupingError}
            </div>
          )}

          {displayGroups.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-xs text-slate-600">
              {isLoadingSupplyGrouping || isLoading
                ? 'Фармоишҳои дохили поставкаҳо бор шуда истодаанд…'
                : activeTab === 'new'
                  ? 'Дар рӯйхати заказҳои нав ҳоло фармоиши гурӯҳбандӣшаванда нест.'
                  : supplyGroupingError || 'Дар поставкаҳои фаъол ҳоло фармоиши гурӯҳбандӣшаванда ёфт нашуд. «Янгилаш»-ро пахш кунед ва дубора санҷед.'}
            </div>
          )}

          <div className="flex items-center gap-2 flex-wrap">
              {/* Quick search input */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={groupSearchQuery}
                  onChange={(e) => setGroupSearchQuery(e.target.value)}
                  placeholder="Ҷустуҷӯи номи мол..."
                  className="pl-8 pr-6 py-1.5 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 w-44 sm:w-56"
                />
                {groupSearchQuery && (
                  <button
                    onClick={() => setGroupSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* View toggle: List (Таг ба таг) vs Grid */}
              <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                <button
                  onClick={() => setGroupViewMode('list')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    groupViewMode === 'list'
                      ? 'bg-white text-indigo-700 shadow-xs font-bold'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                  title="Таг ба таг (1 сатрӣ / Рӯйхати амудӣ)"
                >
                  <List className="w-3.5 h-3.5" />
                  <span className="text-[11px]">Таг ба таг</span>
                </button>
                <button
                  onClick={() => setGroupViewMode('grid')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    groupViewMode === 'grid'
                      ? 'bg-white text-indigo-700 shadow-xs font-bold'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                  title="Сетка (Чандсутуна)"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span className="text-[11px]">Сетка</span>
                </button>
              </div>

              {/* Reset to show all */}
              {selectedGroupFilter && (
                <button
                  onClick={handleShowAll}
                  className="text-xs bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold px-3 py-1.5 rounded-xl border border-indigo-200 cursor-pointer transition-colors"
                >
                  Нишон додани ҳама ({supplyOrders.length})
                </button>
              )}
              {selectedProductGroup && (
                <>
                  <button
                    type="button"
                    onClick={() => onPrintProductLabelsSelected(selectedProductGroup.order_ids)}
                    disabled={selectedProductGroup.order_ids.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 transition-colors hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
                    title={`Чопи этикеткаи мол барои гурӯҳи «${selectedProductGroup.title}»`}
                  >
                    <Tag className="h-3.5 w-3.5" />
                    Маркировка ({selectedProductGroup.count})
                  </button>
                  <button
                    type="button"
                    onClick={() => onPrintSelected(selectedProductGroup.order_ids)}
                    disabled={selectedProductGroup.order_ids.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                    title={`Чопи стикери расмии WB барои гурӯҳи «${selectedProductGroup.title}»`}
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Стикер WB ({selectedProductGroup.count})
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Group items container: Stacked vertically without horizontal scrollbar */}
          <div
            className={`max-h-72 sm:max-h-80 overflow-y-auto pr-1 scrollbar-thin ${
              groupViewMode === 'list'
                ? 'flex flex-col gap-1.5'
                : 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2'
            }`}
          >
            {/* All items button */}
            <button
              onClick={handleShowAll}
              className={`p-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between gap-2 cursor-pointer border text-left ${
                !selectedGroupFilter
                  ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs ring-2 ring-indigo-300'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="text-amber-300">★</span>
                <span>{activeTab === 'new' ? 'Ҳамаи молҳои заказҳои нав' : 'Ҳамаи молҳои поставка'}</span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                  !selectedGroupFilter
                    ? 'bg-white/20 text-white'
                    : 'bg-indigo-100 text-indigo-800'
                }`}
              >
                {supplyOrders.length} заказ
              </span>
            </button>

            {filteredGroups.map((g, idx) => {
              const isSelected = selectedGroupFilter === g.title;
              const isReceived = receivedProductGroups.includes(g.title.trim().toLocaleLowerCase());
              const freshIds = newIdsForGroup(g);
              const hasFreshOrders = freshIds.length > 0;
              return (
                <div
                  key={idx}
                  className={`relative rounded-xl transition-all border ${
                    isReceived
                      ? 'border-emerald-400 bg-emerald-50'
                      : isSelected
                      ? 'border-indigo-700 shadow-xs ring-2 ring-indigo-300'
                      : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                  }`}
                >
                  {hasFreshOrders && (
                    <span
                      aria-label="Закази нав аз сборка, стикер ҳанӯз чоп нашудааст"
                      title="Закази нав ба сборка гузашт; стикер ҳанӯз чоп нашудааст"
                      className="absolute right-2 top-2 z-20 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white shadow-sm"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => toggleProductReceived(g.title)}
                    aria-pressed={isReceived}
                    title={isReceived ? 'Бекор кардани қайди гирифта шуд' : 'Ин маҳсулот гирифта шуд'}
                    className={`absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-md p-0.5 transition-colors ${
                      isReceived ? 'text-emerald-600 hover:text-emerald-800' : 'text-slate-400 hover:text-emerald-600'
                    }`}
                  >
                    {isReceived ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGroupClick(g.title, g.order_ids)}
                    title={`${g.title} • Остатка дар амбор: ${g.warehouseStock} ${g.warehouseUnit}`}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl p-2.5 pl-8 text-left text-xs font-semibold transition-all ${
                      isSelected ? 'bg-indigo-600 text-white' : 'text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className={`shrink-0 text-[11px] font-black ${isSelected ? 'text-indigo-200' : 'text-slate-400'}`}>
                        {idx + 1}.
                      </span>
                      <span className="group-product-photo relative flex h-10 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white">
                        {g.photoUrl ? (
                          <img
                            src={g.photoUrl}
                            alt={g.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-contain"
                            onError={(event) => {
                              event.currentTarget.style.display = 'none';
                              const fallback = event.currentTarget.nextElementSibling as HTMLElement | null;
                              if (fallback) fallback.style.display = 'flex';
                            }}
                          />
                        ) : null}
                        <span className="group-product-photo-fallback h-full w-full items-center justify-center text-slate-400" style={{ display: g.photoUrl ? 'none' : 'flex' }}>
                          <PackageOpen className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </span>
                      <span className="flex min-w-0 flex-col leading-tight" title={g.title}>
                        <span className="line-clamp-2 font-bold">{g.title}</span>
                        {g.article && g.article !== g.title && (
                          <span className={`mt-0.5 truncate text-[9px] font-medium ${isSelected ? 'text-indigo-100' : 'text-slate-500'}`}>
                            {g.article}
                          </span>
                        )}
                      </span>
                      {(hasFreshOrders || isReceived) && <span className={`shrink-0 text-[9px] font-bold ${isSelected ? 'text-emerald-200' : 'text-emerald-700'}`}>
                        {hasFreshOrders
                          ? `НАВ · ${freshIds.slice(0, 2).map((id) => `#${id}`).join(', ')}${freshIds.length > 2 ? ` +${freshIds.length - 2}` : ''}`
                          : 'ГИРИФТА ШУД'}
                      </span>}
                    </div>
                    <div className="ml-2 flex shrink-0 items-center gap-1.5">
                      <span className={`rounded-md px-2 py-0.5 text-[10px] font-black ${isSelected ? 'bg-white/20 text-white' : 'bg-indigo-100 text-indigo-800'}`}>
                        {g.count} шт
                      </span>
                      {g.warehouseStock !== undefined && (
                        <span className={`text-[10px] font-bold ${isSelected ? 'text-indigo-200' : g.warehouseStock <= 5 ? 'text-rose-600' : 'text-emerald-600'}`}>
                          (Ост: {g.warehouseStock} {g.warehouseUnit})
                        </span>
                      )}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search and Filters Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl w-full sm:w-auto overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white text-purple-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                {tab.id === 'excel' && <FileSpreadsheet className="mr-1.5 inline h-3.5 w-3.5" aria-hidden="true" />}
                {tab.label}
                {tab.count !== undefined && (
                  <span className={`ml-1.5 inline-flex min-w-5 justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                    activeTab === tab.id ? 'bg-purple-100 text-purple-700' : 'bg-slate-200 text-slate-600'
                  }`}>
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {activeTab !== 'excel' && (
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Ҷустуҷӯ аз рӯи номи мол, №, артикул..."
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
              />
            </div>
          )}
        </div>

        {activeTab !== 'excel' && (
          <div className="flex flex-wrap items-center justify-between pt-2 border-t border-slate-100 text-xs gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={handleToggleSelectAll}
                disabled={displayedOrders.length === 0}
                className="flex items-center gap-1.5 text-slate-700 hover:text-purple-700 font-medium transition-colors disabled:opacity-40 cursor-pointer"
              >
                {isAllDisplayedSelected ? (
                  <CheckSquare className="w-4 h-4 text-purple-600" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400" />
                )}
                {isAllDisplayedSelected ? 'Бекор кардани интихоб' : 'Интихоби ҳама'}
              </button>

              {selectedDisplayedIds.length > 0 && (
                <span className="text-purple-700 font-semibold bg-purple-50 px-2.5 py-0.5 rounded-md border border-purple-200">
                  Интихобшуда: {selectedDisplayedIds.length} аз {displayedOrders.length}
                </span>
              )}
            </div>

            {/* Batch Print Buttons */}
            {selectedDisplayedIds.length > 0 && (
              <div className="flex items-center gap-2 animate-in fade-in">
                {/* Product Label (Маркировка) Batch Button */}
                <button
                  onClick={() => onPrintProductLabelsSelected(selectedDisplayedIds)}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                  title="Чопи этикеткаи мол бо маълумоти пурра аз база (Ном, Вес, Страна, Срок)"
                >
                  <Tag className="w-4 h-4" />
                  Маркировка ({selectedDisplayedIds.length})
                </button>

                {/* WB Sticker Batch Button */}
                <button
                  onClick={() => onPrintSelected(selectedSupplyIds)}
                  disabled={selectedSupplyIds.length === 0}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                  title="Чопи стикерҳои сборочное заданиеи WB"
                >
                  <Printer className="w-4 h-4" />
                  Стикерҳои WB ({selectedSupplyIds.length})
                </button>
              </div>
            )}
          </div>
        )}
        {activeTab === 'complete' && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <label htmlFor="delivery-age-hours" className="text-xs font-semibold text-slate-600">
              Зиёда аз чанд соат дар доставка:
            </label>
            <input
              id="delivery-age-hours"
              type="number"
              min="0"
              step="1"
              value={deliveryHoursInput}
              onChange={(event) => setDeliveryHoursInput(event.target.value)}
              className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-red-400 focus:outline-none focus:ring-2 focus:ring-red-100"
              aria-label="Миқдори соатҳои доставка"
            />
            <span className="text-xs text-slate-500">соат</span>
            <button
              type="button"
              onClick={() => {
                const hours = Number(deliveryHoursInput);
                if (!Number.isFinite(hours) || hours < 0) return;
                setDeliveryThresholdHours(hours);
                setShowOnlyLongDelivery(true);
              }}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-red-700"
            >
              Филтр кардан
            </button>
            {showOnlyLongDelivery && (
              <button
                type="button"
                onClick={() => setShowOnlyLongDelivery(false)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Ҳамаи заказҳоро нишон додан
              </button>
            )}
            <span className="text-xs text-slate-500">
              {showOnlyLongDelivery
                ? `Филтр фаъол: зиёда аз ${deliveryThresholdHours} соат`
                : `Зиёда аз ${deliveryThresholdHours} соат бо сурх нишон дода мешавад`}
            </span>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {activeTab === 'excel' ? (
        <ExcelOrdersView />
      ) : activeTab === 'assembly' ? (
        <SuppliesView
          onSelectSupplyForStickers={(supplyId, oids) => {
            if (oids && oids.length > 0) {
              onPrintSelected(oids);
            } else {
              alert(`Дар поставка ${supplyId} заказҳо ёфт нашуданд ё ба тозагӣ баста шудааст.`);
            }
          }}
        />
      ) : isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="bg-white rounded-xl border border-slate-200 p-4 animate-pulse space-y-3"
            >
              <div className="h-4 bg-slate-200 rounded w-1/3"></div>
              <div className="h-5 bg-slate-200 rounded w-3/4"></div>
              <div className="h-10 bg-slate-100 rounded"></div>
              <div className="h-8 bg-slate-200 rounded"></div>
            </div>
          ))}
        </div>
      ) : displayedOrders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          <div className="w-12 h-12 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto">
            <PackageOpen className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-800">Ягон заказ ёфт нашуд</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {activeTab === 'complete' && showOnlyLongDelivery
              ? `Заказе, ки аз ${deliveryThresholdHours} соат зиёд дар доставка бошад, ёфт нашуд.`
              : searchQuery
              ? `Бо дархости "${searchQuery}" ягон натиҷа ёфт нашуд. Филтрҳоро тоза кунед.`
              : 'Дар ин бахш ҳоло фармоиши фаъол нест. Шумо метавонед бо пахши тугмаи «Қабули заказҳо аз WB» супоришҳои навро гиред.'}
          </p>
        </div>
      ) : activeTab === 'complete' ? (
        <div className="space-y-6">
          {completedSupplyGroups.map(([supplyId, supplyOrders]) => (
            <section key={supplyId} className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                    <Truck className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-800">Поставка · {supplyId}</h3>
                      <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-800">Дар доставка</span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {supplyOrders[0]?.supplyClosedAt
                        ? `Супорида шуд: ${new Date(supplyOrders[0].supplyClosedAt).toLocaleString('tg-TJ', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`
                        : 'Молҳои фиристодашудаи ин поставка'}
                    </p>
                  </div>
                </div>
                <span className="ml-3 shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  {supplyOrders.length} заказ
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {supplyOrders.map(renderOrderCard)}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayedOrders.map(renderOrderCard)}
        </div>
      )}

      {/* Floating Bottom Bar when orders are selected (Matching WB Screenshots 2 & 3) */}
      {selectedDisplayedIds.length > 0 && activeTab !== 'excel' && activeTab !== 'assembly' && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-100 backdrop-blur-md border-2 border-purple-300 dark:border-violet-500/70 rounded-2xl shadow-2xl px-5 py-3 flex flex-wrap items-center gap-3 animate-in fade-in slide-in-from-bottom-4 max-w-[min(92vw,70rem)]">
          <span className="text-xs sm:text-sm font-bold text-slate-800 shrink-0">
            Выбрано {selectedDisplayedIds.length} {selectedDisplayedIds.length === 1 ? 'заказ' : 'заказов'}
          </span>

          <div className="h-4 w-px bg-slate-200 shrink-0" />

          {/* + Новая поставка */}
          <button
            type="button"
            onClick={() => setIsCreateSupplyOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            + Новая поставка
          </button>

          {/* Добавить к созданной */}
          <button
            type="button"
            onClick={() => setIsCreateSupplyOpen(true)}
            className="hidden sm:flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition-all cursor-pointer shrink-0"
          >
            <Share2 className="w-3.5 h-3.5" />
            Добавить к созданной
          </button>

          {/* Чопи стикерҳои WB */}
          <button
            type="button"
            onClick={() => onPrintSelected(selectedSupplyIds)}
            disabled={selectedSupplyIds.length === 0}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl transition-all cursor-pointer shrink-0"
            title="Чопи стикерҳои расмии WB бо QR-код"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Стикерҳои WB</span>
          </button>

          {/* Close selection X button */}
          <button
            type="button"
            onClick={onClearSelection}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer shrink-0 ml-auto"
            title="Бекор кардани интихоб"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Create Supply Modal */}
      <CreateSupplyModal
        isOpen={isCreateSupplyOpen}
        onClose={() => setIsCreateSupplyOpen(false)}
        selectedOrderIds={selectedDisplayedIds}
        onSupplyCreated={() => {
          onClearSelection();
          if (onRefreshOrders) {
            onRefreshOrders();
          }
          onTabChange('assembly');
        }}
      />
    </div>
  );
};
