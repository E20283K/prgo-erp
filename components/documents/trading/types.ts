export interface TradingSaleItem {
  id: string;
  sku: string;
  name: string;
  category: "Tugmalar" | "Fermuarlar" | "Jakkard" | "Iplar" | "Yorliqlar" | "Furnitura";
  unit: string;
  quantity: number;
  unitPrice: number; // in current currency
  unitPriceUZS: number;
  unitPriceUSD: number;
  totalAmount: number;
  totalUSD: number;
  isSelfProduced?: boolean; // Bosmaxonamizda ishlab chiqarilgan (Cross-sell)
}

export type TradingCurrency = "UZS" | "USD";

export const TRADING_UNITS = [
  { value: "dona", label: "dona" },
  { value: "to'plam", label: "to'plam" },
  { value: "rulon", label: "rulon" },
  { value: "m", label: "m" },
  { value: "kg", label: "kg" },
  { value: "bobo", label: "bobo" },
  { value: "pachka", label: "pachka" },
  { value: "juft", label: "juft" },
] as const;

export interface TradingSaleRecord {
  id: string;
  docNo: string;
  date: string;
  sellerEntityId: string;
  sellerEntityName: string;
  sellerEntityInn: string;
  customer: string;
  customerTin: string;
  contractNo: string;
  currency: TradingCurrency;
  exchangeRate: number; // e.g. 12850
  totalAmount: number;
  totalUSD: number;
  totalUZS: number;
  paymentMethod: "Bank Wire (Hisob-raqam)" | "Corporate Card" | "Cash / Cash Register";
  status: "Draft" | "Packed" | "Posted" | "Cancelled";
  items: TradingSaleItem[];
  linkedShipmentId?: string;
  /** Qadoqlanganda kiritiladi */
  packagesCount?: number;
  grossWeightKg?: number;
  packedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface YttTurnoverLimitRecord {
  id: string;
  code: string;
  name: string;
  legalType: "YTT" | "MChJ";
  inn: string;
  bankName: string;
  bankAccount: string;
  annualLimit: number; // e.g. 1_000_000_000 UZS
  currentTurnover: number;
  currency: "UZS";
  turnoverPercent: number;
  status: "Safe" | "Warning" | "Critical" | "Unlimited";
  isRecommended?: boolean;
  activeContractsCount: number;
  notes?: string;
}

export interface ImportBatchItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  fobPriceUSD: number;
  fobTotalUSD: number;
  landedCostUZS: number;
  suggestedSalePriceUZS: number;
}

export interface TradingImportBatchRecord {
  id: string;
  batchNo: string;
  date: string;
  origin: string;
  supplier: string;
  fobAmountUSD: number;
  internationalCargoUSD: number;
  grossWeightKg: number;
  customsDutyUZS: number;
  exchangeRate: number;
  totalLandedCostUZS: number;
  landedCostMarkupPercent: number; // e.g. +26.4%
  status: "In Transit" | "Customs Clearance" | "Arrived & Calculated" | "Allocated to Stock";
  containerNo: string;
  itemsCount: number;
  items?: ImportBatchItem[];
  notes?: string;
}

export interface TradingCatalogImageRecord {
  id: string;
  catalogId?: string;
  imageUrl: string;
  thumbnailUrl?: string;
  title?: string;
  isPrimary?: boolean;
  sortOrder?: number;
  createdAt?: string;
}

export interface TradingCatalogItemRecord {
  id: string;
  sku: string;
  name: string;
  category: "Tugmalar" | "Fermuarlar" | "Jakkard" | "Iplar" | "Yorliqlar" | "Furnitura";
  unit: string;
  priceUZS: number;
  priceUSD: number;
  wholesalePriceUZS: number;
  retailPriceUZS: number;
  stockQty: number;
  minStockLevel: number;
  /** Aksessuar kirim qilingan ombor */
  warehouseId?: string;
  warehouseName?: string;
  origin: string;
  material?: string;
  colorCode?: string;
  dimensions?: string;
  supplier?: string;
  imageUrl?: string;
  images?: TradingCatalogImageRecord[];
  notes?: string;
}

export interface TradingSettlementLedgerEntry {
  id: string;
  date: string;
  docNo: string;
  docType: "Sotuv Hujjati" | "Bank To'lovi" | "Boshlang'ich Saldo";
  sellerEntityId?: string;
  sellerEntityName: string;
  customer: string;
  debit: number;
  credit: number;
  currency: "UZS" | "USD";
  balance: number;
}

export interface TradingOrderItem {
  id: string;
  sku: string;
  name: string;
  spec: string; // e.g. "Rang: Pantone 19-4052, Diametr: 18mm"
  unit: string;
  quantity: number;
  unitPriceUSD: number;
  totalUSD: number;
  chinaFactoryStatus: "Navbatda" | "Ishlab chiqarilmoqda" | "Sifat nazoratida" | "Kargoga topshirildi" | "Omborda tayyor";
}

export interface TradingOrderRecord {
  id: string;
  orderNo: string;
  date: string;
  customer: string;
  customerTin: string;
  contractNo: string;
  category: string;
  deliveryDate: string;
  chinaStatus: "Navbatda" | "Guangzhou Zavodida Ishlab Chiqarilmoqda" | "Kargo Avto Yo'lda (CN-2026-OCT-14)" | "Ombordan Zaxiradan Ajratildi" | "Yetkazib Berildi";
  advanceStatus: "0% Kutilmoqda" | "30% Avans Olingan" | "50% To'langan" | "100% To'langan" | "Shartnoma Bo'yicha";
  advancePercent: number; // e.g. 30
  advanceAmountUSD: number;
  totalUSD: number;
  exchangeRate: number;
  shippingMethod: "Avto Fura Kargo (12-16 kun)" | "Avia Ekspress (4-6 kun)" | "Temir yo'l Konteyner (20-25 kun)";
  trackingNo?: string;
  notes?: string;
  items: TradingOrderItem[];
}

