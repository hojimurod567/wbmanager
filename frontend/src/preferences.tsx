import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type AppLanguage = 'tg' | 'ru' | 'en';
export type AppTheme = 'light' | 'dark';

const translations = {
  tg: {
    home: 'Саҳифаи асосӣ', homeSub: 'Фармоишҳо ва чопи тамғаҳо', warehouse: 'Анбор', warehouseSub: 'Бақия, воридот ва барориш',
    finance: 'Ҳисобот ва молия', financeSub: 'Даромад, хароҷот ва фоида', dashboard: 'Нишондиҳандаҳо', dashboardSub: 'Таҳлил ва омор',
    products: 'Маҳсулот', productsSub: 'Каталог ва тамғаҳо', settings: 'Танзимот', settingsSub: 'Забон ва намуди барнома',
    settingsTitle: 'Танзимоти барнома', settingsDescription: 'Забон ва намуди зоҳирии барномаро интихоб кунед. Интихобҳо худкор нигоҳ дошта мешаванд.',
    language: 'Забони барнома', languageDescription: 'Забони матнҳо ва менюҳоро интихоб кунед.',
    theme: 'Намуди зоҳирӣ', themeDescription: 'Рангҳои равшан ё торикро барои тамоми барнома интихоб кунед.',
    tajik: 'Тоҷикӣ', russian: 'Русский', english: 'English', light: 'Равшан', dark: 'Торик',
    lightDescription: 'Барои муҳити равшан', darkDescription: 'Барои муҳити камнур', saved: 'Танзимот дар ин дастгоҳ нигоҳ дошта мешавад.',
    sqlite: 'Маҳсулот дар база', live: 'Пайваст ба Wildberries', demo: 'Реҷаи намоишӣ',
    homeTitle: 'Саҳифаи асосӣ', homeSubtitle: 'Фармоишҳои FBS ва чопи тамғаҳо',
    warehouseTitle: 'Анбор ва бақияи маҳсулот', warehouseSubtitle: 'Воридот, бақия ва барориши маҳсулот',
    financeTitle: 'Ҳисобот ва молия', financeSubtitle: 'Даромад, хароҷот, ҷарима ва фоида',
    dashboardTitle: 'Нишондиҳандаҳо', dashboardSubtitle: 'Таҳлили фурӯш ва омори маҳсулот',
    productsTitle: 'Идоракунии маҳсулот', productsSubtitle: 'Каталоги маҳсулот ва тамғаҳо',
    ordersTotal: 'Ҳамаи фармоишҳо', ordersNew: 'Нав', ordersAssembly: 'Дар ҷамъоварӣ', ordersDone: 'Иҷрошуда',
    menu: 'Меню', token: 'Танзими токен', sync: 'Сабти маҳсулот ба SQLite', syncing: 'Сабт шуда истодааст…',
    demoSwitch: 'Гузариш ба намоишӣ', liveSwitch: 'Гузариш ба воқеӣ', refresh: 'Навсозӣ', connectionWarning: 'Огоҳии пайвастшавӣ ба Wildberries', footer: 'Барномаи идоракунии фармоишҳо ва чопи тамғаҳои Wildberries (FBS) • SQLite: ',
  },
  ru: {
    home: 'Главная', homeSub: 'Заказы и печать этикеток', warehouse: 'Склад', warehouseSub: 'Остатки, приход и списание',
    finance: 'Отчёты и финансы', financeSub: 'Доходы, расходы и прибыль', dashboard: 'Обзор', dashboardSub: 'Аналитика и статистика',
    products: 'Товары', productsSub: 'Каталог и этикетки', settings: 'Настройки', settingsSub: 'Язык и внешний вид',
    settingsTitle: 'Настройки приложения', settingsDescription: 'Выберите язык и оформление приложения. Настройки сохраняются автоматически.',
    language: 'Язык приложения', languageDescription: 'Выберите язык меню и интерфейса.',
    theme: 'Внешний вид', themeDescription: 'Выберите светлую или тёмную тему для всего приложения.',
    tajik: 'Тоҷикӣ', russian: 'Русский', english: 'English', light: 'Светлая', dark: 'Тёмная',
    lightDescription: 'Для светлого помещения', darkDescription: 'Для работы при слабом освещении', saved: 'Настройки сохранены на этом устройстве.',
    sqlite: 'Товаров в базе', live: 'Подключено к Wildberries', demo: 'Демо-режим',
    homeTitle: 'Главная', homeSubtitle: 'Заказы FBS и печать этикеток',
    warehouseTitle: 'Склад и остатки товаров', warehouseSubtitle: 'Поступление, остатки и списание товаров',
    financeTitle: 'Отчёты и финансы', financeSubtitle: 'Доходы, расходы, штрафы и прибыль',
    dashboardTitle: 'Обзор', dashboardSubtitle: 'Аналитика продаж и статистика товаров',
    productsTitle: 'Управление товарами', productsSubtitle: 'Каталог товаров и этикетки',
    ordersTotal: 'Всего заказов', ordersNew: 'Новые', ordersAssembly: 'На сборке', ordersDone: 'Выполнено',
    menu: 'Меню', token: 'Настроить токен', sync: 'Сохранить товары в SQLite', syncing: 'Сохранение…',
    demoSwitch: 'Перейти в демо', liveSwitch: 'Перейти в рабочий режим', refresh: 'Обновить', connectionWarning: 'Проблема подключения к Wildberries', footer: 'Управление заказами и печать этикеток Wildberries (FBS) • SQLite: ',
  },
  en: {
    home: 'Home', homeSub: 'Orders and label printing', warehouse: 'Warehouse', warehouseSub: 'Stock, receiving and dispatch',
    finance: 'Reports & Finance', financeSub: 'Income, expenses and profit', dashboard: 'Overview', dashboardSub: 'Analytics and statistics',
    products: 'Products', productsSub: 'Catalog and labels', settings: 'Settings', settingsSub: 'Language and appearance',
    settingsTitle: 'App settings', settingsDescription: 'Choose the app language and appearance. Your choices are saved automatically.',
    language: 'App language', languageDescription: 'Choose the language used in menus and interface.',
    theme: 'Appearance', themeDescription: 'Choose a light or dark theme for the entire app.',
    tajik: 'Тоҷикӣ', russian: 'Русский', english: 'English', light: 'Light', dark: 'Dark',
    lightDescription: 'For a bright environment', darkDescription: 'For low-light environments', saved: 'Settings are saved on this device.',
    sqlite: 'Products in database', live: 'Connected to Wildberries', demo: 'Demo mode',
    homeTitle: 'Home', homeSubtitle: 'FBS orders and label printing',
    warehouseTitle: 'Warehouse and stock', warehouseSubtitle: 'Receive, track and dispatch products',
    financeTitle: 'Reports & Finance', financeSubtitle: 'Income, expenses, penalties and profit',
    dashboardTitle: 'Overview', dashboardSubtitle: 'Sales analytics and product statistics',
    productsTitle: 'Product management', productsSubtitle: 'Product catalog and labels',
    ordersTotal: 'Total orders', ordersNew: 'New', ordersAssembly: 'In assembly', ordersDone: 'Completed',
    menu: 'Menu', token: 'Set token', sync: 'Save products to SQLite', syncing: 'Saving…',
    demoSwitch: 'Switch to demo', liveSwitch: 'Switch to live mode', refresh: 'Refresh', connectionWarning: 'Wildberries connection warning', footer: 'Wildberries (FBS) order management and label printing • SQLite: ',
  },
} satisfies Record<AppLanguage, Record<string, string>>;

interface Preferences {
  language: AppLanguage;
  theme: AppTheme;
  setLanguage: (language: AppLanguage) => void;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
  t: (key: keyof typeof translations.tg) => string;
}

const PreferencesContext = createContext<Preferences | null>(null);

function storedChoice<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value && allowed.includes(value as T) ? value as T : fallback;
  } catch { return fallback; }
}

export const PreferencesProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [language, setLanguage] = useState<AppLanguage>(() => storedChoice('wb-manager-language', ['tg', 'ru', 'en'], 'tg'));
  const [theme, setThemeState] = useState<AppTheme>(() => storedChoice('wb-manager-theme', ['light', 'dark'], 'dark'));
  const setTheme = useCallback((nextTheme: AppTheme) => {
    document.documentElement.classList.toggle('dark', nextTheme === 'dark');
    document.documentElement.style.colorScheme = nextTheme;
    document.documentElement.dataset.theme = nextTheme;
    try { localStorage.setItem('wb-manager-theme', nextTheme); } catch { /* Theme still updates for this session. */ }
    setThemeState(nextTheme);
  }, []);
  const toggleTheme = useCallback(() => {
    setTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark');
  }, [setTheme]);
  useEffect(() => {
    document.documentElement.lang = language === 'tg' ? 'tg' : language;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('wb-manager-language', language);
      localStorage.setItem('wb-manager-theme', theme);
    } catch { /* The app still works when browser storage is unavailable. */ }
  }, [language, theme]);
  const value = useMemo<Preferences>(() => ({
    language, theme, setLanguage, setTheme, toggleTheme,
    t: (key) => translations[language][key] || translations.tg[key],
  }), [language, theme, setTheme, toggleTheme]);
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
};

export function usePreferences(): Preferences {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error('usePreferences must be used within PreferencesProvider');
  return context;
}
