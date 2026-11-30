import type { AppSettings, Order, OrdersResponse, Sticker, ProductLabel, ProductProfitRow, ProductProfitSummary } from '../types';

export interface MarketProduct {
  id: number;
  name: string;
  brand: string;
  seller: string;
  seller_id?: string | number;
  price: number;
  old_price: number;
  rating: number;
  reviews: number;
  stock: number;
  url: string;
  image: string;
  category?: string;
  recommendation_score?: number | null;
}

export interface WbNicheCategory { id: string; name: string; path: string; url: string; shard: string; query: string; children_count: number; available: boolean }
export interface WbNicheAnalysis {
  category: string;
  sample_pages: number;
  sample_count: number;
  metrics: {
    catalog_products_sampled: number;
    active_sellers_sampled: number;
    unique_brands_sampled: number;
    in_stock_products: number;
    in_stock_percent: number;
    average_price: number;
    average_rating: number;
    average_reviews: number;
    review_total_in_sample: number;
    stock_value_estimate: number;
    products_with_sales_percent: number | null;
    products_with_sales_known: number;
  };
  top_brands: { name: string; products: number }[];
  products: MarketProduct[];
  notice: string;
}
export interface WbReviewAnalysis {
  nm_id: number;
  feedback_count: number;
  sample_count: number;
  positive: number;
  neutral: number;
  negative: number;
  positive_percent: number;
  negative_percent: number;
  complaint_themes: { name: string; count: number }[];
  reviews: { rating: number; text: string; pros: string; cons: string; date: string }[];
  notice: string;
}

export interface AdvertisingSettings {
  strategy: 'economy' | 'max_impressions' | 'top3';
  only_reduce: boolean;
  max_items_per_run: number;
  max_bid_kopecks: number;
  min_change_kopecks: number;
}

export interface AdvertisingCampaign {
  id: number;
  name: string;
  status?: number;
  type?: number;
  bid_type?: string;
  products_count: number;
  placements: { nm_id: number; placement: string; current_bid_kopecks: number }[];
}

export interface AdvertisingCampaignCounts {
  all: number;
  by_status: { status: number; name: string; count: number }[];
  groups: { status: number; status_name: string; type: number | null; count: number; last_change?: string | null }[];
}

export interface AdvertisingCampaignStats {
  campaign_id: number;
  views: number;
  clicks: number;
  orders: number;
  spend: number;
  sum_price: number;
  add_to_cart: number;
}

export interface AdvertisingDailyStats extends Omit<AdvertisingCampaignStats, 'campaign_id'> {
  date: string;
}

export interface AdvertisingRun {
  dry_run: boolean;
  checked: number;
  changed: number;
  skipped: number;
  errors: number;
  items: { campaign_id: number; campaign_name?: string; nm_id: number; placement: string; current_bid_kopecks: number; target_bid_kopecks: number | null; reason: string }[];
}

const BASE_URL = '/api';
let activeShopId = '';

export const setActiveShopId = (shopId: string) => {
  activeShopId = shopId;
};

const apiFetch = (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input), window.location.origin);
  if (activeShopId && url.pathname.startsWith(BASE_URL) && !url.pathname.startsWith(`${BASE_URL}/auth/shops`)) {
    url.searchParams.set('shop_id', activeShopId);
  }
  return fetch(url.pathname + url.search, { credentials: 'include', ...init });
};

export const api = {
  async upscaleProductImage(file: File, scale: 2 | 4): Promise<{ blob: Blob; width: number; height: number; originalWidth: number; originalHeight: number; processedWidth: number; processedHeight: number }> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('scale', String(scale));
    const res = await apiFetch(`${BASE_URL}/image-tools/upscale`, { method: 'POST', body: formData });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.detail || 'Аксро беҳтар кардан нашуд');
    }
    return {
      blob: await res.blob(),
      width: Number(res.headers.get('X-Image-Width')),
      height: Number(res.headers.get('X-Image-Height')),
      originalWidth: Number(res.headers.get('X-Image-Original-Width')),
      originalHeight: Number(res.headers.get('X-Image-Original-Height')),
      processedWidth: Number(res.headers.get('X-Image-Processed-Width')),
      processedHeight: Number(res.headers.get('X-Image-Processed-Height')),
    };
  },
  async getAdvertisingTokenStatus(): Promise<{ has_promotion_token: boolean; promotion_token_masked: string; has_marketplace_token: boolean; token_type: string; promotion_scope: boolean; read_only: boolean; expired: boolean }> {
    const res = await apiFetch(`${BASE_URL}/advertising/token`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Ҳолати токени реклама гирифта нашуд');
    return data;
  },
  async saveAdvertisingToken(token: string): Promise<{ has_promotion_token: boolean; promotion_token_masked: string; message: string }> {
    const res = await apiFetch(`${BASE_URL}/advertising/token`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Токени реклама сабт нашуд');
    return data;
  },
  async getAdvertisingSettings(): Promise<AdvertisingSettings> {
    const res = await apiFetch(`${BASE_URL}/advertising/settings`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Танзимоти реклама гирифта нашуданд');
    return data;
  },
  async saveAdvertisingSettings(settings: AdvertisingSettings): Promise<AdvertisingSettings> {
    const res = await apiFetch(`${BASE_URL}/advertising/settings`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Танзимоти реклама сабт нашуданд');
    return data;
  },
  async getAdvertisingCampaigns(): Promise<{ campaigns: AdvertisingCampaign[]; count: number }> {
    const res = await apiFetch(`${BASE_URL}/advertising/campaigns`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Маъракаҳои реклама гирифта нашуданд');
    return data;
  },
  async getAdvertisingCampaignCounts(): Promise<AdvertisingCampaignCounts> {
    const res = await apiFetch(`${BASE_URL}/advertising/campaign-counts`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Омори маъракаҳои реклама гирифта нашуд');
    return data;
  },
  async runAdvertising(apply = false, campaignIds: number[] = []): Promise<AdvertisingRun> {
    const res = await apiFetch(`${BASE_URL}/advertising/run`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ apply, campaign_ids: campaignIds }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Таҳлили бид иҷро нашуд');
    return data;
  },
  async getAdvertisingReport(days = 7): Promise<{ actions: (AdvertisingRun & { created_at: number })[] }> {
    const res = await apiFetch(`${BASE_URL}/advertising/report?days=${days}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Ҳисоботи реклама гирифта нашуд');
    return data;
  },
  async getAdvertisingStats(days = 7, campaignIds: number[] = []): Promise<{ days: number; campaigns: AdvertisingCampaignStats[]; daily: AdvertisingDailyStats[] }> {
    const params = new URLSearchParams({ days: String(days) });
    if (campaignIds.length) params.set('campaign_ids', campaignIds.join(','));
    const res = await apiFetch(`${BASE_URL}/advertising/stats?${params}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Омори реклама гирифта нашуд');
    return data;
  },
  async setAdvertisingDailyLimits(campaignIds: number[], enabled: boolean, dailyLimitRub?: number): Promise<any> {
    const res = await apiFetch(`${BASE_URL}/advertising/daily-limits`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ campaign_ids: campaignIds, enabled, daily_limit_rub: dailyLimitRub }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Лимити рӯзона нав нашуд');
    return data;
  },
  async searchMarket(query: string, page = 1): Promise<{ query: string; page: number; total: number; has_more: boolean; products: MarketProduct[]; notice: string; source?: string }> {
    const params = new URLSearchParams({ query, page: String(page) });
    const res = await apiFetch(`${BASE_URL}/market-research/search?${params}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Ҷустуҷӯи Wildberries иҷро нашуд');
    }
    return res.json();
  },

  async getMarketRecommendations(): Promise<{ products: MarketProduct[]; updated_at: number; cached: boolean; notice: string }> {
    const res = await apiFetch(`${BASE_URL}/market-research/recommendations`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Тавсияҳои Wildberries гирифта нашуданд');
    }
    return res.json();
  },

  async getWbNicheCategories(root = 'top'): Promise<{ categories: WbNicheCategory[]; truncated: boolean; notice: string }> {
    const params = new URLSearchParams({ root, max_depth: '2' });
    const res = await apiFetch(`${BASE_URL}/market-research/categories?${params}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Категорияҳои WB гирифта нашуданд');
    return data;
  },

  async analyzeWbNiche(category: WbNicheCategory, pages = 3): Promise<WbNicheAnalysis> {
    const params = new URLSearchParams({ shard: category.shard, category_query: category.query, category_name: category.path, pages: String(pages) });
    const res = await apiFetch(`${BASE_URL}/market-research/niche?${params}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Таҳлили категорияи WB иҷро нашуд');
    return data;
  },

  async analyzeWbProductReviews(nmId: number): Promise<WbReviewAnalysis> {
    const res = await apiFetch(`${BASE_URL}/market-research/reviews/${nmId}?limit=100`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Таҳлили отзывҳои мол иҷро нашуд');
    return data;
  },

  async getOrderStatusStats(): Promise<{ total?: number; new: number; assembly: number; complete?: number }> {
    const res = await apiFetch(`${BASE_URL}/orders/stats`);
    if (!res.ok) throw new Error('Ҳисобҳои статус аз WB гирифта нашуданд');
    return res.json();
  },

  async getSettings(): Promise<AppSettings> {
    const res = await apiFetch(`${BASE_URL}/settings`);
    if (!res.ok) throw new Error('Хатогӣ ҳангоми гирифтани танзимот');
    return res.json();
  },

  async updateSettings(payload: Partial<AppSettings>): Promise<any> {
    const res = await apiFetch(`${BASE_URL}/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Хатогӣ ҳангоми сабти танзимот');
    return res.json();
  },

  async testToken(token: string): Promise<{ valid: boolean; message: string; warehouses?: any[] }> {
    const res = await apiFetch(`${BASE_URL}/settings/test-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми санҷиши токен');
    }
    return res.json();
  },

  async getOrders(status?: string, search?: string): Promise<OrdersResponse> {
    const params = new URLSearchParams();
    if (status && status !== 'all') params.append('status', status);
    if (search) params.append('search', search);

    const res = await apiFetch(`${BASE_URL}/orders?${params.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми гирифтани рӯйхати заказҳо');
    }
    return res.json();
  },

  async getStickers(
    orderIds: number[],
    type: string = 'svg',
    width: number = 58,
    height: number = 40
  ): Promise<{ stickers: Sticker[]; count: number; is_mock: boolean }> {
    const res = await apiFetch(`${BASE_URL}/stickers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orders: orderIds,
        type,
        width,
        height,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми гирифтани этикеткаҳо');
    }
    return res.json();
  },

  async updateOrderStatus(orderId: number, newStatus: string): Promise<any> {
    const res = await apiFetch(`${BASE_URL}/orders/${orderId}/status?new_status=${newStatus}`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error('Хатогӣ ҳангоми ивази статус');
    return res.json();
  },

  async syncAllProductsToSqlite(): Promise<{
    status: string;
    synced_count: number;
    total_in_db: number;
    message: string;
  }> {
    const res = await apiFetch(`${BASE_URL}/products/sync-all`, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми синхронизатсияи молҳо ба SQLite');
    }
    return res.json();
  },

  async getProductLabels(
    orderIds: number[],
    packagingDate?: string,
    productionYear?: string,
    orderDetails: Order[] = []
  ): Promise<{ labels: ProductLabel[]; count: number; packagingDate: string }> {
    const res = await apiFetch(`${BASE_URL}/products/labels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orders: orderIds,
        packagingDate,
        productionYear,
        orderDetails,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми тавлиди маркировкаи мол');
    }
    return res.json();
  },

  async generateProductLabelsPdf(
    orderIds: number[],
    packagingDate?: string,
    productionYear?: string
  ): Promise<Blob> {
    const res = await apiFetch(`${BASE_URL}/products/labels-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orders: orderIds,
        packagingDate,
        productionYear,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми сохтани PDF-и этикеткаҳо');
    }
    return res.blob();
  },

  async getSqliteProducts(): Promise<{ products: any[]; total: number }> {
    const res = await apiFetch(`${BASE_URL}/products`);
    if (!res.ok) throw new Error('Хатогӣ ҳангоми дарёфти молҳо аз SQLite');
    return res.json();
  },

  async createProduct(productData: any): Promise<any> {
    const res = await apiFetch(`${BASE_URL}/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(productData),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми илова кардани мол');
    }
    return res.json();
  },

  async updateProduct(nmId: number, fields: any): Promise<any> {
    const res = await apiFetch(`${BASE_URL}/products/${nmId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми тағйири маълумоти мол');
    }
    return res.json();
  },

  async deleteProduct(nmId: number): Promise<any> {
    const res = await apiFetch(`${BASE_URL}/products/${nmId}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми ҳазфи мол');
    }
    return res.json();
  },

  async generateSingleProductPdf(nmId: number, packagingDate?: string, quantity = 1, productionDate?: string): Promise<Blob> {
    const params = new URLSearchParams({ quantity: String(quantity) });
    if (packagingDate) params.set('packaging_date', packagingDate);
    if (productionDate) params.set('production_date', productionDate);
    const url = `${BASE_URL}/products/${nmId}/label-pdf?${params.toString()}`;
    const res = await apiFetch(url, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми сохтани PDF-и этикетка');
    }
    return res.blob();
  },

  async importProductsFromExcel(file?: File): Promise<{ status: string; imported_count: number; total_in_db: number; message: string }> {
    let res: Response;
    if (file) {
      const formData = new FormData();
      formData.append('file', file);
      res = await apiFetch(`${BASE_URL}/products/import-excel`, {
        method: 'POST',
        body: formData,
      });
    } else {
      res = await apiFetch(`${BASE_URL}/products/import-excel`, {
        method: 'POST',
      });
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми воридоти молҳо аз Excel');
    }
    return res.json();
  },

  async uploadExcelOrders(file: File): Promise<{ status: string; message: string; count: number }> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiFetch(`${BASE_URL}/excel/upload`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми боркунии файли Excel');
    }
    return res.json();
  },

  async getExcelOrders(limit: number = 100, offset: number = 0, search?: string): Promise<{ status: string; total: number; count: number; data: any[] }> {
    const params = new URLSearchParams();
    params.append('limit', limit.toString());
    params.append('offset', offset.toString());
    if (search) params.append('search', search);

    const res = await apiFetch(`${BASE_URL}/excel/orders?${params.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми гирифтани заказҳои Excel');
    }
    return res.json();
  },

  async generateExcelPdfLabels(ids: number[], packagingDate?: string): Promise<Blob> {
    const res = await apiFetch(`${BASE_URL}/excel/generate-from-db`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids, packagingDate }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми сохтани PDF');
    }
    return res.blob();
  },

  async generateExcelPdfFromUpload(file: File, packagingDate?: string): Promise<Blob> {
    const formData = new FormData();
    formData.append('file', file);
    const url = packagingDate ? `${BASE_URL}/excel/generate-labels?packaging_date=${encodeURIComponent(packagingDate)}` : `${BASE_URL}/excel/generate-labels`;
    const res = await apiFetch(url, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми тавлиди PDF аз Excel');
    }
    return res.blob();
  },

  async clearExcelOrders(): Promise<{ status: string; message: string }> {
    const res = await apiFetch(`${BASE_URL}/excel/orders`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Хатогӣ ҳангоми тоза кардани базаи Excel');
    return res.json();
  },

  async getWarehouseStock(): Promise<{ products: any[]; summary: any }> {
    const res = await apiFetch(`${BASE_URL}/warehouse/stock`);
    if (!res.ok) throw new Error('Хатогӣ ҳангоми дарёфти остаткаи амбор');
    return res.json();
  },

  async getWarehouseShops(): Promise<{ shops: Array<{ id: string; name: string; token_hint: string; finance_token_hint?: string | null; enabled: boolean }> }> {
    const res = await apiFetch(`${BASE_URL}/warehouse/shops`);
    if (!res.ok) throw new Error('Хатогӣ ҳангоми гирифтани рӯйхати мағозаҳо');
    return res.json();
  },

  async addWarehouseShop(payload: { name: string; token: string; finance_token?: string }): Promise<any> {
    const res = await apiFetch(`${BASE_URL}/warehouse/shops`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми пайваст кардани мағоза');
    }
    return res.json();
  },

  async deleteWarehouseShop(shopId: string): Promise<void> {
    const res = await apiFetch(`${BASE_URL}/warehouse/shops/${encodeURIComponent(shopId)}`, { method: 'DELETE' });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми нест кардани мағоза');
    }
  },

  async saveWarehouseShopFinanceToken(shopId: string, finance_token: string): Promise<any> {
    const res = await apiFetch(`${BASE_URL}/warehouse/shops/${encodeURIComponent(shopId)}/finance-token`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ finance_token }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми сабти токени «Финансы»');
    }
    return res.json();
  },

  async addWarehouseReceipt(payload: {
    product_name: string;
    quantity: number;
    purchase_price: number;
    production_date: string;
    unit?: string;
    article?: string;
    supplier?: string;
    note?: string;
    articles?: Array<{ article: string; weight_kg: number; note?: string }>;
  }): Promise<any> {
    const res = await apiFetch(`${BASE_URL}/warehouse/receipt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми воридоти бор');
    }
    return res.json();
  },

  async autoDeductWarehouse(orderIds?: number[]): Promise<any> {
    const res = await apiFetch(`${BASE_URL}/warehouse/auto-deduct`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_ids: orderIds }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми списании бор');
    }
    return res.json();
  },

  async getWarehouseHistory(): Promise<any> {
    const res = await apiFetch(`${BASE_URL}/warehouse/history`);
    if (!res.ok) throw new Error('Хатогӣ ҳангоми дарёфти таърихи амбор');
    return res.json();
  },

  async resetWarehouse(): Promise<any> {
    const res = await apiFetch(`${BASE_URL}/warehouse/reset`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error('Хатогӣ ҳангоми бозсозии амбор');
    return res.json();
  },

  async acceptAndProcessOrders(): Promise<{
    success: boolean;
    orders_count: number;
    deductions_count: number;
    deduction_details: any[];
    message: string;
    orders: any[];
  }> {
    const res = await apiFetch(`${BASE_URL}/orders/accept-and-process`, {
      method: 'POST',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми қабул ва коркарди заказҳо');
    }
    return res.json();
  },

  async generateSortedStickersPdf(orderIds?: number[]): Promise<Blob> {
    const res = await apiFetch(`${BASE_URL}/stickers/pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orders: orderIds }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми тавлиди PDF-и этикеткаҳо');
    }
    return res.blob();
  },

  async loadLocalExcelOrders(): Promise<{ status: string; imported_total: number; loaded_files: string[]; message: string }> {
    const res = await apiFetch(`${BASE_URL}/excel/load-local`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error('Хатогӣ ҳангоми хондани файлҳои маҳаллӣ');
    return res.json();
  },

  // ── Finance & Accounting API Methods ────────────────────────────
  async getAccountBalance(): Promise<{ balance: any; is_mock: boolean; has_token: boolean; error?: string; token_required?: boolean; message?: string }> {
    const res = await apiFetch(`${BASE_URL}/finance/balance`);
    if (!res.ok) throw new Error('Хатогӣ ҳангоми гирифтани баланси фурӯшанда');
    return res.json();
  },

  async getSalesReports(params?: { date_from?: string; date_to?: string; period?: string; limit?: number }): Promise<{ reports: any[]; is_mock: boolean; has_token: boolean; notice?: string; error?: string; status_code?: number; is_cached?: boolean }> {
    const res = await apiFetch(`${BASE_URL}/finance/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params || {}),
    });
    if (!res.ok) throw new Error('Хатогӣ ҳангоми гирифтани ҳисоботи фурӯш');
    return res.json();
  },

  async getSalesTrend(scope: 'daily' | 'weekly' | 'annually'): Promise<{ scope: string; points: Array<{ label: string; key: string; value: number; previous_value: number }>; total: number; previous_total: number; change_pct: number | null; is_mock: boolean; has_data: boolean; notice?: string }> {
    const res = await apiFetch(`${BASE_URL}/finance/sales-trend?scope=${scope}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Ҳисоботи фурӯш бор нашуд');
    }
    return res.json();
  },

  async getReportDetails(reportId: number, limit = 1000, rrdId = 0): Promise<{ rows: any[]; is_mock: boolean; report_id: number; count?: number }> {
    const res = await apiFetch(`${BASE_URL}/finance/report/${reportId}/details?limit=${limit}&rrd_id=${rrdId}`, {
      method: 'POST',
    });
    if (!res.ok) throw new Error('Хатогӣ ҳангоми гирифтани тафсилоти ҳисобот');
    return res.json();
  },

  async getAllReportDetails(reportId: number): Promise<{ rows: any[]; is_mock: boolean; report_id: number; count?: number; truncated?: boolean }> {
    const all: any[] = [];
    let rrdId = 0;
    let pages = 0;
    while (pages < 10) {
      const result = await api.getReportDetails(reportId, 1000, rrdId);
      const rows = result.rows || [];
      all.push(...rows);
      if (rows.length < 1000) return { ...result, rows: all, count: all.length };
      const lastRrdId = Number(rows[rows.length - 1]?.rrdId || 0);
      if (!lastRrdId || lastRrdId <= rrdId) return { ...result, rows: all, count: all.length, truncated: true };
      rrdId = lastRrdId;
      pages += 1;
    }
    return { rows: all, is_mock: false, report_id: reportId, count: all.length, truncated: true };
  },

  async getUnitEconomics(params?: { search?: string; category?: string; limit?: number; offset?: number }): Promise<any> {
    const q = new URLSearchParams();
    if (params?.search) q.append('search', params.search);
    if (params?.category) q.append('category', params.category);
    if (params?.limit) q.append('limit', String(params.limit));
    if (params?.offset) q.append('offset', String(params.offset));

    const res = await apiFetch(`${BASE_URL}/finance/unit-economics?${q.toString()}`);
    if (!res.ok) throw new Error('Хатогӣ ҳангоми гирифтани маълумоти юнит-экономика');
    return res.json();
  },

  async getProductProfit(params: { date_from: string; date_to: string; period?: string; refresh?: boolean }): Promise<{
    rows: ProductProfitRow[];
    summary: ProductProfitSummary;
    is_mock: boolean;
    is_cached: boolean;
    has_actuals: boolean;
    date_from: string;
    date_to: string;
    notice?: string;
  }> {
    const q = new URLSearchParams({ date_from: params.date_from, date_to: params.date_to });
    if (params.period) q.set('period', params.period);
    if (params.refresh) q.set('refresh', 'true');
    const res = await apiFetch(`${BASE_URL}/finance/product-profit?${q.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Не удалось загрузить финансы по товарам');
    }
    return res.json();
  },

  async saveFinanceToken(token: string): Promise<{ success: boolean; message: string; balance?: any; status_code?: number }> {
    const res = await apiFetch(`${BASE_URL}/finance/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wb_finance_token: token }),
    });
    if (!res.ok) throw new Error('Хатогӣ ҳангоми сабти токени Финансы');
    return res.json();
  },

  // ── Supplies (Поставки) API ──────────────────────────────────────────────
  async getSupplies(activeOnly: boolean = false): Promise<{ supplies: any[]; is_mock: boolean }> {
    const res = await apiFetch(`${BASE_URL}/supplies${activeOnly ? '?active_only=true' : ''}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Ошибка при получении поставок');
    }
    return res.json();
  },

  async getSupplyOrders(supplyId: string): Promise<{
    supply_id: string;
    order_ids: number[];
    orders: Order[];
    orders_count: number;
    unresolved_count: number;
    is_mock: boolean;
  }> {
    const res = await apiFetch(`${BASE_URL}/supplies/${encodeURIComponent(supplyId)}/orders`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || `Заказҳои поставкаи ${supplyId} гирифта нашуданд`);
    return data;
  },

  async setSupplyExpiration(supplyId: string, expirationDate: string): Promise<{
    supply_id: string;
    expiration_date: string;
    total: number;
    updated: number;
    failed: { order_id: number; error: string }[];
    message: string;
  }> {
    const res = await apiFetch(`${BASE_URL}/supplies/${encodeURIComponent(supplyId)}/expiration`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ expiration_date: expirationDate }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Срок годност сабт нашуд');
    return data;
  },

  async createSupply(name?: string): Promise<{ id: string; name: string; is_mock: boolean }> {
    const res = await apiFetch(`${BASE_URL}/supplies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name || '' }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми эҷоди поставка');
    }
    return res.json();
  },

  async createSupplyAndAddOrders(orderIds: number[], name?: string): Promise<{
    supply_id: string;
    name: string;
    orders_added: number;
    order_ids: number[];
    is_mock: boolean;
    message: string;
  }> {
    const res = await apiFetch(`${BASE_URL}/supplies/create-and-add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_ids: orderIds, name: name || '' }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми эҷоди поставка');
    }
    return res.json();
  },

  async collectAllNewOrdersByWarehouse(): Promise<{
    orders_count: number;
    orders_added: number;
    warehouse_count: number;
    created_count: number;
    reused_count: number;
    failed_count: number;
    skipped_count: number;
    skipped_order_ids: number[];
    groups: { warehouse_id: string; warehouse_name: string; supply_id: string | null; supply_created?: boolean; orders_count: number; orders_added: number; orders_already_present?: number; error: string | null }[];
    message: string;
  }> {
    const res = await apiFetch(`${BASE_URL}/supplies/collect-all`, { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Хатогӣ ҳангоми ҷамъ кардани ҳамаи заказҳои нав');
    return data;
  },

  async addOrdersToSupply(supplyId: string, orderIds: number[]): Promise<{ supply_id: string; orders_added: number; message: string }> {
    const res = await apiFetch(`${BASE_URL}/supplies/${supplyId}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_ids: orderIds }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми илова кардани заказ ба поставка');
    }
    return res.json();
  },

  async getSupplyBarcode(supplyId: string, type: string = 'svg'): Promise<{ supply_id: string; file: string; type: string }> {
    const res = await apiFetch(`${BASE_URL}/supplies/${supplyId}/barcode?barcode_type=${type}`);
    if (!res.ok) throw new Error('Хатогӣ ҳангоми гирифтани QR поставка');
    return res.json();
  },

  async deliverSupply(supplyId: string): Promise<{ supply_id: string; status: string; message: string }> {
    const res = await apiFetch(`${BASE_URL}/supplies/${supplyId}/deliver`, {
      method: 'PATCH',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Хатогӣ ҳангоми фиристодани поставка');
    }
    return res.json();
  },
};
