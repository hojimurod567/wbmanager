export interface Order {
  id: number;
  rid: string;
  createdAt: string;
  warehouseId: number;
  warehouseName: string;
  supplyId: string | null;
  supplyClosedAt?: string;
  article: string;
  title: string;
  photoUrl?: string;
  nmId?: number;
  colorCode: string;
  size: string;
  price: number;
  convertedPrice: number;
  skus: string[];
  orderUid: string;
  status: 'new' | 'assembly' | 'complete' | 'cancel' | string;
  statusText: string;
  partA: string;
  partB: string;
  deliveryType?: string;
  warehouseStock?: number;
  warehouseUnit?: string;
  warehouseProductName?: string;
  isDeducted?: boolean;
}

export interface GroupedOrder {
  title: string;
  count: number;
  order_ids: number[];
  article: string;
  photoUrl?: string;
  warehouseStock: number;
  warehouseUnit: string;
  isDeducted: boolean;
}

export interface Sticker {
  orderId: number;
  partA: string;
  partB: string;
  barcode: string;
  file: string; // base64 string
  qrCode?: string; // base64 QR code image
  article?: string;
  title?: string;
  photoUrl?: string;
  size?: string;
  color?: string;
  type?: string;
}

export interface ProductLabel {
  orderId: number;
  nmId: number;
  title: string;
  country: string;
  weight: string;
  shelfLife: string;
  productionYear: string;
  packagingDate: string;
  email: string;
  website: string;
  barcode: string;
  partA: string;
  partB: string;
  photoUrl?: string;
}

export interface AppSettings {
  has_token: boolean;
  token_masked: string;
  raw_token: string;
  wb_token?: string;
  wb_content_token?: string;
  has_content_token?: boolean;
  content_token_masked?: string;
  wb_finance_token?: string;
  demo_mode: boolean;
  label_width: number;
  label_height: number;
  auto_refresh_seconds: number;
}

export interface OrdersResponse {
  orders: Order[];
  grouped?: GroupedOrder[];
  stats: {
    total: number;
    new: number;
    assembly: number;
    complete: number;
  };
  is_mock: boolean;
  error?: string;
}

export interface WarehouseProduct {
  id: number;
  name: string;
  article: string;
  barcode: string;
  unit: string;
  stock: number;
  unit_weight: number;
  last_purchase_price: number;
  last_production_date: string;
  updated_at: string;
}

export interface WarehouseSummary {
  total_products: number;
  total_stock: number;
  receipts_count: number;
  receipts_total_qty: number;
  receipts_total_sum: number;
  deductions_count: number;
  deductions_total_qty: number;
}

export interface WarehouseReceipt {
  id: number;
  product_name: string;
  quantity: number;
  unit: string;
  purchase_price: number;
  production_date: string;
  supplier?: string;
  note?: string;
  created_at: string;
}

export interface WarehouseDeduction {
  id: number;
  product_name: string;
  order_id: number;
  quantity: number;
  unit: string;
  reason: string;
  created_at: string;
}

export interface WarehouseHistoryResponse {
  receipts: WarehouseReceipt[];
  deductions: WarehouseDeduction[];
}

export interface ExcelOrder {
  id: number;
  task_id?: string;
  nm_id?: string;
  vendor_code: string;
  title: string;
  country?: string;
  weight?: string;
  shelf_life?: string;
  price: string;
  currency: string;
  sticker: string;
  barcode: string;
  quantity: number;
  size?: string;
  color?: string;
  created_at: string;
}

export interface ProductItem {
  nm_id: number;
  vendor_code?: string;
  title: string;
  country?: string;
  weight?: string;
  shelf_life?: string;
  production_date?: string;
  composition?: string;
  brand?: string;
  email?: string;
  website?: string;
  photo_url?: string;
  barcode?: string;
  updated_at?: string;
}

// ── Finance & Accounting Types ──────────────────────────────────
export interface AccountBalance {
  currency: string;
  current: number;
  for_withdraw: number;
}

export interface SalesReportSummary {
  reportId: number;
  sellerFinanceName?: string;
  dateFrom: string;
  dateTo: string;
  createDate: string;
  currency: string;
  reportType?: number;
  retailAmountSum: string;
  forPaySum: string;
  avgSalePercent?: number;
  deliveryServiceSum: string;
  paidStorageSum: string;
  paidAcceptanceSum: string;
  additionalPaymentSum?: string;
  deductionSum: string;
  penaltySum: string;
  cashbackAmountSum?: string;
  cashbackDiscountSum?: string;
  cashbackCommissionChangeSum?: string;
  bankPaymentSum: string;
}

export interface SalesReportDetailRow {
  reportId: number;
  nmId: number;
  vendorCode: string;
  title: string;
  docTypeName: string;
  quantity: number;
  retailPrice: string;
  retailAmount: string;
  commissionPercent: number;
  ppvzSalesCommission: string;
  acquiringFee?: string;
  acquiringPercent?: number;
  paymentProcessing?: string;
  acquiringBank?: string;
  ppvzReward?: string;
  deliveryService: string;
  penalty: string;
  bonusTypeName?: string;
  paidStorage: string;
  paidAcceptance: string;
  deduction: string;
  additionalPayment?: string;
  rebillLogisticCost?: string;
  rebillLogisticOrg?: string;
  cashbackAmount?: string;
  cashbackDiscount?: string;
  cashbackCommissionChange?: string;
  forPay: string;
  currency: string;
  saleDt: string;
}

export interface FinanceExpenseTotals {
  delivery: number;
  penalties: number;
  storage: number;
  acceptance: number;
  deductions: number;
  paymentFees: number;
  additionalPayments: number;
  wbCommission: number;
  total: number;
  uncategorized: number;
}

export interface UnitEconomicsItem {
  article: string;
  nm_id: number | null;
  title: string;
  size: string;
  category: string;
  purchase_price: number;
  internal_cost?: number;
  paid_acceptance?: number;
  cost_price: number;
  wb_commission_pct: number;
  wb_logistics: number;
  taxes: number;
  target_sale_price: number;
  final_sale_price: number;
  margin_pct: number;
  net_profit: number;
  estimated_profit_per_unit?: number;
}

export interface ProductProfitRow {
  article: string;
  nm_id: number | null;
  title: string;
  size: string;
  category: string;
  purchase_price: number | null;
  units_sold: number;
  revenue: number;
  commission: number;
  logistics: number;
  storage: number;
  acceptance: number;
  penalties: number;
  deductions: number;
  taxes: number | null;
  wb_payout: number;
  wb_expenses: number;
  cost_of_goods: number | null;
  total_expenses: number | null;
  profit_loss: number | null;
  estimated_profit_per_unit: number | null;
  shops?: string[];
  has_actuals: boolean;
}

export interface ProductProfitSummary {
  products: number;
  matched_products: number;
  unmatched_products: number;
  units_sold: number;
  revenue: number;
  commission: number;
  logistics: number;
  storage: number;
  acceptance: number;
  penalties: number;
  deductions: number;
  taxes: number;
  wb_payout: number;
  wb_expenses: number;
  cost_of_goods: number;
  total_expenses: number;
  profit_loss: number;
}

export interface UnitEconomicsResponse {
  items: UnitEconomicsItem[];
  total: number;
  categories: string[];
  summary: {
    total_skus: number;
    avg_margin_pct: number;
    avg_sale_price: number;
    avg_profit_per_unit: number;
    profitable_count: number;
  };
}

// ── Supply (Поставки) Types ──────────────────────────────────────────────
export interface Supply {
  id: string;            // e.g. "WB-GI-189819113"
  name: string;
  createdAt?: string;
  closedAt?: string;
  scanDt?: string;
  done?: boolean;
  ordersCount?: number;
  cargoType?: number;
}

export interface CreateSupplyResult {
  supply_id: string;
  name: string;
  orders_added: number;
  order_ids: number[];
  is_mock: boolean;
  message: string;
}
