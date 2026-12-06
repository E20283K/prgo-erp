import { create } from "zustand";
import { toast } from "@/components/ui/toast";

/** Ombor API xatosini (masalan "qoldiq yetarli emas") foydalanuvchiga ko'rsatish */
async function notifyWarehouseSaveError(res: Response, fallback: string) {
  let message = fallback;
  try {
    const json = await res.clone().json();
    if (json?.error) message = String(json.error);
  } catch (_) {}
  toast.add({ title: fallback, description: message === fallback ? undefined : message, type: "error" });
}
import { MachineRecord } from "@/components/documents/machine/types";
import { PlantRecord, branchToPlantRecord, createEmptyPlant, generateNextPlantCode } from "@/components/documents/plant/types";
import { TariffRecord, createEmptyTariff } from "@/components/documents/tariff/types";
import type { WorkRateRecord } from "@/components/documents/work-rate/types";
import { useLookupStore } from "@/store/lookupStore";
import { clearRegistryState } from "@/hooks/use-registry-state";
import {
  EmployeeRecord,
  AttendanceRecord,
  PieceworkRecord,
  PayrollRecord,
  DepartmentRecord,
  PositionRecord,
  ShiftRecord,
  BiometricDeviceRecord,
} from "@/components/documents/hr/types";
import { getUserInitials } from "@/lib/utils";
import { getNextWorkOrderNo } from "@/components/documents/work-order/utils/workOrderNumbering";
import type { WorkOrderDeliveryBatch, ShiftEvent, WorkOrderPackagingSummary } from "@/components/documents/work-order/types";
import type { ShiftInterval } from "@/lib/shiftSchedule";
import type { SystemUserRecord } from "@/components/documents/user/types";
import { INITIAL_SYSTEM_USERS } from "@/components/documents/user/data";
import type { SupplierRecord } from "@/lib/server/supplierService";
export type { SupplierRecord };
import type {
  TradingSaleRecord,
  TradingOrderRecord,
  YttTurnoverLimitRecord,
  TradingImportBatchRecord,
  TradingCatalogItemRecord,
  TradingSettlementLedgerEntry,
} from "@/components/documents/trading/types";
import type { ToastSoundConfig } from "@/lib/sound/soundService";
import { deriveWorkOrderStatus } from "@/lib/workOrderStatus";
import {
  INITIAL_YTT_ENTITIES,
  INITIAL_TRADING_SALES,
  INITIAL_IMPORT_BATCHES,
  INITIAL_SETTLEMENT_LEDGERS,
} from "@/components/documents/trading/data";

export type CompanyLegalType = "MChJ" | "YTT" | "XK" | "AJ";

export interface CompanyRecord {
  id: string;
  code: string;
  name: string;
  legalName?: string;
  legalType: CompanyLegalType;
  industryType?: "printing" | "textile";
  inn?: string;
  isVatPayer: boolean;
  vatNumber?: string;
  bankName?: string;
  bankAccount?: string;
  mfo?: string;
  annualLimitUzs: number;
  currentTurnoverUzs: number;
  baseCurrency: string;
  status: "Active" | "Inactive";
  branchesCount?: number;
  director?: string;
  accountant?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  settings?: any;
  createdAt?: string;
  updatedAt?: string;
}

export interface DocumentTab {
  id: string;
  title: string;
  type: "registry" | "work-order" | "bom" | "product-spec" | "customer" | "supplier" | "delivery-act" | "warehouse-receipt" | "warehouse-shipment" | "warehouse-movement" | "planning-slot" | "machine-detail" | "warehouse-stock" | "plant-detail" | "company-detail" | "tariff-detail" | "employee-detail" | "department-detail" | "position-detail" | "shift-detail" | "payroll-detail" | "trading-sale" | "trading-order" | "trading-settlement" | "trading-import" | "trading-catalog" | "trading-ytt-limit" | "user-detail" | "warehouse-production-issue" | "warehouse-write-off" | "warehouse-inventory";
  module: string;
  isUnsaved?: boolean;
  documentData?: any;
  activeLevel3Tab?: string;
  /** Tab the document was opened from; closing the document returns there while it is still open. */
  openedFrom?: string;
  /** Registry tab kept open when another menu item opens; at most MAX_PINNED_REGISTRIES. */
  pinned?: boolean;
}

export interface DeliveryActItem {
  id: string;
  sku: string;
  name: string;
  size?: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  vatRate: number;
}

export interface DeliveryActRecord {
  id: string;
  date: string;
  orderId: string;
  workOrderId: string;
  contractNo: string;
  customer: string;
  customerTin: string;
  product: string;
  quantity: number;
  unit: string;
  subtotal: number;
  vatRate: number;
  vatAmount: number;
  totalAmount: number;
  currency: string;
  warehouse: string;
  carrier: string;
  driverName: string;
  recipientName: string;
  status: "Draft" | "Pending Signature" | "Signed & Stamped" | "Disputed" | "Cancelled";
  linkedShipmentId?: string;
  notes?: string;
  items: DeliveryActItem[];
}

export interface ShipmentLineItem {
  id: string;
  sku: string;
  name: string;
  orderQty: number;
  shippedQty: number;
  unit: string;
  unitPrice?: number;
  totalPrice?: number;
  accountCode?: "2810" | "2910" | "1010";
  tradingCatalogId?: string;
  finishedGoodId?: string;
  sourceWorkOrderId?: string;
  packageCount?: number;
  packageType?: string;
  palletNo?: string;
  notes?: string;
}

export type ShipmentType = "CustomerDelivery" | "Outsourcing" | "BranchTransfer" | "VendorReturn" | "MaterialSale";

export interface CarrierRecord {
  id: string;
  name: string;
  type: "fleet" | "courier" | "self" | "other";
  vehicleModel?: string;
  vehicleNo?: string;
  driverName?: string;
  driverPhone?: string;
  isActive?: boolean;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ScannedBoxEntry {
  id: string;
  boxNumber: number;
  boxCode: string;
  barcode: string;
  quantity: number;
  grossWeightKg: number;
  workOrderNo: string;
  productName: string;
  customerName: string;
  sizeCode?: string;
  model?: string;
}

export interface WarehouseShipmentRecord {
  id: string;
  dbId?: string;
  companyId?: string | null;
  companyName?: string | null;
  warehouseId?: string | null;
  date: string;
  customer: string;
  /** CRM clients.id (UUID) — CustomerDelivery uchun band qilish/jo'natishda majburiy */
  clientId?: string | null;
  deliveryActId: string;
  tradingSaleId?: string;
  workOrder: string;
  product: string;
  quantity: number;
  unit: string;
  from: string;
  carrier: string;
  trackingNo: string;
  driverName?: string;
  driverPhone?: string;
  vehicleNo?: string;
  /** Yuk oluvchi (to'lovchidan farq qilishi mumkin: filial, ombor) */
  recipientName?: string;
  recipientPhone?: string;
  deliveryAddress?: string;
  powerOfAttorney?: string;
  packagesCount?: number;
  grossWeightKg?: number;
  volumeM3?: number;
  notes?: string;
  batchId?: string;
  batchNo?: number;
  manifestId?: string;
  manifestNumber?: string;
  deliveryMode?: "manifest" | "dedicated" | "self" | "courier";
  scannedBoxes?: ScannedBoxEntry[];
  status: "Draft" | "Reserved" | "Picking" | "Packed" | "Dispatched" | "In Transit" | "Delivered" | "Cancelled";
  shipmentType?: ShipmentType;
  items?: ShipmentLineItem[];
}

export interface SettlementLedgerEntry {
  id: string;
  date: string;
  docNo: string;
  docType: "Schet-faktura" | "Payment" | "Opening Balance";
  description: string;
  debit: number;
  credit: number;
}

export interface ClientSettlementRecord {
  id: string;
  customer: string;
  customerTin: string;
  contractNo: string;
  openingBalance: number;
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
  currency: string;
  lastActivityDate: string;
  status: "Debt" | "Settled" | "Advance";
  ledger: SettlementLedgerEntry[];
}

export interface CustomerToolingItem {
  id: string;
  customerId?: string;
  customerName?: string;
  name: string;
  toolType: string;
  format: string;
  cavities: string;
  location: string;
  warehouseId?: string;
  locationShelf?: string;
  impressionsUsed: number;
  maxLife: number;
  status: "Ready" | "Re-knifing Soon" | "Damaged" | "In Maintenance";
}

export interface DieToolingRecord {
  id: string;
  code: string;
  name: string;
  dieType: "rotary_magnetic" | "solid_rotary" | "flatbed" | "hot_stamp" | "embossing";
  shape: "rectangle" | "rounded_rect" | "circle" | "oval" | "custom";
  widthMm: number | string;
  heightMm: number | string;
  cornerRadiusMm?: number | string;
  acrossCount: number;
  aroundCount: number;
  gapXMm?: number | string;
  gapYMm?: number | string;
  repeatLengthMm?: number | string;
  cylinderTeeth?: number;
  location?: string;
  status: "available" | "in_use" | "sharpening" | "retired";
  totalImpressions?: number;
  maxImpressions?: number;
  notes?: string;
  customerId?: string | null;
  customerName?: string | null;
  ownership?: "in_house" | "customer_owned";
  isDedicated?: boolean;
  imageUrl?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  sourceOrderId?: string | null;
  sourceOrderNo?: string | null;
  workOrderNo?: string | null;
  isActive?: boolean;
}

export interface CustomerContactPerson {
  id: string;
  role: "director" | "accountant" | "procurement" | "warehouse" | "manager" | "other";
  roleLabel: string;
  name: string;
  phone: string;
  email?: string;
  telegram?: string;
  isPrimary?: boolean;
  notes?: string;
}

export interface CustomerContractRecord {
  id: string;
  contractNo: string;
  title: string;
  type: "frame" | "order_spec" | "tender" | "annual";
  startDate: string;
  endDate: string;
  status: "active" | "expired" | "terminated";
  isDefault: boolean;
  amountUsd?: number;
  paymentTerms?: string;
  notes?: string;
}

export interface CrmCustomerRecord {
  id: string;
  dbId?: string;
  name: string;
  company?: string;
  tin: string;
  industry: string;
  industryId?: string;
  contactPerson: string;
  phone: string;
  email: string;
  contractNo: string;
  paymentTerms: string;
  manager: string;
  status: "VIP" | "Active" | "New" | "Blocked";
  currency?: "UZS" | "USD";
  legalAddress?: string;
  deliveryAddress?: string;
  bankName?: string;
  bankAccount?: string;
  mfo?: string;
  oked?: string;
  vatPayer?: boolean;
  vatNumber?: string;
  creditLimitUsd?: number;
  contractDate?: string;
  contractExpiry?: string;
  notes?: string;
  contacts?: CustomerContactPerson[];
  contracts?: CustomerContractRecord[];
  receivingHours?: string;
  requiresPowerOfAttorney?: boolean;
  deliveryTransportNote?: string;
  specialRequirements?: string;
  logoUrl?: string;
}

export interface MasterSpecificationRecord {
  id: string;
  code: string;
  name: string;
  category?: string;
  department: "Offset" | "Flexo" | "Jacquard" | "Post-press" | "Termo";
  status?: string;
  version?: string;
  basePrice?: number | string;
  currency?: string;
  unit: string;
  description?: string;
  baseMaterial?: string;
  dimensions?: {
    width?: number;
    height?: number;
    depth?: number;
    dimensionUnit?: string;
  };
  techSpecs?: Record<string, any>;
  materialsCount: number;
  estimatedCost: string;
  materials?: Array<{ id?: string; name: string; quantity: number; unit: string; spec?: string; unitPrice?: number; wastePercent?: number }>;
  operations?: Array<{ id?: string; name: string; machineStr: string; durationHours?: number; operator?: string }>;
  createdAt?: string;
  updatedAt?: string;
}

/** Qog'oz / karton pasporti — bosmaxona tasnifi uchun texnik ko'rsatkichlar */
export interface PaperSpec {
  /** Tayyor turlar yoki ma'lumotnomaga qo'shilgan tur nomi. */
  paperType?: "offset" | "coated" | "board" | "kraft" | "self_adhesive" | "designer" | "synthetic" | "newsprint" | (string & {});
  boardGrade?: "GC1" | "GC2" | "GD2" | "GD3" | "GT" | "SBS";
  finish?: "gloss" | "matt" | "silk" | "uncoated" | "textured";
  coatedSides?: 0 | 1 | 2;
  caliperUm?: number;
  whitenessCie?: number;
  opacityPct?: number;
  color?: string;
  brand?: string;
  manufacturer?: string;
  sheetsPerPack?: number;
  packsPerPallet?: number;
  certification?: "FSC" | "PEFC" | "none";
}

export interface WarehouseStockRecord {
  id?: string;
  sku: string;
  name: string;
  category: "Paper & Board" | "Roll & Label" | "Inks & Plates" | "Foil & Film" | "Adhesives & Binding" | "Offcuts & Scraps";
  grammage?: number;
  sheetFormat?: string;
  unit: "sheets" | "rolls" | "kg" | "pcs" | "m²" | "m" | "liters" | "drums";
  location: string;
  warehouseId?: string;
  locationShelf?: string;
  stockLevel: number;
  reserved: number;
  available: number;
  reorder: number;
  unitPriceUsd: number;
  unitPriceUzs?: number;
  unitPrice?: number;
  currency?: "USD" | "UZS";
  lastReceived: string;
  status: "In Stock" | "Low Stock" | "Critical" | "Out of Stock";
  isOffcut?: boolean;
  parentMaterialSku?: string;
  cutDimensions?: string;
  sourceWorkOrder?: string;
  rollWidthMm?: number;
  rollLengthM?: number;
  batchNo?: string;
  expiryDate?: string;
  supplier?: string;
  /** Mijoz materiali: karta egasi (clients.id); faqat shu mijoz buyurtmalariga beriladi */
  ownerClientId?: string | null;
  ownerClientName?: string | null;
  grainDirection?: "Long Grain" | "Short Grain";
  imageUrl?: string;
  paperSpec?: PaperSpec;
}

/**
 * Xomashyo / Material artikuli (SKU) uchun navbatdagi unikal ketma-ket raqam: MAT-0001, MAT-0002...
 */
export function generateNextMaterialSku(
  stock: WarehouseStockRecord[] = [],
  padLength: number = 4
): string {
  let maxNum = 0;
  for (const item of stock) {
    if (!item?.sku) continue;
    const match = item.sku.trim().match(/^MAT-(\d+)$/i);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > maxNum) {
        maxNum = num;
      }
    }
  }
  const nextNum = maxNum + 1;
  return `MAT-${String(nextNum).padStart(padLength, "0")}`;
}

export interface MovementLineItem {
  id: string;
  sku: string;
  name: string;
  category?: string;
  grammage?: number;
  sheetFormat?: string;
  quantity: number;
  receivedQty: number;
  unit: string;
  notes?: string;
  /** CuttingReturn: share of the offcut's proportional value it is received at, 0–100 (default 100). */
  valuationPercent?: number;
  /** CuttingReturn, set by the server on completion: value credited against the work order cost. */
  creditUsd?: number;
  unitPriceUsd?: number;
  offcutSku?: string;
}

export interface WarehouseMovementRecord {
  id: string;
  date: string;
  material: string;
  materialSku?: string;
  sheetFormat?: string;
  quantity: number;
  receivedQty: number;
  unit: string;
  from: string;
  to: string;
  reason: string;
  status: "Completed" | "In Transit" | "Pending";
  operator: string;
  isOffcut?: boolean;
  movementType?: "Transfer" | "CuttingReturn" | "WriteOff" | "ProductionIssue" | "ProductionReturn" | "Cutting";
  pressMachine?: string;
  items?: MovementLineItem[];
  parentMaterialSku?: string;
  cutDimensions?: string;
  workOrderId?: string;
}

export interface FinishedGoodStockRecord {
  id: string; // e.g. "FG-3001"
  workOrderId: string; // "WOOF-26-0351"
  clientOrderId?: string; // "CO-0041"
  customerId: string; // "CUST-101"
  customerName: string; // "Alpha Media Group LLC"
  customerTin?: string; // "305841920"
  productName: string; // "A4 Hardcover Catalog 96p"
  batchNo: string; // "B-2026-108"
  orderDate: string; // "2026-10-05"
  completionDate: string; // "2026-10-11"
  orderedQty: number; // 10000
  producedQty: number; // 15000
  shippedQty: number; // 10000
  stockQty: number; // 5000 (producedQty - shippedQty)
  /** Handed over by the shop, waiting for the warehouse to confirm. */
  pendingQty?: number;
  dbId?: string;
  unit: string; // "dona"
  costPricePerUnit: number; // 0.42
  totalStockValue: number; // 2100.00
  location: string;
  warehouseId?: string;
  locationShelf?: string; // "Ombor — Rampa 2, Pallet P-04"
  palletCount?: number; // 3
  daysInStock: number; // 7
  status: "In Stock" | "Ready for Dispatch" | "Partially Shipped" | "Reserved" | "Shipped";
  notes?: string;
}

// ─── Unified Production Queue & Readiness Checks ─────────────────────────────
export type GateStatus = "ready" | "pending" | "blocked";

export interface GateAuditRecord {
  status: GateStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  note?: string;
}

export type ReadinessCheckKey = "designReady" | "paperReady" | "platesReady" | "toolingReady";

export interface ProductionReadinessChecks {
  designReady: boolean;
  paperReady: boolean;
  platesReady: boolean;
  toolingReady: boolean;
  audit?: {
    designReady?: GateAuditRecord;
    paperReady?: GateAuditRecord;
    platesReady?: GateAuditRecord;
    toolingReady?: GateAuditRecord;
  };
}

export type ProductionQueueStage = "Queue" | "Ready to Print" | "In Production" | "Completed";

export type MaterialStatus = "none" | "planned" | "reserved" | "issued" | "closed";

export interface ProductionQueueItem {
  id: string; // e.g. "WOOF-26-0351"
  docNo?: string;
  /** Quantity that has left the warehouse in posted shipments. */
  shippedQty?: number;
  /** Quantity on invoices issued for the order (cancelled and draft ones excluded). */
  invoicedQty?: number;
  cancelReason?: string;
  /** Last Telegram group card sent for the order; absent when it was never sent. */
  telegramMeta?: {
    chatId?: string;
    messageId?: number;
    lastSentAt?: string;
    channelTitle?: string;
    cardPdfMessageId?: number;
    cardLogo?: string;
  } | null;
  clientOrderId?: string; // e.g. "CO-00041"
  clientId?: string;
  customer: string;
  product: string;
  productType?: string; // Buxgalteriya uchun mahsulot turi
  quantity: number;
  unit: string;
  pressMachine: string; // e.g. "Heidelberg Speedmaster XL 106-8P"
  department: string;
  priority: "Normal" | "High" | "Urgent";
  stage: ProductionQueueStage;
  queueOrder: number;
  checks: ProductionReadinessChecks;
  deadline: string;
  plannedSheets?: number;
  completedSheets?: number;
  operator?: string;
  shift?: string;
  colors?: string;
  spotColors?: string[];
  orderType?: string;
  sampleRequired?: boolean;
  sampleStatus?: "none" | "in_production" | "awaiting_approval" | "approved" | "revision_requested";
  sampleQty?: number;
  sampleData?: any;
  photoUrl?: string;
  photoUrls?: string[];
  /** Registry row without embedded files; load the full order before editing it. */
  listPartial?: boolean;
  attachments?: any[];
  site?: string;
  priceTotal?: number;
  status?: string;
  orderDate?: string;
  startDate?: string;
  actualEndDate?: string;
  recipe?: string;
  dimensions?: any;
  toolingItems?: any[];
  materials?: any[];
  /** Xomashyo oqimi: none — BOM bo'sh; planned → reserved → issued (sexga berilgan) → closed */
  materialStatus?: MaterialStatus;
  colorsConfig?: any;
  paperStock?: string;
  targetGsm?: number;
  targetPaperType?: string;
  coating?: string;
  lamination?: string;
  laminationSides?: "1s" | "2s";
  laminationMicron?: number;
  embellishment?: string;
  coatingZone?: string;
  embellishmentZone?: string;
  paperDensity?: number;
  grammage?: number;
  currency?: string;
  width?: number;
  height?: number;
  dimensionUnit?: string;
  bleed?: number;
  shapeType?: any;
  cornerType?: string;
  itemCategory?: string;
  boxDepth?: number;
  foldType?: string;
  boxType?: string;
  customShape?: string;
  customSvgPath?: string;
  holeSize?: number;
  holePosition?: string;
  holeOffset?: number;
  sizes?: any[];
  skuArtworks?: any[];
  kashirovkaMode?: any;
  kashirovkaStrategy?: any;
  kashirovkaLayers?: any[];
  kashirovkaGlueGsm?: number;
  kashirovkaGlueStockSku?: string;
  kashirovkaGlueStockName?: string;
  bomDismissedAutoSources?: string[];
  kashirovkaMakeReadySheets?: number;
  kashirovkaCuringHours?: number;
  selectedToolingId?: string;
  selectedToolingName?: string;
  toolingProcurementNeeded?: boolean;
  toolingProcurementCost?: number;
  frontColors?: any;
  backColors?: any;
  spotColorItems?: any[];
  packagingData?: any;
  artworkFront?: string;
  artworkBack?: string;
  financials?: any;
  milestones?: any[];
  operations?: any[];
  events?: any[];
  deliveryBatches?: WorkOrderDeliveryBatch[];
}

// ─── Notifications ────────────────────────────────────────────────────────────
export type NotifSeverity = "info" | "success" | "warning" | "error";
export type NotifCategory = "production" | "warehouse" | "finance" | "crm" | "system";

export interface AppNotification {
  id: string;
  title: string;
  description?: string;
  severity: NotifSeverity;
  category?: NotifCategory;
  eventType?: string;
  entityCode?: string;
  timestamp: number; // Date.now()
  read: boolean;
  link?: { module: string; subModule: string };
  targetTab?: DocumentTab;
  channel?: "inbox" | "toast" | "both";
  i18nKey?: string;
  i18nParams?: Record<string, string | number>;
}

export type AppTheme = "dark" | "light";

export interface UserProfile {
  name: string;
  email: string;
  role: string;
  initials: string;
  defaultModule: string;
  avatar?: string;
  id?: string;
  code?: string;
  username?: string;
  fullName?: string;
  phone?: string;
  department?: string;
  plant?: string;
  status?: string;
  language?: "uz" | "ru" | "en" | "tr";
  permissions?: import("@/components/documents/user/types").UserPermissions;
  scope?: import("@/components/documents/user/types").UserScope;
  security?: import("@/components/documents/user/types").UserSecurity;
}

export const DEMO_USERS: Record<string, UserProfile> = {
  admin: {
    id: "admin",
    name: "Administrator",
    fullName: "Administrator",
    email: "admin@printgoo.uz",
    role: "System Administrator",
    initials: "AD",
    defaultModule: "settings",
    avatar: undefined,
    permissions: {
      crm: { view: true, create: true, edit: true, delete: true, approve: true, export: true },
      trading: { view: true, create: true, edit: true, delete: true, approve: true, export: true },
      production: { view: true, create: true, edit: true, delete: true, approve: true, export: true },
      warehouse: { view: true, create: true, edit: true, delete: true, approve: true, export: true },
      finance: { view: true, create: true, edit: true, delete: true, approve: true, export: true },
      hr: { view: true, create: true, edit: true, delete: true, approve: true, export: true },
      settings: { view: true, create: true, edit: true, delete: true, approve: true, export: true },
    },
    scope: {
      allPlants: true,
      plantIds: [],
      viewCostPrice: true,
      viewMargin: true,
      maxDiscountPercent: 100,
      ownDocumentsOnly: false,
    },
  },
};

interface WorkspaceState {
  tabs: DocumentTab[];
  activeTabId: string;
  activeModule: string;      // top-level ERP module selected in the sidebar rail
  currentModule: string;     // sub-navigation module context
  currentSubModule: string;
  selectedCount: number;
  totalCount: number;
  activeCellCoords: string;
  theme: AppTheme;
  isCommandOpen: boolean;
  sidebarWidth: number;
  showStatusBar: boolean;
  setShowStatusBar: (show: boolean) => void;
  toggleStatusBar: () => void;
  isInspectorActive: boolean;
  setInspectorActive: (active: boolean) => void;
  toggleInspectorMode: () => void;
  lastInspectedElement: {
    elementLabel: string;
    componentName: string;
    moduleName: string;
    relativePath: string;
    fileName: string;
    lineRangeLabel: string;
    startLine: number;
    vscodeUrl: string;
    aiPromptText: string;
  } | null;
  setLastInspectedElement: (
    info: {
      elementLabel: string;
      componentName: string;
      moduleName: string;
      relativePath: string;
      fileName: string;
      lineRangeLabel: string;
      startLine: number;
      vscodeUrl: string;
      aiPromptText: string;
    } | null
  ) => void;
  isAuthenticated: boolean;
  currentUser: UserProfile;

  // ── Cross-module ERP Records (Schet-faktura, Shipments, Settlements, Customers, Stock) ──
  deliveryActs: DeliveryActRecord[];
  warehouseShipments: WarehouseShipmentRecord[];
  clientSettlements: ClientSettlementRecord[];
  crmCustomers: CrmCustomerRecord[];
  isCrmCustomersLoading?: boolean;
  loadCrmCustomers: (companyCode?: string) => Promise<void>;
  upsertCustomerAsync: (customer: CrmCustomerRecord, companyCode?: string) => Promise<any>;
  deleteCustomerAsync: (id: string, companyCode?: string) => Promise<void>;
  crmIndustriesList: { id: string; name: string; code?: string }[];
  isCrmIndustriesLoading?: boolean;
  isCrmIndustriesLoaded?: boolean;
  loadCrmIndustries: (force?: boolean) => Promise<void>;
  addCrmIndustryAsync: (name: string, companyCode?: string) => Promise<{ id: string; name: string } | null>;

  suppliers: SupplierRecord[];
  isSuppliersLoading: boolean;
  loadSuppliers: (companyCode?: string) => Promise<void>;
  upsertSupplierAsync: (supplier: Partial<SupplierRecord>, companyCode?: string) => Promise<any>;
  deleteSupplierAsync: (id: string, companyCode?: string) => Promise<void>;
  warehouseStock: WarehouseStockRecord[];
  isWarehouseStockLoading: boolean;
  loadWarehouseStock: (companyCode?: string) => Promise<void>;
  upsertWarehouseStockAsync: (stock: any, companyCode?: string) => Promise<boolean>;
  upsertCustomer: (customer: CrmCustomerRecord) => void;
  upsertWarehouseStock: (stock: WarehouseStockRecord) => void;
  reserveStockForOrder: (materialQuery: string, qty: number, orderDocNo: string) => void;
  upsertDeliveryAct: (act: DeliveryActRecord) => void;
  createDeliveryActFromOrder: (payload: {
    id?: string;
    orderId?: string;
    workOrderId?: string;
    customer: string;
    product: string;
    quantity: number;
    unit: string;
    priceTotal?: number;
    currency?: string;
  }) => DeliveryActRecord;
  addWarehouseShipment: (shipment: WarehouseShipmentRecord) => void;
  upsertWarehouseShipment: (shipment: WarehouseShipmentRecord) => void;
  updateWarehouseShipmentStatus: (shipmentId: string, status: WarehouseShipmentRecord["status"]) => void;
  isWarehouseShipmentsLoading: boolean;
  loadWarehouseShipments: (companyCode?: string) => Promise<void>;
  upsertWarehouseShipmentAsync: (shipment: any, companyCode?: string) => Promise<any>;

  /** Sidebar: modul -> band -> hal qilinishi kerak bo'lgan yozuvlar soni */
  navBadges: Record<string, Record<string, number>>;
  loadNavBadges: (companyCode?: string) => Promise<void>;

  warehouseReceipts: any[];
  isWarehouseReceiptsLoading: boolean;
  loadWarehouseReceipts: (companyCode?: string) => Promise<void>;
  upsertWarehouseReceiptAsync: (receipt: any, companyCode?: string) => Promise<any>;

  warehousesList: any[];
  isWarehousesLoading: boolean;
  loadWarehouses: (companyCode?: string) => Promise<void>;

  carriersList: CarrierRecord[];
  isCarriersLoading: boolean;
  loadCarriers: (companyCode?: string) => Promise<void>;
  upsertCarrierAsync: (carrier: Partial<CarrierRecord>, companyCode?: string) => Promise<CarrierRecord | null>;
  deleteCarrierAsync: (id: string, companyCode?: string) => Promise<boolean>;

  inventoryCounts: any[];
  isInventoryCountsLoading: boolean;
  loadInventoryCounts: (companyCode?: string) => Promise<void>;
  upsertInventoryCountAsync: (count: any, companyCode?: string) => Promise<boolean>;

  warehouseMovements: WarehouseMovementRecord[];
  isWarehouseMovementsLoading: boolean;
  loadWarehouseMovements: (companyCode?: string) => Promise<void>;
  upsertWarehouseMovementAsync: (mov: any, companyCode?: string) => Promise<any>;
  addWarehouseMovement: (movement: WarehouseMovementRecord) => void;
  reserveMaterialsForWorkOrder: (
    orderDocNo: string,
    materials: Array<{
      id?: string;
      sku?: string;
      code?: string;
      name: string;
      quantity: number;
      unit?: string;
      acquisitionSource?: string;
    }>
  ) => void;
  releaseMaterialsReservation: (
    orderDocNo: string,
    materials: Array<{
      id?: string;
      sku?: string;
      code?: string;
      name: string;
      quantity: number;
      unit?: string;
      acquisitionSource?: string;
    }>
  ) => void;
  consumeMaterialsForWorkOrder: (payload: {
    workOrderId: string;
    orderNumber?: string;
    customer?: string;
    pressMachine?: string;
    operator?: string;
    reason?: string;
    items: Array<{
      id?: string;
      sku?: string;
      name: string;
      category?: string;
      grammage?: number;
      sheetFormat?: string;
      planQty: number;
      actualQty: number;
      wasteQty?: number;
      unit?: string;
      unitPrice?: number;
      acquisitionSource?: string;
    }>;
  }) => Promise<WarehouseMovementRecord | null>;
  recordClientPayment: (customer: string, amount: number, docNo?: string, note?: string) => void;
  isFinanceLoading: boolean;
  loadFinanceData: (companyCode?: string) => Promise<void>;
  recordPaymentAsync: (payload: {
    customer: string;
    amount: number;
    docNo?: string;
    note?: string;
    currency?: string;
    exchangeRate?: number;
    method?: "bank_transfer" | "cash" | "corporate_card" | "offset";
    bankAccountId?: string | null;
    contractNo?: string;
  }, companyCode?: string) => Promise<boolean>;
  saveDeliveryActAsync: (
    act: DeliveryActRecord,
    companyCode?: string
  ) => Promise<{ success: true; docNo: string } | { success: false; error: string }>;
  customerTooling: CustomerToolingItem[];
  upsertCustomerTooling: (tool: CustomerToolingItem) => void;

  // ── Customer Dedicated Finished Goods Stock (Mas'ul Saqlov / Zaxira) ──────
  finishedGoods: FinishedGoodStockRecord[];
  isFinishedGoodsLoading: boolean;
  loadFinishedGoods: (companyCode?: string) => Promise<void>;
  upsertFinishedGoodAsync: (item: any, companyCode?: string) => Promise<boolean>;
  upsertFinishedGood: (item: FinishedGoodStockRecord) => void;
  shipFromFinishedGood: (id: string, shipQty: number, shipmentDocNo?: string) => void;

  // ── Finished Goods Pending Receipts & Multi-Customer Reallocation & Manifests ──
  pendingFinishedGoodsReceipts: any[];
  isPendingFgLoading: boolean;
  loadPendingFinishedGoods: (companyCode?: string) => Promise<void>;
  confirmFinishedGoodReceiptAsync: (
    fgId: string,
    confirmedQty?: number,
    locationShelf?: string,
    companyCode?: string
  ) => Promise<{ success: true } | { success: false; error: string }>;
  /**
   * Shop hands an order's ready boxes over to the FG warehouse. The server saves the packaging with
   * those boxes marked handed in the same transaction and returns it; an error message on failure.
   */
  handOverFinishedGoodsAsync: (
    payload: {
      workOrderId: string;
      packagingData: WorkOrderPackagingSummary;
      productName?: string;
      customerName?: string;
      clientId?: string | null;
      orderNo?: string | null;
      unit?: string;
      costPricePerUnit?: number;
    },
    companyCode?: string
  ) => Promise<
    | { success: true; packagingData: WorkOrderPackagingSummary; boxCount: number; quantity: number }
    | { success: false; error: string }
  >;
  availableFinishedGoodsForShipment: any[];
  loadAvailableFinishedGoods: (companyCode?: string) => Promise<any[]>;
  checkAndTriggerReorderAsync: (payload: { originalWorkOrderId: string; divertedQty: number; buyerCustomerName: string; notes?: string }, companyCode?: string) => Promise<any>;
  dispatchManifests: any[];
  isDispatchManifestsLoading: boolean;
  loadDispatchManifests: (companyCode?: string) => Promise<void>;
  upsertDispatchManifestAsync: (manifest: any, companyCode?: string) => Promise<any>;

  // ── Workshop Equipment Registry & Specifications ─────────────────────────
  masterSpecifications: MasterSpecificationRecord[];
  isSpecificationsLoading: boolean;
  loadSpecificationsAsync: () => Promise<void>;
  upsertMasterSpecification: (spec: MasterSpecificationRecord) => void;
  upsertSpecificationAsync: (spec: any) => Promise<any>;
  deleteSpecificationAsync: (idOrCode: string) => Promise<boolean>;
  machines: MachineRecord[];
  isMachinesLoading: boolean;
  loadMachines: () => Promise<void>;
  upsertMachine: (machine: MachineRecord) => void;
  upsertMachineAsync: (machine: MachineRecord) => Promise<any>;
  deleteMachineAsync: (id: string) => Promise<boolean>;

  // ── Dies & Tooling (Shtamplar, Pichoqlar va Qoliplar) ──────────────────────
  diesTooling: DieToolingRecord[];
  isDiesToolingLoading: boolean;
  loadDiesToolingAsync: (companyCode?: string) => Promise<void>;
  upsertDieToolingAsync: (
    tool: Partial<DieToolingRecord>,
    companyCode?: string,
    opts?: { throwOnError?: boolean }
  ) => Promise<DieToolingRecord | null>;
  deleteDieToolingAsync: (id: string, companyCode?: string) => Promise<boolean>;

  // ── Enterprise Companies & Multi-tenant Settings ──────────────────────────
  companiesList: CompanyRecord[];
  isCompaniesLoading: boolean;
  activeCompanyId: string;
  setActiveCompanyId: (id: string) => void;
  loadCompanies: () => Promise<void>;
  upsertCompanyAsync: (company: Partial<CompanyRecord>) => Promise<CompanyRecord | null>;
  deleteCompanyAsync: (id: string) => Promise<boolean>;
  openNewCompanyTab: () => string;

  // ── Enterprise Branches & Plants ──────────────────────────────────────────
  plants: PlantRecord[];
  isPlantsLoading: boolean;
  upsertPlant: (plant: PlantRecord) => void;
  savePlantToDb: (plant: PlantRecord) => Promise<boolean>;
  deletePlantFromDb: (id: string) => Promise<boolean>;
  fetchPlants: () => Promise<void>;
  openNewPlantTab: () => string;

  // ── Tariffs & Pricing Rules (Settings & Production) ───────────────────────
  tariffs: TariffRecord[];
  isTariffsLoading: boolean;
  fetchTariffs: (companyCode?: string) => Promise<void>;
  saveTariffToDb: (tariff: Partial<TariffRecord>, companyCode?: string) => Promise<TariffRecord | null>;
  deleteTariffFromDb: (id: string, companyCode?: string) => Promise<boolean>;
  upsertTariff: (tariff: TariffRecord) => void;
  openNewTariffTab: () => string;

  // ── Work rates (Ish turlari narxlari — sdelka) ───────────────────────────
  workRates: WorkRateRecord[];
  isWorkRatesLoading: boolean;
  fetchWorkRates: (companyCode?: string) => Promise<void>;
  saveWorkRate: (rate: Partial<WorkRateRecord>, companyCode?: string) => Promise<WorkRateRecord | null>;
  deleteWorkRate: (id: string, companyCode?: string) => Promise<boolean>;

  // ── Users & Roles (Settings Module) ────────────────────────────────────────
  users: SystemUserRecord[];
  isUsersLoading: boolean;
  upsertUser: (user: SystemUserRecord) => void;
  deleteUser: (id: string) => void;
  fetchUsers: () => Promise<void>;
  saveUserToDb: (user: SystemUserRecord) => Promise<SystemUserRecord | null>;
  deleteUserFromDb: (id: string) => Promise<boolean>;
  resetUserPasswordInDb: (id: string, newPassword: string) => Promise<boolean>;
  checkAuthSession: () => Promise<boolean>;

  // ── HR, Staff, Attendance & Payroll ───────────────────────────────────────
  employees: EmployeeRecord[];
  attendance: AttendanceRecord[];
  piecework: PieceworkRecord[];
  payrolls: PayrollRecord[];
  departmentsList: DepartmentRecord[];
  isDepartmentsLoading?: boolean;
  loadDepartments: (companyCode?: string) => Promise<void>;
  positionsList: PositionRecord[];
  shiftsList: ShiftRecord[];
  biometricDevices: BiometricDeviceRecord[];
  setBiometricDevices: (devices: BiometricDeviceRecord[]) => void;
  upsertBiometricDevice: (device: BiometricDeviceRecord) => void;
  removeBiometricDevice: (id: string) => void;
  setDepartmentsList: (departmentsList: DepartmentRecord[]) => void;
  setPositionsList: (positionsList: PositionRecord[]) => void;
  setEmployees: (employees: EmployeeRecord[]) => void;
  isEmployeesLoading?: boolean;
  loadEmployees: (companyCode?: string) => Promise<void>;
  upsertEmployee: (emp: EmployeeRecord) => void;
  upsertAttendance: (att: AttendanceRecord) => void;
  upsertPiecework: (pw: PieceworkRecord) => void;
  upsertPayroll: (pay: PayrollRecord) => void;
  upsertDepartment: (dept: DepartmentRecord) => void;
  upsertPosition: (pos: PositionRecord) => void;
  upsertShift: (shift: ShiftRecord) => void;

  // ── Trading & Accessories (Aksessuarlar Savdosi va Import) ────────────────
  tradingSales: TradingSaleRecord[];
  tradingOrders: TradingOrderRecord[];
  tradingYttEntities: YttTurnoverLimitRecord[];
  tradingImports: TradingImportBatchRecord[];
  tradingCatalog: TradingCatalogItemRecord[];
  tradingSettlements: TradingSettlementLedgerEntry[];
  isTradingLoading: boolean;
  loadTradingData: (type: "sales" | "orders" | "ytt-limits" | "settlements" | "imports" | "catalog", companyCode?: string) => Promise<void>;
  upsertTradingSaleAsync: (sale: Partial<TradingSaleRecord>, companyCode?: string) => Promise<TradingSaleRecord | null>;
  deleteTradingSaleAsync: (id: string, companyCode?: string) => Promise<boolean>;
  upsertTradingOrderAsync: (order: Partial<TradingOrderRecord>, companyCode?: string) => Promise<TradingOrderRecord | null>;
  deleteTradingOrderAsync: (id: string, companyCode?: string) => Promise<boolean>;
  convertTradingOrderToSaleAsync: (orderId: string, companyCode?: string) => Promise<{ saleId: string; docNo: string } | null>;
  upsertTradingImportAsync: (batch: Partial<TradingImportBatchRecord>, companyCode?: string) => Promise<TradingImportBatchRecord | null>;
  allocateTradingImportToStockAsync: (batchId: string, companyCode?: string) => Promise<boolean>;
  upsertTradingCatalogItemAsync: (item: Partial<TradingCatalogItemRecord>, companyCode?: string) => Promise<TradingCatalogItemRecord | null>;
  deleteTradingCatalogItemAsync: (id: string, companyCode?: string) => Promise<boolean>;
  upsertYttEntityAsync: (ytt: Partial<YttTurnoverLimitRecord>, companyCode?: string) => Promise<YttTurnoverLimitRecord | null>;
  recordTradingPaymentAsync: (payload: any, companyCode?: string) => Promise<boolean>;

  // ── Unified Production Queue & Readiness ─────────────────────────────────
  productionQueue: ProductionQueueItem[];
  toggleReadinessCheck: (
    idOrWoOrCo: string,
    checkKey: ReadinessCheckKey,
    auditMeta?: { verifiedBy?: string; note?: string; forceStatus?: GateStatus }
  ) => void;
  setProductionStage: (idOrWoOrCo: string, stage: ProductionQueueStage) => void;
  handleStageRefusal: (body: { success?: boolean; error?: string; data?: { creditHold?: string } } | null) => void;
  updateQueueMachine: (idOrWoOrCo: string, machine: string) => void;
  /** Moves an order in the planner's run order; `siblingIds` is the column it is moved within. */
  reorderQueueOrder: (idOrWoOrCo: string, direction: "up" | "down", siblingIds?: string[]) => void;
  isProductionQueueLoading?: boolean;
  /** True once the full list has been read; a queue holding only orders opened one by one is not loaded. */
  productionQueueLoaded: boolean;
  /** Bumped whenever an order is saved, deleted or reloaded, so paged lists know to refetch. */
  workOrdersRevision: number;
  loadProductionQueue: (companyCode?: string) => Promise<void>;
  /** Reads one order from the server and puts it into the queue in place of any older copy. */
  loadWorkOrderAsync: (docNo: string, companyCode?: string) => Promise<ProductionQueueItem | null>;
  /**
   * After a change: reloads the full queue if a screen already uses it, otherwise only the
   * changed order, and tells paged lists to refetch.
   */
  refreshWorkOrders: (companyCode?: string, docNo?: string) => void;
  upsertWorkOrderAsync: (payload: any, companyCode?: string) => Promise<any>;
  /** Shift journal of an order (newest first) and the plant's shift schedule. */
  loadWorkOrderEventsAsync: (
    docNo: string
  ) => Promise<{ success: boolean; events?: ShiftEvent[]; schedule?: ShiftInterval[]; error?: string }>;
  /** Saves one journal entry right away; returns it as the server stored it. */
  saveWorkOrderEventAsync: (docNo: string, event: ShiftEvent) => Promise<{ success: boolean; event?: ShiftEvent; error?: string }>;
  deleteWorkOrderEventAsync: (docNo: string, eventId: string) => Promise<{ success: boolean; error?: string }>;
  deleteWorkOrderAsync: (
    docNoOrId: string,
    mode?: "auto" | "cancel" | "hard_delete",
    reason?: string,
    companyCode?: string
  ) => Promise<{ success: boolean; mode?: string; docNo?: string; error?: string; message?: string }>;
  upsertProductionQueueItem: (item: Partial<ProductionQueueItem> & { id: string }) => void;

  // ── Notifications ──────────────────────────────────────────────────────────
  notifications: AppNotification[];
  isNotifPanelOpen: boolean;
  isNotifLoading: boolean;
  notificationRules: {
    woDeadlineEnabled: boolean;
    woDeadlineDays: number;
    woStatusEnabled: boolean;
    stockLowEnabled: boolean;
    financeDocsEnabled: boolean;
    telegramMessagesEnabled: boolean;
  };
  setNotifPanelOpen: (open: boolean) => void;
  loadNotifications: (companyCode?: string) => Promise<void>;
  addNotification: (notif: Omit<AppNotification, "id" | "timestamp" | "read">) => void;
  markNotificationRead: (id: string, read?: boolean, companyCode?: string) => Promise<void>;
  toggleNotificationRead: (id: string, companyCode?: string) => Promise<void>;
  markAllRead: (companyCode?: string) => Promise<void>;
  dismissNotification: (id: string, companyCode?: string) => Promise<void>;
  clearAllNotifications: (companyCode?: string) => Promise<void>;
  updateNotificationRules: (rules: Partial<{
    woDeadlineEnabled: boolean;
    woDeadlineDays: number;
    woStatusEnabled: boolean;
    stockLowEnabled: boolean;
    financeDocsEnabled: boolean;
    telegramMessagesEnabled: boolean;
  }>, companyCode?: string) => Promise<void>;

  // ── Toast Sound Configuration ──────────────────────────────────────────────
  toastSoundConfig: ToastSoundConfig;
  setToastSoundConfig: (config: Partial<ToastSoundConfig>) => void;

  // ── Telegram Active Chat State ─────────────────────────────────────────────
  activeTelegramChatId: string | null;
  setActiveTelegramChatId: (id: string | null) => void;

  // ── AI Copilot Chat ────────────────────────────────────────────────────────
  isAiChatOpen: boolean;
  setAiChatOpen: (open: boolean) => void;
  toggleAiChat: () => void;

  // ── Modals ───────────────────────────────────────────────────────────────
  isCreateOrderOpen: boolean;
  setCreateOrderOpen: (open: boolean) => void;
  isCreateWorkOrderOpen: boolean;
  setCreateWorkOrderOpen: (open: boolean) => void;

  // Tab actions & confirmation state
  tabToConfirmClose: DocumentTab | null;
  setTabToConfirmClose: (tab: DocumentTab | null) => void;
  openTab: (tab: DocumentTab) => void;
  /** Opens a registry in a tab of its own that other menu items do not replace. */
  openRegistryPinned: (tab: DocumentTab) => void;
  pinRegistryTab: (id: string) => void;
  unpinRegistryTab: (id: string) => void;
  /** Saved documents closed lately, newest first. */
  recentlyClosed: DocumentTab[];
  /** Brings back a closed document (the newest when no id is given). */
  reopenClosedTab: (id?: string) => void;
  requestCloseTab: (id: string) => void;
  closeTab: (id: string) => void;
  closeSavedTabs: () => void;
  closeAllDocumentTabs: () => void;
  setActiveTab: (id: string) => void;
  setActiveModule: (module: string) => void;
  setModule: (mod: string, subMod?: string) => void;
  setSubModule: (subMod: string) => void;
  setTabUnsaved: (id: string, isUnsaved: boolean) => void;
  updateTabData: (id: string, documentData: Record<string, any>, title?: string) => void;
  replaceTabId: (oldId: string, newId: string, title?: string, documentData?: Record<string, any>) => void;
  setLevel3Tab: (tabId: string, level3Tab: string) => void;
  updateGridStats: (selectedCount: number, totalCount: number, cellCoords?: string) => void;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
  setCommandOpen: (open: boolean) => void;
  toggleCommand: () => void;
  setSidebarWidth: (width: number) => void;
  login: (user?: Partial<UserProfile>) => void;
  logout: () => void;
  switchTab: (direction?: "next" | "prev") => void;
}

export const MAX_OPEN_TABS = 8;
export const MAX_PINNED_REGISTRIES = 3;
const MAX_RECENTLY_CLOSED = 10;

/** Only saved documents can be brought back; drafts disappear with their tab. */
function canRemember(t: DocumentTab): boolean {
  return t.type !== "registry" && !t.isUnsaved && !t.id.startsWith("draft-") && !t.id.startsWith("temp-");
}

/** Newest first, one entry per document, capped. */
function rememberClosed(list: DocumentTab[], closed: DocumentTab[]): DocumentTab[] {
  const add = closed.filter(canRemember).map((t) => ({ ...t, openedFrom: undefined, pinned: undefined }));
  if (add.length === 0) return list;
  const ids = new Set(add.map((t) => t.id));
  return [...add, ...list.filter((t) => !ids.has(t.id))].slice(0, MAX_RECENTLY_CLOSED);
}

/** Sidebar item a registry tab shows, read from its id (`tab-<module>-<item>`). */
function registrySubModule(tab: DocumentTab): string | undefined {
  if (tab.id === "registry-work-orders") return "work-orders";
  const prefix = `tab-${tab.module}-`;
  return tab.id.startsWith(prefix) ? tab.id.slice(prefix.length) : undefined;
}

/** Sidebar position that goes with showing a registry tab. */
function sidebarFor(tab: DocumentTab): { activeModule: string; currentModule: string; currentSubModule?: string } | Record<string, never> {
  if (tab.type !== "registry" || !tab.module) return {};
  const sub = registrySubModule(tab);
  return {
    activeModule: tab.module,
    currentModule: tab.module,
    ...(sub ? { currentSubModule: sub } : {}),
  };
}

/** Pinned registries first, then the single replaceable registry, then documents. */
function orderTabs(tabs: DocumentTab[]): DocumentTab[] {
  return [
    ...tabs.filter((t) => t.type === "registry" && t.pinned),
    ...tabs.filter((t) => t.type === "registry" && !t.pinned),
    ...tabs.filter((t) => t.type !== "registry"),
  ];
}

// ─── Seed Data for Schet-fakturas, Shipments & Settlements ────────────────────
const INITIAL_DELIVERY_ACTS: DeliveryActRecord[] = [];

const INITIAL_WAREHOUSE_SHIPMENTS: WarehouseShipmentRecord[] = [];

export const INITIAL_FINISHED_GOODS: FinishedGoodStockRecord[] = [];

const INITIAL_CLIENT_SETTLEMENTS: ClientSettlementRecord[] = [];

export const INITIAL_CRM_CUSTOMERS: CrmCustomerRecord[] = [];

export const INITIAL_CUSTOMER_TOOLING: CustomerToolingItem[] = [];

const RAW_INITIAL_WAREHOUSE_STOCK: WarehouseStockRecord[] = [];

export const INITIAL_WAREHOUSE_STOCK: WarehouseStockRecord[] = [];

export const INITIAL_WAREHOUSE_MOVEMENTS: WarehouseMovementRecord[] = [];

export const INITIAL_PRODUCTION_QUEUE: ProductionQueueItem[] = [];

let navBadgesLastLoad = 0;

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  tabs: [
    {
      id: "registry-work-orders",
      title: "Work Orders (Registry)",
      type: "registry",
      module: "production",
      isUnsaved: false,
    },
  ],
  activeTabId: "registry-work-orders",
  activeModule: "production",
  currentModule: "production",
  currentSubModule: "work-orders",
  selectedCount: 0,
  totalCount: 1250,
  activeCellCoords: "R1:C1",
  theme: "dark",
  isCommandOpen: false,
  sidebarWidth: 240,
  showStatusBar: true,
  isInspectorActive: false,
  lastInspectedElement: null,

  // ── Cross-module ERP Records (Schet-faktura, Shipments, Settlements, Customers, Stock) ──
  deliveryActs: INITIAL_DELIVERY_ACTS,
  warehouseShipments: INITIAL_WAREHOUSE_SHIPMENTS,
  clientSettlements: INITIAL_CLIENT_SETTLEMENTS,
  crmCustomers: INITIAL_CRM_CUSTOMERS,
  isCrmCustomersLoading: false,
  crmIndustriesList: [],
  isCrmIndustriesLoading: false,
  isCrmIndustriesLoaded: false,
  suppliers: [],
  isSuppliersLoading: false,
  isFinanceLoading: false,

  loadFinanceData: async (companyCode = "PRINTGOO") => {
    if (get().isFinanceLoading) return;
    try {
      set({ isFinanceLoading: true });
      const [actsRes, stlRes] = await Promise.all([
        fetch("/api/v1/finance/delivery-acts?company=" + encodeURIComponent(companyCode)),
        fetch("/api/v1/finance/settlements?company=" + encodeURIComponent(companyCode)),
      ]);
      if (actsRes.ok) {
        const actsJson = await actsRes.json();
        if (actsJson.success && Array.isArray(actsJson.data)) {
          set({ deliveryActs: actsJson.data });
        }
      }
      if (stlRes.ok) {
        const stlJson = await stlRes.json();
        if (stlJson.success && Array.isArray(stlJson.data)) {
          set({ clientSettlements: stlJson.data });
        }
      }
    } catch (e) {
      console.error("Failed to load Finance data from server:", e);
    } finally {
      set({ isFinanceLoading: false });
    }
  },

  recordPaymentAsync: async (payload, companyCode = "PRINTGOO") => {
    try {
      get().recordClientPayment(payload.customer, payload.amount, payload.docNo, payload.note);
      const res = await fetch("/api/v1/finance/payments?company=" + encodeURIComponent(companyCode), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        // Balansni qayta yuklash
        await get().loadFinanceData(companyCode);
        return true;
      }
      // The server refused it: drop the optimistic entry and say why.
      const body = await res.json().catch(() => null);
      await get().loadFinanceData(companyCode);
      get().addNotification({
        title: "To'lov saqlanmadi",
        description: body?.error || "Server xatosi",
        severity: "error",
      });
      return false;
    } catch (e) {
      console.error("Failed to record payment on server:", e);
      return false;
    }
  },

  saveDeliveryActAsync: async (act: DeliveryActRecord, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch("/api/v1/finance/delivery-acts?company=" + encodeURIComponent(companyCode), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(act),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        return { success: false, error: body?.error || "Server xatosi" };
      }
      // A draft gets its number from the server: drop the local draft and keep the saved act.
      const docNo: string = body.docNo;
      set((s) => ({ deliveryActs: s.deliveryActs.filter((a) => a.id !== act.id) }));
      get().upsertDeliveryAct({ ...act, id: docNo });
      await get().loadFinanceData(companyCode);
      return { success: true, docNo };
    } catch (e) {
      console.error("Failed to persist delivery act to DB:", e);
      return { success: false, error: "Tarmoq xatoligi: server bilan bog'lanib bo'lmadi" };
    }
  },

  loadCrmCustomers: async (companyCode = "PRINTGOO") => {
    if (get().isCrmCustomersLoading) return;
    try {
      set({ isCrmCustomersLoading: true });
      const res = await fetch("/api/v1/crm/clients?company=" + encodeURIComponent(companyCode));
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          set({ crmCustomers: json.data });
        }
      }
    } catch (e) {
      console.error("Failed to load CRM clients from server:", e);
    } finally {
      set({ isCrmCustomersLoading: false });
    }
  },

  upsertCustomerAsync: async (customer: CrmCustomerRecord, companyCode = "PRINTGOO") => {
    const localId = customer.id || "";
    const isDraftId =
      !localId || localId.startsWith("draft-") || localId.startsWith("new-") || localId.startsWith("CUST-NEW-");
    // A draft only becomes a list row once the server has assigned its real code
    if (!isDraftId) get().upsertCustomer(customer);

    const res = await fetch("/api/v1/crm/clients?company=" + encodeURIComponent(companyCode), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(customer),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success || !json.client) {
      throw new Error(json?.error || `Mijozni saqlab bo'lmadi (HTTP ${res.status})`);
    }

    if (json.client.id !== localId) {
      set((state) => ({ crmCustomers: state.crmCustomers.filter((c) => c.id !== localId) }));
    }
    get().upsertCustomer(json.client);
    return json.client;
  },

  deleteCustomerAsync: async (id: string, companyCode = "PRINTGOO") => {
    const res = await fetch(`/api/v1/crm/clients/${encodeURIComponent(id)}?company=` + encodeURIComponent(companyCode), {
      method: "DELETE",
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      throw new Error(json?.error || `Mijozni o'chirib bo'lmadi (HTTP ${res.status})`);
    }
    set((state) => ({ crmCustomers: state.crmCustomers.filter((c) => c.id !== id && c.dbId !== id) }));
  },

  loadCrmIndustries: async (force = false) => {
    if (!force && (get().isCrmIndustriesLoading || get().isCrmIndustriesLoaded)) {
      return;
    }
    try {
      set({ isCrmIndustriesLoading: true });
      const res = await fetch("/api/v1/crm/industries");
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          set({ crmIndustriesList: json.data, isCrmIndustriesLoaded: true });
        }
      }
    } catch (e) {
      console.error("Failed to load CRM industries:", e);
    } finally {
      set({ isCrmIndustriesLoading: false });
    }
  },

  addCrmIndustryAsync: async (name: string, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch("/api/v1/crm/industries?company=" + encodeURIComponent(companyCode), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          set((state) => {
            const exists = state.crmIndustriesList.some(
              (i) => i.id === json.data.id || i.name.toLowerCase() === json.data.name.toLowerCase()
            );
            if (exists) return state;
            return { crmIndustriesList: [...state.crmIndustriesList, json.data] };
          });
          return json.data;
        }
      }
      return null;
    } catch (e) {
      console.error("Failed to add CRM industry:", e);
      return null;
    }
  },

  loadSuppliers: async (companyCode = "PRINTGOO") => {
    if (get().isSuppliersLoading) return;
    try {
      set({ isSuppliersLoading: true });
      const res = await fetch("/api/v1/crm/suppliers?company=" + encodeURIComponent(companyCode));
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          set({ suppliers: json.data });
        }
      }
    } catch (e) {
      console.error("Failed to load suppliers from server:", e);
    } finally {
      set({ isSuppliersLoading: false });
    }
  },

  upsertSupplierAsync: async (supplier: Partial<SupplierRecord>, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch("/api/v1/crm/suppliers?company=" + encodeURIComponent(companyCode), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(supplier),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          await get().loadSuppliers(companyCode);
          return json.supplier;
        }
      }
      return null;
    } catch (e) {
      console.error("Failed to persist supplier to database:", e);
      return null;
    }
  },

  deleteSupplierAsync: async (id: string, companyCode = "PRINTGOO") => {
    const res = await fetch(`/api/v1/crm/suppliers/${encodeURIComponent(id)}?company=` + encodeURIComponent(companyCode), {
      method: "DELETE",
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      throw new Error(json?.error || `Ta'minotchini o'chirib bo'lmadi (HTTP ${res.status})`);
    }
    set((state) => ({ suppliers: state.suppliers.filter((s) => s.id !== id && s.code !== id) }));
  },
  warehouseStock: INITIAL_WAREHOUSE_STOCK,
  isWarehouseStockLoading: false,

  loadWarehouseStock: async (companyCode = "PRINTGOO") => {
    if (get().isWarehouseStockLoading) return;
    try {
      set({ isWarehouseStockLoading: true });
      const res = await fetch("/api/v1/warehouse/stock?company=" + encodeURIComponent(companyCode));
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          set({ warehouseStock: json.data });
        }
      }
    } catch (e) {
      console.error("Failed to load warehouse stock from DB:", e);
    } finally {
      set({ isWarehouseStockLoading: false });
    }
  },

  upsertWarehouseStockAsync: async (stock: any, companyCode = "PRINTGOO") => {
    get().upsertWarehouseStock(stock);
    try {
      const res = await fetch("/api/v1/warehouse/stock?company=" + encodeURIComponent(companyCode), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(stock),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          get().loadWarehouseStock(companyCode);
          return true;
        }
      }
      return false;
    } catch (e) {
      console.error("Failed to save warehouse stock:", e);
      return false;
    }
  },

  warehouseMovements: INITIAL_WAREHOUSE_MOVEMENTS,
  isWarehouseMovementsLoading: false,

  loadWarehouseMovements: async (companyCode = "PRINTGOO") => {
    if (get().isWarehouseMovementsLoading) return;
    try {
      set({ isWarehouseMovementsLoading: true });
      const res = await fetch("/api/v1/warehouse/movements?company=" + encodeURIComponent(companyCode));
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          set({ warehouseMovements: json.data });
        }
      }
    } catch (e) {
      console.error("Failed to load warehouse movements from DB:", e);
    } finally {
      set({ isWarehouseMovementsLoading: false });
    }
  },

  upsertWarehouseMovementAsync: async (mov: any, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch("/api/v1/warehouse/movements?company=" + encodeURIComponent(companyCode), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mov),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          get().loadWarehouseMovements(companyCode);
          get().loadWarehouseStock(companyCode);
          return {
            success: true,
            movementNumber: json.movementNumber || json.data?.movementNumber,
            data: json.data,
          };
        }
      }
      await notifyWarehouseSaveError(res, "Harakat hujjatini saqlab bo'lmadi");
      return false;
    } catch (e) {
      console.error("Failed to save warehouse movement:", e);
      return false;
    }
  },

  navBadges: {},
  loadNavBadges: async (companyCode = "PRINTGOO") => {
    // Har bir menyu bosilishida butun buyurtmalar ro'yxati qayta yuklanmasin
    const now = Date.now();
    if (now - navBadgesLastLoad < 10_000) return;
    navBadgesLastLoad = now;
    try {
      const res = await fetch("/api/v1/nav-badges?company=" + encodeURIComponent(companyCode));
      if (!res.ok) return;
      const json = await res.json();
      if (json.success && json.data) set({ navBadges: json.data });
    } catch (e) {
      console.error("Nav badges load error:", e);
    }
  },

  warehouseReceipts: [],
  isWarehouseReceiptsLoading: false,

  loadWarehouseReceipts: async (companyCode = "PRINTGOO") => {
    if (get().isWarehouseReceiptsLoading) return;
    try {
      set({ isWarehouseReceiptsLoading: true });
      const res = await fetch("/api/v1/warehouse/receipts?company=" + encodeURIComponent(companyCode));
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          set({ warehouseReceipts: json.data });
        }
      }
    } catch (e) {
      console.error("Failed to load warehouse receipts:", e);
    } finally {
      set({ isWarehouseReceiptsLoading: false });
    }
  },

  upsertWarehouseReceiptAsync: async (receipt: any, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch("/api/v1/warehouse/receipts?company=" + encodeURIComponent(companyCode), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(receipt),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          get().loadWarehouseReceipts(companyCode);
          get().loadWarehouseStock(companyCode);
          return {
            success: true,
            receipt: json.receipt,
            receiptNumber: json.receiptNumber || json.receipt?.receiptNumber,
          };
        }
      }
      await notifyWarehouseSaveError(res, "Kirim hujjatini saqlab bo'lmadi");
      return null;
    } catch (e) {
      console.error("Failed to save warehouse receipt:", e);
      return null;
    }
  },

  isWarehouseShipmentsLoading: false,

  loadWarehouseShipments: async (companyCode?: string) => {
    if (get().isWarehouseShipmentsLoading) return;
    try {
      set({ isWarehouseShipmentsLoading: true });
      const targetCompany = companyCode || (get().activeCompanyId && get().activeCompanyId !== "ALL" ? get().activeCompanyId : "ALL");
      const res = await fetch("/api/v1/warehouse/shipments?company=" + encodeURIComponent(targetCompany));
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          set({ warehouseShipments: json.data });
        }
      }
    } catch (e) {
      console.error("Failed to load warehouse shipments:", e);
    } finally {
      set({ isWarehouseShipmentsLoading: false });
    }
  },

  upsertWarehouseShipmentAsync: async (shipment: any, companyCode?: string) => {
    try {
      const targetCompany = companyCode || shipment.companyId || (get().activeCompanyId && get().activeCompanyId !== "ALL" ? get().activeCompanyId : "ALL");
      const res = await fetch("/api/v1/warehouse/shipments?company=" + encodeURIComponent(targetCompany), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(shipment),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        return {
          success: false,
          error: json?.error || "Chiqim hujjatini saqlashda server xatoligi",
        };
      }
      await get().loadWarehouseShipments();
      await get().loadWarehouseStock();
      get().loadFinanceData();
      get().loadTradingData("sales");
      get().loadTradingData("catalog");
      get().loadFinishedGoods?.();
      return {
        success: true,
        shipment: json.shipment,
        shipmentNumber: json.shipmentNumber || json.shipment?.shipmentNumber,
        deliveryActId: json.deliveryActId || json.shipment?.deliveryActId,
      };
    } catch (e) {
      console.error("Failed to save warehouse shipment:", e);
      return { success: false, error: "Tarmoq xatoligi: server bilan bog'lanib bo'lmadi" };
    }
  },

  warehousesList: [],
  isWarehousesLoading: false,

  loadWarehouses: async (companyCode = "PRINTGOO") => {
    if (get().isWarehousesLoading) return;
    try {
      set({ isWarehousesLoading: true });
      const res = await fetch("/api/v1/warehouse/locations?company=" + encodeURIComponent(companyCode));
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          set({ warehousesList: json.data });
        }
      }
    } catch (e) {
      console.error("Failed to load warehouses list:", e);
    } finally {
      set({ isWarehousesLoading: false });
    }
  },

  carriersList: [],
  isCarriersLoading: false,

  loadCarriers: async (companyCode?: string) => {
    if (get().isCarriersLoading) return;
    try {
      set({ isCarriersLoading: true });
      const targetCompany = companyCode || (get().activeCompanyId && get().activeCompanyId !== "ALL" ? get().activeCompanyId : "ALL");
      const res = await fetch("/api/v1/warehouse/carriers?company=" + encodeURIComponent(targetCompany));
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          set({ carriersList: json.data });
        }
      }
    } catch (e) {
      console.error("Failed to load carriers list:", e);
    } finally {
      set({ isCarriersLoading: false });
    }
  },

  upsertCarrierAsync: async (carrier: Partial<CarrierRecord>, companyCode?: string) => {
    try {
      const targetCompany = companyCode || (carrier as any).companyId || (get().activeCompanyId && get().activeCompanyId !== "ALL" ? get().activeCompanyId : "ALL");
      const res = await fetch("/api/v1/warehouse/carriers?company=" + encodeURIComponent(targetCompany), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(carrier),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          await get().loadCarriers();
          return json.data;
        }
      }
      return null;
    } catch (e) {
      console.error("Failed to save carrier:", e);
      return null;
    }
  },

  deleteCarrierAsync: async (id: string, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(`/api/v1/warehouse/carriers?id=${encodeURIComponent(id)}&company=${encodeURIComponent(companyCode)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          await get().loadCarriers(companyCode);
          return true;
        }
      }
      return false;
    } catch (e) {
      console.error("Failed to delete carrier:", e);
      return false;
    }
  },

  isFinishedGoodsLoading: false,

  loadFinishedGoods: async (companyCode = "PRINTGOO") => {
    if (get().isFinishedGoodsLoading) return;
    try {
      set({ isFinishedGoodsLoading: true });
      const res = await fetch("/api/v1/warehouse/finished-goods?company=" + encodeURIComponent(companyCode));
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          set({ finishedGoods: json.data });
        }
      }
    } catch (e) {
      console.error("Failed to load finished goods:", e);
    } finally {
      set({ isFinishedGoodsLoading: false });
    }
  },

  upsertFinishedGoodAsync: async (item: any, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch("/api/v1/warehouse/finished-goods?company=" + encodeURIComponent(companyCode), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          get().loadFinishedGoods(companyCode);
          return true;
        }
      }
      return false;
    } catch (e) {
      console.error("Failed to save finished good:", e);
      return false;
    }
  },

  pendingFinishedGoodsReceipts: [],
  isPendingFgLoading: false,
  loadPendingFinishedGoods: async (companyCode = "PRINTGOO") => {
    try {
      set({ isPendingFgLoading: true });
      const res = await fetch("/api/v1/warehouse/pending-receipts?company=" + encodeURIComponent(companyCode));
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          set({ pendingFinishedGoodsReceipts: json.data });
        }
      }
    } catch (e) {
      console.error("Failed to load pending finished goods:", e);
    } finally {
      set({ isPendingFgLoading: false });
    }
  },

  confirmFinishedGoodReceiptAsync: async (fgId: string, confirmedQty?: number, locationShelf?: string, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch("/api/v1/warehouse/pending-receipts?company=" + encodeURIComponent(companyCode), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fgId, confirmedQty, locationShelf }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        get().loadPendingFinishedGoods(companyCode);
        get().loadFinishedGoods(companyCode);
        get().loadWarehouseStock(companyCode);
        return { success: true };
      }
      return { success: false, error: json.error || "Omborga qabul qilib bo'lmadi" };
    } catch (e) {
      console.error("Failed to confirm finished good receipt:", e);
      return { success: false, error: "Server bilan aloqa yo'q" };
    }
  },

  handOverFinishedGoodsAsync: async (payload, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch("/api/v1/warehouse/pending-receipts?company=" + encodeURIComponent(companyCode), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data?.packagingData) {
        get().loadPendingFinishedGoods(companyCode);
        get().loadFinishedGoods(companyCode);
        return {
          success: true,
          packagingData: json.data.packagingData,
          boxCount: Number(json.data.boxCount) || 0,
          quantity: Number(json.data.quantity) || 0,
        };
      }
      return { success: false, error: json.error || "Omborga topshirib bo'lmadi" };
    } catch (e) {
      console.error("Failed to hand over finished goods:", e);
      return { success: false, error: "Server bilan aloqa yo'q" };
    }
  },

  availableFinishedGoodsForShipment: [],
  loadAvailableFinishedGoods: async (companyCode = "PRINTGOO") => {
    try {
      const res = await fetch("/api/v1/warehouse/available-fg?company=" + encodeURIComponent(companyCode));
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          set({ availableFinishedGoodsForShipment: json.data });
          return json.data;
        }
      }
      return [];
    } catch (e) {
      console.error("Failed to load available finished goods:", e);
      return [];
    }
  },

  checkAndTriggerReorderAsync: async (payload: { originalWorkOrderId: string; divertedQty: number; buyerCustomerName: string; notes?: string }, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch("/api/v1/warehouse/reorder-check?company=" + encodeURIComponent(companyCode), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          get().refreshWorkOrders(companyCode, payload.originalWorkOrderId);
          return json.data;
        }
      }
      return null;
    } catch (e) {
      console.error("Failed to check and trigger reorder:", e);
      return null;
    }
  },

  dispatchManifests: [],
  isDispatchManifestsLoading: false,
  loadDispatchManifests: async (companyCode?: string) => {
    try {
      set({ isDispatchManifestsLoading: true });
      const targetCompany = companyCode || (get().activeCompanyId && get().activeCompanyId !== "ALL" ? get().activeCompanyId : "ALL");
      const res = await fetch("/api/v1/warehouse/manifests?company=" + encodeURIComponent(targetCompany));
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          set({ dispatchManifests: json.data });
        }
      }
    } catch (e) {
      console.error("Failed to load dispatch manifests:", e);
    } finally {
      set({ isDispatchManifestsLoading: false });
    }
  },

  upsertDispatchManifestAsync: async (manifest: any, companyCode?: string) => {
    try {
      const targetCompany = companyCode || manifest.companyId || (get().activeCompanyId && get().activeCompanyId !== "ALL" ? get().activeCompanyId : "ALL");
      const res = await fetch("/api/v1/warehouse/manifests?company=" + encodeURIComponent(targetCompany), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(manifest),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        await get().loadDispatchManifests();
        await get().loadWarehouseShipments();
        get().loadWarehouseStock();
        get().loadFinanceData();
        get().loadTradingData("sales");
        get().loadTradingData("catalog");
        return {
          success: true,
          data: json.data,
          manifestNumber: json.data?.manifestNumber || manifest.manifestNumber,
        };
      }
      return {
        success: false,
        error: json?.error || `Server xatoligi (${res.status})`,
      };
    } catch (e: any) {
      console.error("Failed to save dispatch manifest:", e);
      return {
        success: false,
        error: e?.message || "Tarmoq xatoligi",
      };
    }
  },

  inventoryCounts: [],
  isInventoryCountsLoading: false,

  loadInventoryCounts: async (companyCode = "PRINTGOO") => {
    try {
      set({ isInventoryCountsLoading: true });
      const res = await fetch("/api/v1/warehouse/inventory?company=" + encodeURIComponent(companyCode));
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          set({ inventoryCounts: json.data });
        }
      }
    } catch (e) {
      console.error("Failed to load inventory counts:", e);
    } finally {
      set({ isInventoryCountsLoading: false });
    }
  },

  upsertInventoryCountAsync: async (count: any, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch("/api/v1/warehouse/inventory?company=" + encodeURIComponent(companyCode), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(count),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          get().loadInventoryCounts(companyCode);
          get().loadWarehouseStock(companyCode);
          return true;
        }
      }
      await notifyWarehouseSaveError(res, "Inventarizatsiyani saqlab bo'lmadi");
      return false;
    } catch (e) {
      console.error("Failed to save inventory count:", e);
      return false;
    }
  },
  productionQueue: INITIAL_PRODUCTION_QUEUE,
  isProductionQueueLoading: false,
  productionQueueLoaded: false,
  workOrdersRevision: 0,

  loadProductionQueue: async (companyCode = "PRINTGOO") => {
    if (get().isProductionQueueLoading) return;
    try {
      set({ isProductionQueueLoading: true });
      const res = await fetch("/api/v1/production/work-orders?company=" + encodeURIComponent(companyCode));
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          set(() => ({
            productionQueue: json.data.filter(
              (item: any) => !item.id?.startsWith("draft-") && !item.id?.startsWith("temp-")
            ),
            productionQueueLoaded: true,
          }));
        }
      }
    } catch (e) {
      console.error("Failed to load production queue from DB:", e);
    } finally {
      set({ isProductionQueueLoading: false });
    }
  },

  loadWorkOrderAsync: async (docNo, companyCode = "PRINTGOO") => {
    const key = (docNo || "").trim();
    if (!key || key.startsWith("draft-") || key.startsWith("temp-")) return null;
    try {
      const params = new URLSearchParams({ company: companyCode, docNo: key });
      const res = await fetch(`/api/v1/production/work-orders?${params.toString()}`);
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !json.data) return null;
      const item = json.data as ProductionQueueItem;
      set((state) => {
        const idx = state.productionQueue.findIndex((q) => q.id === item.id);
        const productionQueue =
          idx === -1
            ? [item, ...state.productionQueue]
            : state.productionQueue.map((q, i) => (i === idx ? item : q));
        return { productionQueue };
      });
      return item;
    } catch (e) {
      console.error("Failed to load work order:", e);
      return null;
    }
  },

  refreshWorkOrders: (companyCode = "PRINTGOO", docNo) => {
    set((state) => ({ workOrdersRevision: state.workOrdersRevision + 1 }));
    if (get().productionQueueLoaded) {
      void get().loadProductionQueue(companyCode);
    } else if (docNo) {
      void get().loadWorkOrderAsync(docNo, companyCode);
    }
  },

  loadWorkOrderEventsAsync: async (docNo) => {
    try {
      const res = await fetch(`/api/v1/production/work-orders/${encodeURIComponent(docNo)}/events`);
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) return { success: true, events: json.events || [], schedule: json.schedule || [] };
      return { success: false, error: json.error || "Smena jurnali yuklanmadi" };
    } catch {
      return { success: false, error: "Server bilan aloqa yo'q" };
    }
  },

  saveWorkOrderEventAsync: async (docNo, event) => {
    try {
      const res = await fetch(`/api/v1/production/work-orders/${encodeURIComponent(docNo)}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(event),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) return { success: true, event: json.event };
      return { success: false, error: json.error || "Yozuv saqlanmadi" };
    } catch {
      return { success: false, error: "Server bilan aloqa yo'q" };
    }
  },

  deleteWorkOrderEventAsync: async (docNo, eventId) => {
    try {
      const res = await fetch(
        `/api/v1/production/work-orders/${encodeURIComponent(docNo)}/events?eventId=${encodeURIComponent(eventId)}`,
        { method: "DELETE" }
      );
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) return { success: true };
      return { success: false, error: json.error || "Yozuv o'chirilmadi" };
    } catch {
      return { success: false, error: "Server bilan aloqa yo'q" };
    }
  },

  upsertWorkOrderAsync: async (payload: any, companyCode = "PRINTGOO") => {
    try {
      const cu = get().currentUser;
      const bodyPayload = {
        ...payload,
        author: payload.author || (cu ? { id: cu.id, name: cu.name, role: cu.role } : undefined),
      };
      const res = await fetch("/api/v1/production/work-orders?company=" + encodeURIComponent(companyCode), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        const wo = json.workOrder || json.data || {};
        get().refreshWorkOrders(companyCode, wo.docNo || payload.docNo);
        return {
          success: true,
          workOrder: wo,
          docNo: wo.docNo || payload.docNo,
        };
      }
      return {
        success: false,
        error: json?.error || "Buyurtmani saqlashda xatolik yuz berdi",
      };
    } catch (e: any) {
      console.error("Failed to persist work order to DB:", e);
      return {
        success: false,
        error: e?.message || "Tarmoq yoki server xatoligi",
      };
    }
  },
  deleteWorkOrderAsync: async (
    docNoOrId: string,
    mode = "auto",
    reason?: string,
    companyCode = "PRINTGOO"
  ) => {
    try {
      const cu = get().currentUser;
      const params = new URLSearchParams({
        company: companyCode,
        mode,
      });
      if (reason) params.set("reason", reason);

      const res = await fetch(
        `/api/v1/production/work-orders/${encodeURIComponent(docNoOrId)}?${params.toString()}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            author: cu ? { id: cu.id, name: cu.fullName || cu.username, role: cu.role } : undefined,
          }),
        }
      );

      const json = await res.json();
      if (!res.ok || !json.success) {
        return {
          success: false,
          error: json.error || "Buyurtmani o'chirishda xatolik yuz berdi",
        };
      }

      // Local state yangilash
      const docNo = json.docNo || docNoOrId;
      const returnMode = json.mode || mode;

      set((state) => {
        let updatedQueue = [...state.productionQueue];
        if (returnMode === "deleted") {
          updatedQueue = updatedQueue.filter(
            (q) =>
              q.id !== docNo &&
              q.docNo !== docNo &&
              q.id !== docNoOrId &&
              q.docNo !== docNoOrId
          );
        } else if (returnMode === "cancelled") {
          updatedQueue = updatedQueue.map((q) =>
            q.id === docNo ||
            q.docNo === docNo ||
            q.id === docNoOrId ||
            q.docNo === docNoOrId
              ? { ...q, status: "Cancelled", stage: "Queue" as any }
              : q
          );
        }

        // Agar ochiq vkladka bo'lsa, uni yopish yoki yangilash
        const targetTab = state.tabs.find(
          (t) =>
            t.id === docNo ||
            t.id === docNoOrId ||
            (t.documentData &&
              (t.documentData.docNo === docNo || t.documentData.docNo === docNoOrId))
        );
        let updatedTabs = state.tabs;
        let newActiveTabId = state.activeTabId;

        if (targetTab) {
          if (returnMode === "deleted") {
            updatedTabs = state.tabs.filter((t) => t.id !== targetTab.id);
            if (newActiveTabId === targetTab.id) {
              const remaining = updatedTabs.filter((t) => t.type !== "registry");
              newActiveTabId = remaining.length > 0 ? remaining[remaining.length - 1].id : "registry-work-orders";
            }
          } else {
            updatedTabs = state.tabs.map((t) =>
              t.id === targetTab.id
                ? {
                    ...t,
                    title: `[Bekor qilindi] ${targetTab.title.replace(/^\[Bekor qilindi\]\s*/, "")}`,
                    documentData: {
                      ...(t.documentData || {}),
                      status: "Cancelled",
                    },
                  }
                : t
            );
          }
        }

        return {
          productionQueue: updatedQueue,
          tabs: updatedTabs,
          activeTabId: newActiveTabId,
        };
      });

      get().refreshWorkOrders(companyCode, returnMode === "deleted" ? undefined : docNo);

      return {
        success: true,
        mode: returnMode,
        docNo,
        message: json.message,
      };
    } catch (e) {
      console.error("deleteWorkOrderAsync error:", e);
      return {
        success: false,
        error: e instanceof Error ? e.message : "Tarmoq xatoligi yuz berdi",
      };
    }
  },
  machines: [],
  isMachinesLoading: false,
  loadMachines: async () => {
    if (get().isMachinesLoading) return;
    set({ isMachinesLoading: true });
    try {
      const res = await fetch("/api/v1/production/machines");
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        set({ machines: json.data, isMachinesLoading: false });
      } else {
        set({ isMachinesLoading: false });
      }
    } catch (err) {
      console.error("loadMachines error:", err);
      set({ isMachinesLoading: false });
    }
  },
  // Throws on any failure, so callers never mistake a rejected save for a saved one.
  upsertMachineAsync: async (machine: MachineRecord) => {
    const isExisting = Boolean(machine.id && !machine.id.startsWith("new-") && !machine.id.startsWith("MAC-NEW-"));
    const method = isExisting ? "PUT" : "POST";
    const url = isExisting
      ? `/api/v1/production/machines/${machine.id}`
      : `/api/v1/production/machines`;

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(machine),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success || !json.data?.id) {
      throw new Error(json?.error || `Server xatoligi (${res.status})`);
    }
    const savedMachine = json.data;
    set((state) => {
      const exists = state.machines.some((m) => m.id === savedMachine.id || (machine.id && m.id === machine.id));
      return {
        machines: exists
          ? state.machines.map((m) => (m.id === savedMachine.id || m.id === machine.id ? savedMachine : m))
          : [savedMachine, ...state.machines],
      };
    });
    return savedMachine;
  },
  deleteMachineAsync: async (id: string) => {
    try {
      const res = await fetch(`/api/v1/production/machines/${id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (json.success) {
        set((state) => ({
          machines: state.machines.filter((m) => m.id !== id),
        }));
        return true;
      }
    } catch (err) {
      console.error("deleteMachineAsync error:", err);
    }
    return false;
  },
  diesTooling: [],
  isDiesToolingLoading: false,
  loadDiesToolingAsync: async (companyCode = "PRINTGOO") => {
    if (get().isDiesToolingLoading) return;
    set({ isDiesToolingLoading: true });
    try {
      const res = await fetch(`/api/v1/master/printing/dies?company=${companyCode}`);
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        set({ diesTooling: json.data, isDiesToolingLoading: false });
      } else {
        set({ isDiesToolingLoading: false });
      }
    } catch (err) {
      console.error("loadDiesToolingAsync error:", err);
      set({ isDiesToolingLoading: false });
    }
  },
  upsertDieToolingAsync: async (tool: Partial<DieToolingRecord>, companyCode = "PRINTGOO", opts) => {
    try {
      const isExisting = Boolean(tool.id && !tool.id.startsWith("new-") && !tool.id.startsWith("DIE-NEW-"));
      const method = isExisting ? "PUT" : "POST";
      const url = `/api/v1/master/printing/dies`;

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...tool, companyCode }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        const savedTool = json.data;
        set((state) => {
          const exists = state.diesTooling.some(
            (t) => t.id === savedTool.id || (tool.id && t.id === tool.id)
          );
          return {
            diesTooling: exists
              ? state.diesTooling.map((t) => (t.id === savedTool.id || t.id === tool.id ? savedTool : t))
              : [savedTool, ...state.diesTooling],
          };
        });
        return savedTool;
      }
      throw new Error(json?.error || `Server javobi: ${res.status}`);
    } catch (err) {
      console.error("upsertDieToolingAsync error:", err);
      if (opts?.throwOnError) throw err;
    }
    return null;
  },
  deleteDieToolingAsync: async (id: string, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(`/api/v1/master/printing/dies?id=${id}&company=${companyCode}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (json.success) {
        set((state) => ({
          diesTooling: state.diesTooling.filter((t) => t.id !== id && t.code !== id),
        }));
        return true;
      }
    } catch (err) {
      console.error("deleteDieToolingAsync error:", err);
    }
    return false;
  },
  companiesList: [],
  isCompaniesLoading: false,
  activeCompanyId: "ALL",
  setActiveCompanyId: (id) => set({ activeCompanyId: id }),
  plants: [],
  isPlantsLoading: false,
  tariffs: [],
  isTariffsLoading: false,
  workRates: [],
  isWorkRatesLoading: false,
  users: INITIAL_SYSTEM_USERS,
  isUsersLoading: false,
  employees: [],
  isEmployeesLoading: false,
  attendance: [],
  piecework: [],
  payrolls: [],
  departmentsList: [],
  isDepartmentsLoading: false,
  positionsList: [],
  shiftsList: [],
  biometricDevices: [],
  customerTooling: INITIAL_CUSTOMER_TOOLING,
  finishedGoods: INITIAL_FINISHED_GOODS,

  // ── Trading & Accessories State & Methods ─────────────────────────────────
  tradingSales: INITIAL_TRADING_SALES,
  tradingOrders: [],
  tradingYttEntities: INITIAL_YTT_ENTITIES,
  tradingImports: INITIAL_IMPORT_BATCHES,
  tradingCatalog: [],
  tradingSettlements: INITIAL_SETTLEMENT_LEDGERS,
  isTradingLoading: false,

  loadTradingData: async (type, companyCode = "PRINTGOO") => {
    set({ isTradingLoading: true });
    try {
      if (type === "sales") {
        const res = await fetch(`/api/v1/trading/sales?company=${encodeURIComponent(companyCode)}`);
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) set({ tradingSales: json.data });
      } else if (type === "orders") {
        const res = await fetch(`/api/v1/trading/orders?company=${encodeURIComponent(companyCode)}`);
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) set({ tradingOrders: json.data });
      } else if (type === "ytt-limits") {
        const res = await fetch(`/api/v1/trading/ytt-limits?company=${encodeURIComponent(companyCode)}`);
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) set({ tradingYttEntities: json.data });
      } else if (type === "imports") {
        const res = await fetch(`/api/v1/trading/imports?company=${encodeURIComponent(companyCode)}`);
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) set({ tradingImports: json.data });
      } else if (type === "catalog") {
        const res = await fetch(`/api/v1/trading/catalog?company=${encodeURIComponent(companyCode)}`);
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) set({ tradingCatalog: json.data });
      } else if (type === "settlements") {
        const res = await fetch(`/api/v1/trading/settlements?company=${encodeURIComponent(companyCode)}`);
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) set({ tradingSettlements: json.data });
      }
    } catch (err) {
      console.error(`loadTradingData (${type}) error:`, err);
    } finally {
      set({ isTradingLoading: false });
    }
  },

  upsertTradingSaleAsync: async (sale, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(`/api/v1/trading/sales?company=${encodeURIComponent(companyCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sale),
      });
      const json = await res.json();
      if (json.success && json.data) {
        get().loadTradingData("sales", companyCode);
        get().loadTradingData("ytt-limits", companyCode);
        get().loadTradingData("catalog", companyCode);
        get().loadTradingData("settlements", companyCode);
        return json.data;
      }
    } catch (err) {
      console.error("upsertTradingSaleAsync error:", err);
    }
    return null;
  },

  deleteTradingSaleAsync: async (id, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(`/api/v1/trading/sales?id=${id}&company=${encodeURIComponent(companyCode)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (json.success) {
        set((state) => ({
          tradingSales: state.tradingSales.filter((s) => s.id !== id),
        }));
        return true;
      }
    } catch (err) {
      console.error("deleteTradingSaleAsync error:", err);
    }
    return false;
  },

  upsertTradingOrderAsync: async (order, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(`/api/v1/trading/orders?company=${encodeURIComponent(companyCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(order),
      });
      const json = await res.json();
      if (json.success && json.data) {
        get().loadTradingData("orders", companyCode);
        return json.data;
      }
    } catch (err) {
      console.error("upsertTradingOrderAsync error:", err);
    }
    return null;
  },

  deleteTradingOrderAsync: async (id, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(`/api/v1/trading/orders?id=${id}&company=${encodeURIComponent(companyCode)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (json.success) {
        set((state) => ({
          tradingOrders: state.tradingOrders.filter((o) => o.id !== id),
        }));
        return true;
      }
    } catch (err) {
      console.error("deleteTradingOrderAsync error:", err);
    }
    return false;
  },

  convertTradingOrderToSaleAsync: async (orderId, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(`/api/v1/trading/orders/${orderId}/convert?company=${encodeURIComponent(companyCode)}`, {
        method: "POST",
      });
      const json = await res.json();
      if (json.success) {
        get().loadTradingData("orders", companyCode);
        get().loadTradingData("sales", companyCode);
        return { saleId: json.saleId, docNo: json.docNo };
      }
    } catch (err) {
      console.error("convertTradingOrderToSaleAsync error:", err);
    }
    return null;
  },

  upsertTradingImportAsync: async (batch, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(`/api/v1/trading/imports?company=${encodeURIComponent(companyCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(batch),
      });
      const json = await res.json();
      if (json.success && json.data) {
        get().loadTradingData("imports", companyCode);
        get().loadTradingData("catalog", companyCode);
        return json.data;
      }
    } catch (err) {
      console.error("upsertTradingImportAsync error:", err);
    }
    return null;
  },

  allocateTradingImportToStockAsync: async (batchId, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(`/api/v1/trading/imports/${batchId}/allocate?company=${encodeURIComponent(companyCode)}`, {
        method: "POST",
      });
      const json = await res.json();
      if (json.success) {
        get().loadTradingData("imports", companyCode);
        get().loadTradingData("catalog", companyCode);
        return true;
      }
    } catch (err) {
      console.error("allocateTradingImportToStockAsync error:", err);
    }
    return false;
  },

  upsertTradingCatalogItemAsync: async (item, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(`/api/v1/trading/catalog?company=${encodeURIComponent(companyCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      const json = await res.json();
      if (json.success && json.data) {
        get().loadTradingData("catalog", companyCode);
        return json.data;
      }
    } catch (err) {
      console.error("upsertTradingCatalogItemAsync error:", err);
    }
    return null;
  },

  deleteTradingCatalogItemAsync: async (id, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(`/api/v1/trading/catalog?id=${id}&company=${encodeURIComponent(companyCode)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (json.success) {
        set((state) => ({
          tradingCatalog: state.tradingCatalog.filter((c) => c.id !== id),
        }));
        return true;
      }
    } catch (err) {
      console.error("deleteTradingCatalogItemAsync error:", err);
    }
    return false;
  },

  upsertYttEntityAsync: async (ytt, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(`/api/v1/trading/ytt-limits?company=${encodeURIComponent(companyCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ytt),
      });
      const json = await res.json();
      if (json.success && json.data) {
        get().loadTradingData("ytt-limits", companyCode);
        get().loadCompanies();
        return json.data;
      }
    } catch (err) {
      console.error("upsertYttEntityAsync error:", err);
    }
    return null;
  },

  recordTradingPaymentAsync: async (payload, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(`/api/v1/trading/settlements?company=${encodeURIComponent(companyCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (json.success) {
        get().loadTradingData("settlements", companyCode);
        return true;
      }
    } catch (err) {
      console.error("recordTradingPaymentAsync error:", err);
    }
    return false;
  },
  masterSpecifications: [],
  isSpecificationsLoading: false,

  loadSpecificationsAsync: async () => {
    if (get().isSpecificationsLoading) return;
    set({ isSpecificationsLoading: true });
    try {
      const res = await fetch("/api/v1/production/specifications");
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        set({ masterSpecifications: json.data, isSpecificationsLoading: false });
      } else {
        set({ isSpecificationsLoading: false });
      }
    } catch (err) {
      console.error("loadSpecificationsAsync error:", err);
      set({ isSpecificationsLoading: false });
    }
  },

  upsertMasterSpecification: (spec) =>
    set((state) => {
      const exists = state.masterSpecifications.some((s) => s.code === spec.code || s.id === spec.id);
      return {
        masterSpecifications: exists
          ? state.masterSpecifications.map((s) => (s.code === spec.code || s.id === spec.id ? { ...s, ...spec } : s))
          : [spec, ...state.masterSpecifications],
      };
    }),

  upsertSpecificationAsync: async (spec: any) => {
    try {
      const isExisting = Boolean(
        spec.id &&
        !String(spec.id).startsWith("new-") &&
        !String(spec.id).startsWith("SPEC-NEW-") &&
        !String(spec.id).startsWith("SPEC-00") &&
        String(spec.id).length > 20
      );

      const targetId = spec.id;
      const res = await fetch(`/api/v1/production/specifications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(spec),
      });
      const json = await res.json();
      if (json.success && json.data) {
        const savedSpec = json.data;
        set((state) => {
          const exists = state.masterSpecifications.some(
            (s) => s.id === savedSpec.id || s.code === savedSpec.code || (targetId && s.id === targetId)
          );
          return {
            masterSpecifications: exists
              ? state.masterSpecifications.map((s) =>
                  s.id === savedSpec.id || s.code === savedSpec.code || (targetId && s.id === targetId) ? savedSpec : s
                )
              : [savedSpec, ...state.masterSpecifications],
          };
        });
        return savedSpec;
      }
    } catch (err) {
      console.error("upsertSpecificationAsync error:", err);
    }
    return null;
  },

  deleteSpecificationAsync: async (idOrCode: string) => {
    try {
      const res = await fetch(`/api/v1/production/specifications/${encodeURIComponent(idOrCode)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (json.success) {
        set((state) => ({
          masterSpecifications: state.masterSpecifications.filter(
            (s) => s.id !== idOrCode && s.code !== idOrCode
          ),
        }));
        return true;
      }
    } catch (err) {
      console.error("deleteSpecificationAsync error:", err);
    }
    return false;
  },

  upsertFinishedGood: (item) =>
    set((state) => {
      const exists = state.finishedGoods.some((fg) => fg.id === item.id);
      return {
        finishedGoods: exists
          ? state.finishedGoods.map((fg) => (fg.id === item.id ? item : fg))
          : [item, ...state.finishedGoods],
      };
    }),

  shipFromFinishedGood: (id, shipQty, shipmentDocNo) =>
    set((state) => {
      const updated = state.finishedGoods.map((fg) => {
        if (fg.id !== id) return fg;
        const newShipped = fg.shippedQty + shipQty;
        const newStock = Math.max(0, fg.producedQty - newShipped);
        const newStatus: FinishedGoodStockRecord["status"] =
          newStock === 0 ? "Shipped" : newShipped > 0 ? "Partially Shipped" : "In Stock";
        return {
          ...fg,
          shippedQty: newShipped,
          stockQty: newStock,
          totalStockValue: Number((newStock * fg.costPricePerUnit).toFixed(2)),
          status: newStatus,
          notes: shipmentDocNo
            ? `${fg.notes ? fg.notes + " • " : ""}${shipmentDocNo} orqali ${shipQty} dona yuklandi.`
            : fg.notes,
        };
      });
      return { finishedGoods: updated };
    }),

  upsertMachine: (machine) =>
    set((state) => {
      const exists = state.machines.some((m) => m.id === machine.id);
      return {
        machines: exists
          ? state.machines.map((m) => (m.id === machine.id ? machine : m))
          : [machine, ...state.machines],
      };
    }),

  upsertPlant: (plant) =>
    set((state) => {
      const exists = state.plants.some((p) => p.id === plant.id);
      return {
        plants: exists
          ? state.plants.map((p) => (p.id === plant.id ? plant : p))
          : [plant, ...state.plants],
      };
    }),

  loadCompanies: async () => {
    if (get().isCompaniesLoading) return;
    set({ isCompaniesLoading: true });
    try {
      const res = await fetch("/api/v1/settings/companies");
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        set({ companiesList: json.data, isCompaniesLoading: false });
      } else {
        set({ isCompaniesLoading: false });
      }
    } catch (e) {
      console.error("loadCompanies error:", e);
      set({ isCompaniesLoading: false });
    }
  },

  upsertCompanyAsync: async (payload) => {
    try {
      const res = await fetch("/api/v1/settings/companies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          const savedComp: CompanyRecord = json.data;
          set((state) => ({
            companiesList: state.companiesList
              .filter((c) => c.id !== payload.id && c.id !== savedComp.id)
              .concat(savedComp),
          }));
          await get().loadCompanies();
          await get().loadTradingData("ytt-limits");
          return savedComp;
        }
      }
      return null;
    } catch (err) {
      console.error("upsertCompanyAsync error:", err);
      return null;
    }
  },

  deleteCompanyAsync: async (id) => {
    try {
      const res = await fetch(`/api/v1/settings/companies?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          set((state) => ({
            companiesList: state.companiesList.filter((c) => c.id !== id),
          }));
          get().loadTradingData("ytt-limits");
          return true;
        }
      }
      return false;
    } catch (err) {
      console.error("deleteCompanyAsync error:", err);
      return false;
    }
  },

  openNewCompanyTab: () => {
    const tabId = `tab-company-new-${Date.now()}`;
    const newComp: Partial<CompanyRecord> = {
      id: `new-${Date.now()}`,
      code: `COMP-${Date.now().toString().slice(-4)}`,
      name: "Yangi Tashkilot",
      legalType: "MChJ",
      annualLimitUzs: 1_000_000_000,
      currentTurnoverUzs: 0,
      baseCurrency: "UZS",
      status: "Active",
      isVatPayer: true,
    };
    get().openTab({
      id: tabId,
      title: "Yangi Tashkilot *",
      type: "company-detail",
      module: "settings",
      documentData: newComp,
      isUnsaved: true,
    });
    return tabId;
  },

  openNewPlantTab: () => {
    const plantsList = get().plants || [];
    const openPlantDraftCodes = (get().tabs || [])
      .filter((t) => t.type === "plant-detail" && t.documentData?.code)
      .map((t) => String(t.documentData.code));
    const allExistingCodes = [
      ...plantsList.map((p) => p.code),
      ...openPlantDraftCodes,
    ];
    const newCode = generateNextPlantCode(allExistingCodes);
    const newId = `PLT-${Date.now().toString().slice(-6)}`;
    const newPlant: PlantRecord = createEmptyPlant(newId, newCode);

    // NOTE: We do not call upsertPlant here so unsaved drafts never appear as ghost rows in the grid.
    const tabId = `plant-${newPlant.id}`;
    get().openTab({
      id: tabId,
      title: "Yangi korxona / tashkilot *",
      type: "plant-detail",
      module: "settings",
      documentData: newPlant,
      isUnsaved: false,
    });
    return tabId;
  },

  fetchPlants: async () => {
    if (get().isPlantsLoading) return;
    set({ isPlantsLoading: true });
    try {
      const res = await fetch("/api/v1/production/sites?companyCode=PRINTGOO");
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        const dbPlants = json.data.map(branchToPlantRecord);
        set({ plants: dbPlants, isPlantsLoading: false });
      } else {
        set({ isPlantsLoading: false });
      }
    } catch (e) {
      console.error("fetchPlants error:", e);
      set({ isPlantsLoading: false });
    }
  },

  savePlantToDb: async (plant) => {
    try {
      const isNewDraft = plant.id.startsWith("PLT-") && plant.id.length < 15;
      const res = await fetch("/api/v1/production/sites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyCode: "PRINTGOO",
          id: isNewDraft ? undefined : plant.id,
          name: plant.name.trim(),
          code: plant.code?.trim() || `BR-${Math.floor(1000 + Math.random() * 9000)}`,
          shortName: plant.shortName?.trim() || null,
          legalEntityName: plant.legalEntityName?.trim() || null,
          branchType: plant.branchType?.trim() || null,
          tin: plant.tin?.trim() || null,
          vatNumber: plant.vatNumber?.trim() || null,
          oked: plant.oked?.trim() || null,
          address: plant.address?.trim() || null,
          legalAddress: plant.legalAddress?.trim() || null,
          landmark: plant.landmark?.trim() || null,
          phone: plant.phone?.trim() || null,
          email: plant.email?.trim() || null,
          director: plant.director?.trim() || null,
          directorPhone: plant.directorPhone?.trim() || null,
          chiefAccountant: plant.chiefAccountant?.trim() || null,
          chiefAccountantPhone: plant.chiefAccountantPhone?.trim() || null,
          productionHead: plant.productionHead?.trim() || null,
          productionHeadPhone: plant.productionHeadPhone?.trim() || null,
          shiftRegime: plant.shiftRegime?.trim() || null,
          workingHours: plant.workingHours?.trim() || null,
          daysOfWeek: plant.daysOfWeek?.trim() || null,
          totalFloorAreaM2: Number(plant.totalFloorAreaM2) || 0,
          machinesCount: Number(plant.machinesCount) || 0,
          status: plant.status || "Active",
          isMain: !!plant.isMain,
          isActive: plant.status !== "Inactive",
          departments: Array.isArray(plant.departments) ? plant.departments : [],
          warehouses: Array.isArray(plant.warehouses) ? plant.warehouses : [],
          bankAccounts: Array.isArray(plant.bankAccounts) ? plant.bankAccounts : [],
          integration: plant.integration || {},
          notes: plant.notes?.trim() || null,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          const savedBranch = json.data;
          const fullPlant: PlantRecord = branchToPlantRecord(savedBranch);

          // 1. Replace tab ID if open from draft to real DB ID
          if (plant.id !== savedBranch.id) {
            get().replaceTabId(`plant-${plant.id}`, `plant-${savedBranch.id}`, savedBranch.name, fullPlant);
          } else {
            get().updateTabData(`plant-${savedBranch.id}`, fullPlant, savedBranch.name);
          }

          // 2. Remove draft and clean in-memory plants list
          set((state) => ({
            plants: state.plants
              .filter((p) => p.id !== plant.id && p.id !== savedBranch.id)
              .concat(fullPlant),
          }));

          // 3. Sync lookup store (used in work order combobox)
          useLookupStore.getState().syncWithServer();

          // 4. Refresh full list from DB so no ghosts or duplicates exist
          await get().fetchPlants();
          return true;
        }
      }
      return false;
    } catch (err) {
      console.error("savePlantToDb error:", err);
      return false;
    }
  },

  deletePlantFromDb: async (id) => {
    try {
      const res = await fetch(`/api/v1/production/sites?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          set((state) => ({
            plants: state.plants.filter((p) => p.id !== id),
          }));
          useLookupStore.getState().syncWithServer();
          return true;
        }
      }
      return false;
    } catch (err) {
      console.error("deletePlantFromDb error:", err);
      return false;
    }
  },

  // ── Work rates (Ish turlari narxlari — sdelka) ───────────────────────────
  fetchWorkRates: async (companyCode = "PRINTGOO") => {
    if (get().isWorkRatesLoading) return;
    set({ isWorkRatesLoading: true });
    try {
      const res = await fetch(`/api/v1/settings/work-rates?companyCode=${encodeURIComponent(companyCode)}`);
      const json = await res.json();
      set({ workRates: json.success && Array.isArray(json.data) ? json.data : get().workRates, isWorkRatesLoading: false });
    } catch (e) {
      console.error("fetchWorkRates error:", e);
      set({ isWorkRatesLoading: false });
    }
  },

  saveWorkRate: async (rate, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(`/api/v1/settings/work-rates?companyCode=${encodeURIComponent(companyCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rate),
      });
      const json = await res.json();
      if (!json.success || !json.workRate) return null;
      const saved: WorkRateRecord = json.workRate;
      set((state) => ({
        workRates: state.workRates.some((r) => r.id === saved.id)
          ? state.workRates.map((r) => (r.id === saved.id ? saved : r))
          : [...state.workRates, saved].sort((a, b) => a.code.localeCompare(b.code)),
      }));
      return saved;
    } catch (err) {
      console.error("saveWorkRate error:", err);
      return null;
    }
  },

  deleteWorkRate: async (id, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(
        `/api/v1/settings/work-rates?id=${encodeURIComponent(id)}&companyCode=${encodeURIComponent(companyCode)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!json.success) return false;
      set((state) => ({ workRates: state.workRates.filter((r) => r.id !== id) }));
      return true;
    } catch (err) {
      console.error("deleteWorkRate error:", err);
      return false;
    }
  },

  // ── Tariffs & Pricing Rules (Settings & Production) ───────────────────────
  fetchTariffs: async (companyCode = "PRINTGOO") => {
    if (get().isTariffsLoading) return;
    set({ isTariffsLoading: true });
    try {
      const res = await fetch(`/api/v1/settings/tariffs?companyCode=${encodeURIComponent(companyCode)}`);
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        set({ tariffs: json.data, isTariffsLoading: false });
      } else {
        set({ isTariffsLoading: false });
      }
    } catch (e) {
      console.error("fetchTariffs error:", e);
      set({ isTariffsLoading: false });
    }
  },

  saveTariffToDb: async (tariff, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(`/api/v1/settings/tariffs?companyCode=${encodeURIComponent(companyCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(tariff),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.tariff) {
          get().upsertTariff(json.tariff);
          await get().fetchTariffs(companyCode);
          return json.tariff;
        }
      }
      return null;
    } catch (err) {
      console.error("saveTariffToDb error:", err);
      return null;
    }
  },

  deleteTariffFromDb: async (id, companyCode = "PRINTGOO") => {
    try {
      const res = await fetch(`/api/v1/settings/tariffs?id=${encodeURIComponent(id)}&companyCode=${encodeURIComponent(companyCode)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          set((state) => ({
            tariffs: state.tariffs.filter((t) => t.id !== id && t.code !== id),
          }));
          return true;
        }
      }
      return false;
    } catch (err) {
      console.error("deleteTariffFromDb error:", err);
      return false;
    }
  },

  upsertTariff: (tariff) =>
    set((state) => {
      const exists = state.tariffs.some((t) => t.id === tariff.id || t.code === tariff.code);
      return {
        tariffs: exists
          ? state.tariffs.map((t) => (t.id === tariff.id || t.code === tariff.code ? tariff : t))
          : [tariff, ...state.tariffs],
      };
    }),

  openNewTariffTab: () => {
    const list = get().tariffs || [];
    const maxNum = list.reduce((max, t) => {
      const match = t.code.match(/TRF-(\d+)/i);
      return match ? Math.max(max, parseInt(match[1], 10)) : max;
    }, 0);
    const newCode = `TRF-${String(maxNum + 1).padStart(3, "0")}`;
    const newTariff = createEmptyTariff(`tariff-${Date.now()}`, newCode);

    const tabId = `tariff-${newTariff.id}`;
    get().openTab({
      id: tabId,
      title: `${newTariff.code}: Yangi me'yoriy tarif *`,
      type: "tariff-detail",
      module: "settings",
      documentData: newTariff,
      isUnsaved: false,
    });
    return tabId;
  },

  upsertUser: (user) =>
    set((state) => {
      const exists = state.users.some((u) => u.id === user.id);
      const newUsers = exists
        ? state.users.map((u) => (u.id === user.id ? user : u))
        : [user, ...state.users];

      let updatedCurrentUser = state.currentUser;
      const isCurrent =
        state.currentUser &&
        (state.currentUser.id === user.id ||
          state.currentUser.id === user.code ||
          state.currentUser.username === user.username ||
          state.currentUser.email === user.email);

      if (isCurrent) {
        updatedCurrentUser = {
          ...state.currentUser,
          name: user.fullName || user.username || state.currentUser.name,
          fullName: user.fullName || state.currentUser.fullName,
          avatar: user.avatar,
          initials: getUserInitials(user.fullName || user.username || state.currentUser.name, "AD"),
          role: user.role || state.currentUser.role,
          department: user.department || state.currentUser.department,
          plant: user.plant || state.currentUser.plant,
        };
        try {
          localStorage.setItem("printgoo_user", JSON.stringify(updatedCurrentUser));
        } catch {}
      }

      return {
        users: newUsers,
        currentUser: updatedCurrentUser,
      };
    }),

  deleteUser: (id) =>
    set((state) => ({
      users: state.users.filter((u) => u.id !== id),
    })),

  fetchUsers: async () => {
    set({ isUsersLoading: true });
    try {
      const res = await fetch("/api/v1/settings/users");
      const json = await res.json();
      if (json.success && Array.isArray(json.users)) {
        set({ users: json.users, isUsersLoading: false });
      } else {
        set({ isUsersLoading: false });
      }
    } catch {
      set({ isUsersLoading: false });
    }
  },

  saveUserToDb: async (user) => {
    try {
      // Bazadagi foydalanuvchining id si har doim UUID; qoralama id (user-new-*, USR-1234) yangi yozuv degani
      const isExisting = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user.id || "");
      const url = isExisting
        ? `/api/v1/settings/users/${encodeURIComponent(user.id)}`
        : "/api/v1/settings/users";
      const method = isExisting ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(user),
      });

      const json = await res.json();
      if (json.success && json.user) {
        // Yangi yozuv: lokal qoralama nusxasini bazadagi (UUID li) yozuv bilan almashtiramiz
        if (!isExisting && json.user.id !== user.id) {
          get().deleteUser(user.id);
        }
        get().upsertUser(json.user);
        return json.user as SystemUserRecord;
      }
      return null;
    } catch (e) {
      console.error("[saveUserToDb error]:", e);
      return null;
    }
  },

  deleteUserFromDb: async (id) => {
    try {
      const res = await fetch(`/api/v1/settings/users/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (json.success) {
        get().deleteUser(id);
        return true;
      }
      return false;
    } catch (e) {
      console.error("[deleteUserFromDb error]:", e);
      return false;
    }
  },

  resetUserPasswordInDb: async (id, newPassword) => {
    try {
      const res = await fetch(`/api/v1/settings/users/${encodeURIComponent(id)}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword }),
      });
      const json = await res.json();
      return Boolean(json.success);
    } catch (e) {
      console.error("[resetUserPasswordInDb error]:", e);
      return false;
    }
  },

  checkAuthSession: async () => {
    try {
      const res = await fetch("/api/v1/auth/me");
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.user) {
          const u = json.user;
          const userProfile: UserProfile = {
            id: u.id,
            code: u.code,
            username: u.username,
            name: u.fullName,
            fullName: u.fullName,
            email: u.email,
            phone: u.phone,
            role: u.role,
            department: u.department,
            plant: u.plant,
            initials: getUserInitials(u.fullName || u.username, "AD"),
            defaultModule: u.defaultModule,
            avatar: u.avatar,
            permissions: u.permissions,
            scope: u.scope,
            security: u.security,
          };
          get().login(userProfile);
          return true;
        }
      }
    } catch {}
    return false;
  },

  setEmployees: (employees) => set({ employees }),

  loadEmployees: async (companyCode = "PRINTGOO") => {
    if (get().isEmployeesLoading) return;
    set({ isEmployeesLoading: true });
    try {
      const res = await fetch(`/api/v1/hr/employees?company=${companyCode}`);
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        set({ employees: json.data });
      }
    } catch (err) {
      console.error("loadEmployees error:", err);
    }
  },

  setBiometricDevices: (biometricDevices) => set({ biometricDevices }),

  upsertBiometricDevice: (device) =>
    set((state) => {
      const exists = state.biometricDevices.some((d) => d.id === device.id);
      return {
        biometricDevices: exists
          ? state.biometricDevices.map((d) => (d.id === device.id ? device : d))
          : [device, ...state.biometricDevices],
      };
    }),

  removeBiometricDevice: (id) =>
    set((state) => ({
      biometricDevices: state.biometricDevices.filter((d) => d.id !== id),
    })),

  upsertEmployee: (emp) =>
    set((state) => {
      const exists = state.employees.some((e) => e.id === emp.id);
      return {
        employees: exists
          ? state.employees.map((e) => (e.id === emp.id ? emp : e))
          : [emp, ...state.employees],
      };
    }),

  upsertAttendance: (att) =>
    set((state) => {
      const exists = state.attendance.some((a) => a.id === att.id);
      return {
        attendance: exists
          ? state.attendance.map((a) => (a.id === att.id ? att : a))
          : [att, ...state.attendance],
      };
    }),

  upsertPiecework: (pw) =>
    set((state) => {
      const exists = state.piecework.some((p) => p.id === pw.id);
      return {
        piecework: exists
          ? state.piecework.map((p) => (p.id === pw.id ? pw : p))
          : [pw, ...state.piecework],
      };
    }),

  upsertPayroll: (pay) =>
    set((state) => {
      const exists = state.payrolls.some((p) => p.id === pay.id);
      return {
        payrolls: exists
          ? state.payrolls.map((p) => (p.id === pay.id ? pay : p))
          : [pay, ...state.payrolls],
      };
    }),

  setDepartmentsList: (departmentsList) => set({ departmentsList }),

  loadDepartments: async (companyCode = "PRINTGOO") => {
    if (get().isDepartmentsLoading) return;
    try {
      set({ isDepartmentsLoading: true });
      const res = await fetch("/api/v1/hr/departments?company=" + encodeURIComponent(companyCode));
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          set({ departmentsList: json.data });
        }
      }
    } catch (e) {
      console.error("Failed to load departments:", e);
    } finally {
      set({ isDepartmentsLoading: false });
    }
  },
  setPositionsList: (positionsList) => set({ positionsList }),

  upsertDepartment: (dept) =>
    set((state) => {
      const exists = state.departmentsList.some((d) => d.id === dept.id);
      return {
        departmentsList: exists
          ? state.departmentsList.map((d) => (d.id === dept.id ? dept : d))
          : [dept, ...state.departmentsList],
      };
    }),

  upsertPosition: (pos) =>
    set((state) => {
      const exists = state.positionsList.some((p) => p.id === pos.id);
      return {
        positionsList: exists
          ? state.positionsList.map((p) => (p.id === pos.id ? pos : p))
          : [pos, ...state.positionsList],
      };
    }),

  upsertShift: (shift) =>
    set((state) => {
      const exists = state.shiftsList.some((s) => s.id === shift.id);
      return {
        shiftsList: exists
          ? state.shiftsList.map((s) => (s.id === shift.id ? shift : s))
          : [shift, ...state.shiftsList],
      };
    }),

  upsertCustomerTooling: (tool) =>
    set((state) => {
      const exists = state.customerTooling.some((t) => t.id === tool.id);
      return {
        customerTooling: exists
          ? state.customerTooling.map((t) => (t.id === tool.id ? tool : t))
          : [tool, ...state.customerTooling],
      };
    }),

  upsertCustomer: (customer) =>
    set((state) => {
      const exists = state.crmCustomers.some((c) => c.id === customer.id);
      const updatedCustomers = exists
        ? state.crmCustomers.map((c) => (c.id === customer.id ? customer : c))
        : [customer, ...state.crmCustomers];

      // Also ensure customer exists in clientSettlements so Finance & CRM stay in sync
      const inSettlements = state.clientSettlements.some(
        (s) => s.customer.toLowerCase() === customer.name.toLowerCase()
      );
      const updatedSettlements = inSettlements
        ? state.clientSettlements.map((s) =>
            s.customer.toLowerCase() === customer.name.toLowerCase()
              ? { ...s, customerTin: customer.tin, contractNo: customer.contractNo }
              : s
          )
        : [
            {
              id: `STL-00${state.clientSettlements.length + 1}`,
              customer: customer.name,
              customerTin: customer.tin,
              contractNo: customer.contractNo,
              openingBalance: 0,
              totalDebit: 0,
              totalCredit: 0,
              closingBalance: 0,
              currency: "USD",
              lastActivityDate: new Date().toISOString().split("T")[0],
              status: "Settled" as const,
              ledger: [],
            },
            ...state.clientSettlements,
          ];

      return {
        crmCustomers: updatedCustomers,
        clientSettlements: updatedSettlements,
      };
    }),

  upsertWarehouseStock: (stock) =>
    set((state) => {
      const available = Math.max(0, stock.stockLevel - stock.reserved);
      const computedStatus: WarehouseStockRecord["status"] =
        available <= stock.reorder * 0.5
          ? "Critical"
          : available <= stock.reorder
          ? "Low Stock"
          : "In Stock";

      const cur: "USD" | "UZS" = stock.currency || (stock.unitPriceUzs && !stock.unitPriceUsd ? "UZS" : "USD");
      const rate = 12850;
      let pUsd = Number(stock.unitPriceUsd) || 0;
      let pUzs = Number(stock.unitPriceUzs) || 0;
      let pBase = Number(stock.unitPrice);

      if (cur === "UZS") {
        if (!pBase && pUzs) pBase = pUzs;
        if (!pBase && !pUzs && pUsd) {
          pBase = Math.round(pUsd * rate);
          pUzs = pBase;
        }
        pUzs = pBase || pUzs;
        pUsd = pUsd || (pUzs ? Number((pUzs / rate).toFixed(4)) : 0);
      } else {
        if (!pBase && pUsd) pBase = pUsd;
        if (!pBase && !pUsd && pUzs) {
          pBase = Number((pUzs / rate).toFixed(4));
          pUsd = pBase;
        }
        pUsd = pBase || pUsd;
        pUzs = pUzs || Math.round(pUsd * rate);
      }

      const normalized: WarehouseStockRecord = {
        ...stock,
        currency: cur,
        unitPrice: pBase || (cur === "UZS" ? pUzs : pUsd),
        unitPriceUsd: pUsd,
        unitPriceUzs: pUzs,
        imageUrl: stock.imageUrl || undefined,
        available,
        status: computedStatus,
      };
      const exists = state.warehouseStock.some((s) => s.sku === normalized.sku);
      return {
        warehouseStock: exists
          ? state.warehouseStock.map((s) => (s.sku === normalized.sku ? normalized : s))
          : [normalized, ...state.warehouseStock],
      };
    }),

  reserveStockForOrder: (materialQuery, qty, orderDocNo) =>
    set((state) => {
      if (!materialQuery || qty <= 0) return state;
      const q = materialQuery.toLowerCase();
      let matchedName = "";
      const updatedStock = state.warehouseStock.map((item) => {
        const isMatch =
          item.name.toLowerCase().includes(q) ||
          q.includes(item.name.toLowerCase()) ||
          (item.grammage && q.includes(String(item.grammage)));
        if (!isMatch || matchedName) return item;
        matchedName = item.name;
        const newReserved = item.reserved + qty;
        const newAvailable = Math.max(0, item.stockLevel - newReserved);
        const newStatus: WarehouseStockRecord["status"] =
          newAvailable <= item.reorder * 0.5
            ? "Critical"
            : newAvailable <= item.reorder
            ? "Low Stock"
            : "In Stock";
        return {
          ...item,
          reserved: newReserved,
          available: newAvailable,
          status: newStatus,
        };
      });

      if (!matchedName) return state;

      return {
        warehouseStock: updatedStock,
        notifications: [
          {
            id: `notif-${Date.now()}`,
            title: `Omborda xomashyo band qilindi (${orderDocNo})`,
            description: `${matchedName}: ${qty.toLocaleString()} varaq/birlik ishlab chiqarish uchun zahiraga olindi.`,
            severity: "info",
            timestamp: Date.now(),
            read: false,
            link: { module: "warehouse", subModule: "stock-balance" },
          },
          ...state.notifications,
        ],
      };
    }),

  upsertDeliveryAct: (act) =>
    set((state) => {
      const exists = state.deliveryActs.some((a) => a.id === act.id);
      const updatedActs = exists
        ? state.deliveryActs.map((a) => (a.id === act.id ? act : a))
        : [act, ...state.deliveryActs];
      const updatedTabs = state.tabs.map((t) =>
        t.id === act.id ? { ...t, documentData: act, isUnsaved: false } : t
      );
      return { deliveryActs: updatedActs, tabs: updatedTabs };
    }),

  createDeliveryActFromOrder: (payload) => {
    const state = get();
    const newId = payload.id || `draft-sf-${Date.now()}`;
    const today = new Date().toISOString().split("T")[0];
    // Nothing is made up here: what the order and CRM do not say stays empty for the user to fill in.
    const orderId = payload.orderId || "";
    const workOrderId = payload.workOrderId || "";
    const customer = (payload.customer || "").trim();
    const product = (payload.product || "").trim();
    const unit = payload.unit || "pcs";
    const qty = Number(payload.quantity) || 0;
    const totalWithVat = Number(payload.priceTotal) > 0 ? Number(payload.priceTotal) : 0;

    // Exact name only: a partial match could put another client's contract and TIN on the invoice.
    const key = customer.toLowerCase();
    const isSameClient = (name?: string) => Boolean(key) && (name || "").toLowerCase().trim() === key;
    const settlement = state.clientSettlements.find((c) => isSameClient(c.customer));
    const crmClient = state.crmCustomers.find((c) => isSameClient(c.name) || isSameClient(c.company));

    const vatRate = crmClient?.vatPayer ? 12 : 0;
    const subtotal = Number((totalWithVat / (1 + vatRate / 100)).toFixed(2));
    const vatAmount = Number((totalWithVat - subtotal).toFixed(2));
    const unitPrice = qty > 0 ? Number((subtotal / qty).toFixed(6)) : 0;
    const sourceRefs = [...new Set([orderId, workOrderId].filter(Boolean))].join(" / ");

    const newAct: DeliveryActRecord = {
      id: newId,
      date: today,
      orderId,
      workOrderId,
      contractNo: crmClient?.contractNo || settlement?.contractNo || "",
      customer,
      customerTin: crmClient?.tin || settlement?.customerTin || "",
      product,
      quantity: qty,
      unit,
      subtotal,
      vatRate,
      vatAmount,
      totalAmount: Number(totalWithVat.toFixed(2)),
      currency: payload.currency || crmClient?.currency || settlement?.currency || "UZS",
      warehouse: "",
      carrier: "",
      driverName: "",
      recipientName: "",
      status: "Draft",
      notes: sourceRefs ? `${sourceRefs} asosida shakllantirildi.` : "",
      items: [
        {
          id: `item-${Date.now()}`,
          sku: "",
          name: product,
          unit,
          quantity: qty,
          unitPrice,
          vatRate,
        },
      ],
    };

    set((s) => ({
      deliveryActs: [newAct, ...s.deliveryActs],
    }));

    return newAct;
  },

  addWarehouseShipment: (shipment) =>
    set((state) => ({
      warehouseShipments: [shipment, ...state.warehouseShipments],
    })),

  upsertWarehouseShipment: (shipment) =>
    set((state) => {
      const exists = state.warehouseShipments.some((s) => s.id === shipment.id);
      const updatedShipments = exists
        ? state.warehouseShipments.map((s) => (s.id === shipment.id ? shipment : s))
        : [shipment, ...state.warehouseShipments];
      const updatedTabs = state.tabs.map((t) =>
        t.id === shipment.id ? { ...t, documentData: shipment, isUnsaved: false } : t
      );
      return { warehouseShipments: updatedShipments, tabs: updatedTabs };
    }),

  updateWarehouseShipmentStatus: (shipmentId, status) =>
    set((state) => ({
      warehouseShipments: state.warehouseShipments.map((s) =>
        s.id === shipmentId ? { ...s, status } : s
      ),
    })),

  addWarehouseMovement: (movement) =>
    set((state) => ({
      warehouseMovements: [movement, ...state.warehouseMovements],
    })),

  reserveMaterialsForWorkOrder: (orderDocNo, materials) =>
    set((state) => {
      if (!orderDocNo || !materials || materials.length === 0) return state;
      const validItems = materials.filter(
        (m) =>
          m.acquisitionSource !== "client" &&
          !(m.name || "").toLowerCase().includes("mijoz") &&
          Number(m.quantity) > 0
      );
      if (validItems.length === 0) return state;

      let matchCount = 0;
      const updatedStock = state.warehouseStock.map((stock) => {
        const item = validItems.find((m) => {
          const skuMatch =
            (m.sku && m.sku.toLowerCase() === stock.sku.toLowerCase()) ||
            (m.id && m.id.toLowerCase() === stock.sku.toLowerCase()) ||
            (m.code && m.code.toLowerCase() === stock.sku.toLowerCase());
          if (skuMatch) return true;
          const nameMatch =
            m.name &&
            stock.name &&
            (m.name.toLowerCase().includes(stock.name.toLowerCase()) ||
              stock.name.toLowerCase().includes(m.name.toLowerCase()));
          return nameMatch;
        });

        if (!item) return stock;
        matchCount++;
        const reserveQty = Number(item.quantity) || 0;
        const newReserved = stock.reserved + reserveQty;
        const newAvailable = Math.max(0, stock.stockLevel - newReserved);
        const newStatus: WarehouseStockRecord["status"] =
          newAvailable <= stock.reorder * 0.5
            ? "Critical"
            : newAvailable <= stock.reorder
            ? "Low Stock"
            : "In Stock";
        return {
          ...stock,
          reserved: newReserved,
          available: newAvailable,
          status: newStatus,
        };
      });

      const notif = {
        id: `notif-${Date.now()}`,
        title: `Xomashyo band qilindi (${orderDocNo})`,
        description: `${validItems.length} ta xomashyo ishlab chiqarish uchun zaxiraga olindi (${matchCount} ta ombor pozitsiyasi).`,
        severity: "info" as const,
        timestamp: Date.now(),
        read: false,
        link: { module: "warehouse", subModule: "stock-balance" },
      };

      return {
        warehouseStock: updatedStock,
        notifications: [notif, ...state.notifications],
      };
    }),

  releaseMaterialsReservation: (orderDocNo, materials) =>
    set((state) => {
      if (!orderDocNo || !materials || materials.length === 0) return state;
      const validItems = materials.filter(
        (m) =>
          m.acquisitionSource !== "client" &&
          !(m.name || "").toLowerCase().includes("mijoz") &&
          Number(m.quantity) > 0
      );
      if (validItems.length === 0) return state;

      const updatedStock = state.warehouseStock.map((stock) => {
        const item = validItems.find((m) => {
          const skuMatch =
            (m.sku && m.sku.toLowerCase() === stock.sku.toLowerCase()) ||
            (m.id && m.id.toLowerCase() === stock.sku.toLowerCase()) ||
            (m.code && m.code.toLowerCase() === stock.sku.toLowerCase());
          if (skuMatch) return true;
          const nameMatch =
            m.name &&
            stock.name &&
            (m.name.toLowerCase().includes(stock.name.toLowerCase()) ||
              stock.name.toLowerCase().includes(m.name.toLowerCase()));
          return nameMatch;
        });

        if (!item) return stock;
        const releaseQty = Number(item.quantity) || 0;
        const newReserved = Math.max(0, stock.reserved - releaseQty);
        const newAvailable = Math.max(0, stock.stockLevel - newReserved);
        const newStatus: WarehouseStockRecord["status"] =
          newAvailable <= stock.reorder * 0.5
            ? "Critical"
            : newAvailable <= stock.reorder
            ? "Low Stock"
            : "In Stock";
        return {
          ...stock,
          reserved: newReserved,
          available: newAvailable,
          status: newStatus,
        };
      });

      const notif = {
        id: `notif-${Date.now()}`,
        title: `Xomashyo bandi bekor qilindi (${orderDocNo})`,
        description: `Buyurtma bekor qilinganligi sababli xomashyo zaxiradan chiqarildi.`,
        severity: "info" as const,
        timestamp: Date.now(),
        read: false,
        link: { module: "warehouse", subModule: "stock-balance" },
      };

      return {
        warehouseStock: updatedStock,
        notifications: [notif, ...state.notifications],
      };
    }),

  consumeMaterialsForWorkOrder: async (payload) => {
    const state = get();
    const today = new Date().toISOString().split("T")[0];
    const validItems = (payload.items || []).filter(
      (m) =>
        m.acquisitionSource !== "client" &&
        !(m.name || "").toLowerCase().includes("mijoz")
    );

    // Har bir qator katalogdagi aniq SKU ga bog'lanishi shart (nomi bo'yicha faqat to'liq moslik)
    const resolved = validItems.map((item) => {
      const name = (item.name || "").trim().toLowerCase();
      const stock =
        state.warehouseStock.find((st) => item.sku && st.sku.toLowerCase() === item.sku.toLowerCase()) ||
        state.warehouseStock.find((st) => name && st.name.trim().toLowerCase() === name);
      return { item, stock };
    });
    const unmatched = resolved.filter((r) => !r.stock);
    if (unmatched.length > 0) {
      toast.add({
        title: "Xomashyo katalogda topilmadi",
        description: unmatched.map((r) => r.item.name || r.item.sku || "?").join(", "),
        type: "error",
      });
      return null;
    }

    const locations = Array.from(
      new Set(resolved.map((r) => String((r.stock as any)?.locationName || r.stock?.location || "").trim()))
    );
    if (locations.length !== 1 || !locations[0]) {
      toast.add({
        title: "Xomashyo sarfini o'tkazib bo'lmadi",
        description: "Materiallar bitta omborda bo'lishi kerak. Ombor bo'yicha alohida sexga berish hujjatini rasmiylashtiring.",
        type: "error",
      });
      return null;
    }

    const lineItems: MovementLineItem[] = resolved.map(({ item, stock }, idx) => ({
      id: `line-${Date.now()}-${idx}`,
      sku: stock!.sku,
      name: stock!.name,
      category: item.category || stock!.category,
      grammage: item.grammage,
      sheetFormat: item.sheetFormat || stock!.sheetFormat,
      quantity: Number(item.actualQty) || Number(item.planQty) || 0,
      receivedQty: Number(item.actualQty) || Number(item.planQty) || 0,
      unit: item.unit || stock!.unit || "sheets",
      notes: item.wasteQty ? `Texnologik chiqindi: +${item.wasteQty} ${item.unit}` : undefined,
    }));
    const totalQty = lineItems.reduce((sum, l) => sum + l.quantity, 0);

    const draft: WarehouseMovementRecord = {
      id: "",
      date: today,
      material: lineItems.map((l) => l.name).join(", "),
      materialSku: lineItems[0]?.sku,
      sheetFormat: lineItems[0]?.sheetFormat,
      quantity: totalQty,
      receivedQty: totalQty,
      unit: lineItems[0]?.unit || "sheets",
      from: locations[0],
      to: payload.pressMachine || "Sex",
      reason:
        payload.reason ||
        `Ishlab chiqarishga sarf (Spisanie) — ${payload.orderNumber || payload.workOrderId}`,
      status: "Completed",
      operator: payload.operator || "",
      movementType: "ProductionIssue",
      pressMachine: payload.pressMachine,
      items: lineItems,
      workOrderId: payload.workOrderId,
    };

    // Raqamni va qoldiq yechilishini faqat server beradi; xato bo'lsa hech narsa o'zgarmaydi
    const res = await get().upsertWarehouseMovementAsync({ ...draft, movementNumber: "" });
    if (!res || !res.movementNumber) return null;

    const issueNumber: string = res.movementNumber;
    get().addNotification({
      title: `Xomashyo hisobdan chiqarildi (${issueNumber})`,
      description: `${payload.workOrderId} buyurtmasi bo'yicha ${lineItems.length} ta xomashyo ombordan sarflandi.`,
      severity: "info",
      link: { module: "warehouse", subModule: "stock-balance" },
    } as any);
    return { ...draft, id: issueNumber };
  },

  recordClientPayment: (customer, amount, docNo, note) =>
    set((state) => {
      const today = new Date().toISOString().split("T")[0];
      const payDocNo = docNo || `PAY-${Math.floor(4110 + Math.random() * 890)}`;
      const cleanCustomer = customer.trim().toLowerCase();
      const inSettlements = state.clientSettlements.some(
        (c) =>
          c.customer.trim().toLowerCase() === cleanCustomer ||
          c.customer.toLowerCase().includes(cleanCustomer) ||
          cleanCustomer.includes(c.customer.toLowerCase())
      );

      if (inSettlements) {
        const updated = state.clientSettlements.map((c) => {
          const match =
            c.customer.trim().toLowerCase() === cleanCustomer ||
            c.customer.toLowerCase().includes(cleanCustomer) ||
            cleanCustomer.includes(c.customer.toLowerCase());
          if (!match) return c;
          const newCredit = Number((c.totalCredit + amount).toFixed(2));
          const newClosing = Number((c.openingBalance + c.totalDebit - newCredit).toFixed(2));
          return {
            ...c,
            totalCredit: newCredit,
            closingBalance: newClosing,
            lastActivityDate: today,
            status: (newClosing > 0 ? "Debt" : newClosing < 0 ? "Advance" : "Settled") as ClientSettlementRecord["status"],
            ledger: [
              ...c.ledger,
              {
                id: `led-${Date.now()}`,
                date: today,
                docNo: payDocNo,
                docType: "Payment" as const,
                description: note || `Mijozdan to'lov qabul qilindi (${c.contractNo})`,
                debit: 0,
                credit: amount,
              },
            ],
          };
        });
        return { clientSettlements: updated };
      } else {
        const matchedCust = state.crmCustomers.find(
          (cust) =>
            cust.name.trim().toLowerCase() === cleanCustomer ||
            cust.name.toLowerCase().includes(cleanCustomer)
        );
        const newRecord: ClientSettlementRecord = {
          id: `STL-00${state.clientSettlements.length + 1}`,
          customer: matchedCust?.name || customer,
          customerTin: matchedCust?.tin || "300000000",
          contractNo: matchedCust?.contractNo || "CON-2026-NEW",
          openingBalance: 0,
          totalDebit: 0,
          totalCredit: amount,
          closingBalance: -amount,
          currency: "USD",
          lastActivityDate: today,
          status: "Advance",
          ledger: [
            {
              id: `led-${Date.now()}`,
              date: today,
              docNo: payDocNo,
              docType: "Payment" as const,
              description: note || `Mijozdan to'lov qabul qilindi`,
              debit: 0,
              credit: amount,
            },
          ],
        };
        return { clientSettlements: [newRecord, ...state.clientSettlements] };
      }
    }),

  toggleReadinessCheck: (idOrWoOrCo, checkKey, auditMeta) => {
    let targetDocNo = "";
    let nextChecksToPersist: ProductionReadinessChecks | undefined;
    let nextStageToPersist: ProductionQueueStage | undefined;

    set((state) => {
      const matchKey = idOrWoOrCo.trim().toLowerCase();
      let changedItemTitle = "";
      let newCheckVal = false;
      let newStageAutoPromoted = false;
      let isBlocked = false;

      const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      const updated = state.productionQueue.map((item) => {
        const isMatch =
          item.id.toLowerCase() === matchKey ||
          (item.docNo && item.docNo.toLowerCase() === matchKey) ||
          (item.clientOrderId && item.clientOrderId.toLowerCase() === matchKey);
        if (!isMatch) return item;

        const currentVal = !!item.checks[checkKey];
        const existingAudit = item.checks.audit || {};
        const currentAudit = existingAudit[checkKey];

        let nextVal: boolean;
        let nextAuditRecord: GateAuditRecord;

        if (auditMeta?.forceStatus === "blocked") {
          nextVal = false;
          isBlocked = true;
          nextAuditRecord = {
            status: "blocked",
            verifiedBy: auditMeta.verifiedBy || "QC / Floor Lead",
            verifiedAt: nowTime,
            note: auditMeta.note || "Issue reported",
          };
        } else if (auditMeta?.forceStatus === "ready") {
          nextVal = true;
          nextAuditRecord = {
            status: "ready",
            verifiedBy: auditMeta.verifiedBy || "Operator",
            verifiedAt: nowTime,
            note: auditMeta.note,
          };
        } else if (auditMeta?.forceStatus === "pending") {
          nextVal = false;
          nextAuditRecord = {
            status: "pending",
            verifiedBy: auditMeta.verifiedBy || "Operator",
            verifiedAt: nowTime,
          };
        } else {
          // Standard toggle
          if (currentAudit?.status === "blocked") {
            nextVal = true;
            nextAuditRecord = {
              status: "ready",
              verifiedBy: auditMeta?.verifiedBy || "Operator",
              verifiedAt: nowTime,
            };
          } else {
            nextVal = !currentVal;
            nextAuditRecord = nextVal
              ? {
                  status: "ready",
                  verifiedBy: auditMeta?.verifiedBy || "Operator",
                  verifiedAt: nowTime,
                  note: auditMeta?.note,
                }
              : {
                  status: "pending",
                  verifiedBy: auditMeta?.verifiedBy || "Operator",
                  verifiedAt: nowTime,
                };
          }
        }

        newCheckVal = nextVal;
        changedItemTitle = item.id;
        targetDocNo = item.docNo || item.id;

        const nextChecks: ProductionReadinessChecks = {
          ...item.checks,
          [checkKey]: nextVal,
          audit: {
            ...existingAudit,
            [checkKey]: nextAuditRecord,
          },
        };

        const allReady =
          nextChecks.designReady &&
          nextChecks.paperReady &&
          nextChecks.platesReady &&
          nextChecks.toolingReady;

        let nextStage = item.stage;
        if (allReady && item.stage === "Queue") {
          nextStage = "Ready to Print";
          newStageAutoPromoted = true;
        } else if (!allReady && item.stage === "Ready to Print") {
          nextStage = "Queue";
        }

        nextChecksToPersist = nextChecks;
        nextStageToPersist = nextStage;

        return {
          ...item,
          checks: nextChecks,
          stage: nextStage,
        };
      });

      // Synchronize open tabs documentData for seamless consistency
      const updatedTabs = state.tabs.map((tab) => {
        const isTabMatch =
          tab.id.toLowerCase() === matchKey ||
          (tab.documentData?.docNo && tab.documentData.docNo.toLowerCase() === matchKey) ||
          (tab.documentData?.id && tab.documentData.id.toLowerCase() === matchKey);
        if (!isTabMatch || !nextChecksToPersist) return tab;
        return {
          ...tab,
          documentData: {
            ...(tab.documentData || {}),
            checks: nextChecksToPersist,
            stage: nextStageToPersist,
          },
        };
      });

      const notifs = changedItemTitle
        ? [
            {
              id: `notif-${Date.now()}`,
              title: `${changedItemTitle}: ${checkKey} ${isBlocked ? "BLOCKED" : "updated"}`,
              description: isBlocked
                ? `Gate ${checkKey} flagged as BLOCKED: ${auditMeta?.note || "Issue reported"}`
                : newStageAutoPromoted
                ? `All 4 checks are ready! Automatically moved to "Ready to Print".`
                : `${checkKey} is now ${newCheckVal ? "Ready (Green)" : "Waiting (Muted)"}.`,
              severity: (isBlocked ? "error" : newStageAutoPromoted ? "success" : "info") as NotifSeverity,
              timestamp: Date.now(),
              read: false,
              link: { module: "production", subModule: "planning" },
            },
            ...state.notifications,
          ]
        : state.notifications;

      return {
        productionQueue: updated,
        tabs: updatedTabs,
        notifications: notifs,
      };
    });

    if (targetDocNo && !targetDocNo.startsWith("draft-") && !targetDocNo.startsWith("temp-")) {
      fetch(`/api/v1/production/work-orders/${encodeURIComponent(targetDocNo)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checks: nextChecksToPersist,
          stage: nextStageToPersist,
        }),
      })
        .then((res) => res.json().catch(() => null))
        .then((body) => get().handleStageRefusal(body))
        .catch((err) => {
          console.error("Failed to persist readiness checks:", err);
        });
    }
  },

  setProductionStage: (idOrWoOrCo, stage) => {
    // "In Production" and "Completed" follow the route steps (the server derives them from the shift journal).
    if (stage === "In Production" || stage === "Completed") return;
    let targetDocNo = "";

    set((state) => {
      const matchKey = idOrWoOrCo.trim().toLowerCase();
      let changedItem: ProductionQueueItem | undefined;

      const updated = state.productionQueue.map((item) => {
        const isMatch =
          item.id.toLowerCase() === matchKey ||
          (item.docNo && item.docNo.toLowerCase() === matchKey) ||
          (item.clientOrderId && item.clientOrderId.toLowerCase() === matchKey);
        if (!isMatch) return item;
        // Running and finished orders are moved by their steps, not from here.
        if (item.stage === "In Production" || item.stage === "Completed") return item;
        changedItem = item;
        targetDocNo = item.docNo || item.id;
        return { ...item, stage };
      });

      // Synchronize open tabs documentData for seamless consistency
      const updatedTabs = state.tabs.map((tab) => {
        const isTabMatch =
          tab.id.toLowerCase() === matchKey ||
          (tab.documentData?.docNo && tab.documentData.docNo.toLowerCase() === matchKey) ||
          (tab.documentData?.id && tab.documentData.id.toLowerCase() === matchKey);
        if (!isTabMatch) return tab;
        return {
          ...tab,
          documentData: {
            ...(tab.documentData || {}),
            stage,
          },
        };
      });

      const notifs = changedItem
        ? [
            {
              id: `notif-${Date.now()}`,
              title: `${changedItem.id} stage updated`,
              description: `Moved to "${stage}" on ${changedItem.pressMachine}`,
              severity: "info" as NotifSeverity,
              timestamp: Date.now(),
              read: false,
              link: { module: "production", subModule: "planning" },
            },
            ...state.notifications,
          ]
        : state.notifications;

      return {
        productionQueue: updated,
        tabs: updatedTabs,
        notifications: notifs,
      };
    });

    if (targetDocNo && !targetDocNo.startsWith("draft-") && !targetDocNo.startsWith("temp-")) {
      fetch(`/api/v1/production/work-orders/${encodeURIComponent(targetDocNo)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage }),
      })
        .then((res) => res.json().catch(() => null))
        .then((body) => get().handleStageRefusal(body))
        .catch((err) => {
          console.error("Failed to persist production stage:", err);
        });
    }
  },

  // The server may refuse to release an order to the floor (credit control): the screen has
  // already moved it, so the queue is reloaded and the reason shown.
  handleStageRefusal: (body) => {
    const reason = body?.success === false ? body.error : body?.data?.creditHold;
    if (!reason) return;
    get().addNotification({ title: "Buyurtma ishlab chiqarishga chiqarilmadi", description: reason, severity: "error" });
    void get().loadProductionQueue();
  },

  updateQueueMachine: (idOrWoOrCo, machine) => {
    let targetDocNo = "";
    set((state) => {
      const matchKey = idOrWoOrCo.trim().toLowerCase();
      const updatedQueue = state.productionQueue.map((item) => {
        const isMatch =
          item.id.toLowerCase() === matchKey ||
          (item.docNo && item.docNo.toLowerCase() === matchKey) ||
          (item.clientOrderId && item.clientOrderId.toLowerCase() === matchKey);
        if (isMatch) {
          targetDocNo = item.docNo || item.id;
          return { ...item, pressMachine: machine };
        }
        return item;
      });

      const updatedTabs = state.tabs.map((tab) => {
        const isTabMatch =
          tab.id.toLowerCase() === matchKey ||
          (tab.documentData?.docNo && tab.documentData.docNo.toLowerCase() === matchKey) ||
          (tab.documentData?.id && tab.documentData.id.toLowerCase() === matchKey);
        if (!isTabMatch) return tab;
        return {
          ...tab,
          documentData: {
            ...(tab.documentData || {}),
            pressMachine: machine,
          },
        };
      });

      return {
        productionQueue: updatedQueue,
        tabs: updatedTabs,
      };
    });

    if (targetDocNo && !targetDocNo.startsWith("draft-") && !targetDocNo.startsWith("temp-")) {
      fetch(`/api/v1/production/work-orders/${encodeURIComponent(targetDocNo)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pressMachine: machine,
        }),
      }).catch((err) => {
        console.error("Failed to persist queue machine:", err);
      });
    }
  },

  reorderQueueOrder: (idOrWoOrCo, direction, siblingIds) => {
    const state = get();
    const matchKey = idOrWoOrCo.trim().toLowerCase();
    const targetItem = state.productionQueue.find(
      (i) =>
        i.id.toLowerCase() === matchKey ||
        (i.clientOrderId && i.clientOrderId.toLowerCase() === matchKey)
    );
    if (!targetItem) return;

    // The column the planner is looking at (a machine's work), else the order's press machine.
    const column = siblingIds
      ? siblingIds
          .map((id) => state.productionQueue.find((i) => i.id === id))
          .filter((i): i is ProductionQueueItem => Boolean(i))
      : state.productionQueue
          .filter((i) => i.pressMachine === targetItem.pressMachine)
          .sort((a, b) => a.queueOrder - b.queueOrder);

    const currentIndex = column.findIndex((i) => i.id === targetItem.id);
    const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
    if (currentIndex === -1 || targetIndex < 0 || targetIndex >= column.length) return;

    const a = column[currentIndex];
    const b = column[targetIndex];
    // Equal numbers cannot be swapped into an order: nudge the moved one past its neighbour.
    let aOrder = b.queueOrder;
    let bOrder = a.queueOrder;
    if (aOrder === bOrder) aOrder = direction === "up" ? bOrder - 1 : bOrder + 1;
    const next = new Map<string, number>([
      [a.id, aOrder],
      [b.id, bOrder],
    ]);
    set({
      productionQueue: state.productionQueue.map((i) => (next.has(i.id) ? { ...i, queueOrder: next.get(i.id)! } : i)),
    });

    // The run order is shared with the operator terminal: keep it on the server.
    for (const [id, order] of next) {
      const item = state.productionQueue.find((i) => i.id === id);
      const docNo = item?.docNo || id;
      fetch(`/api/v1/production/work-orders/${encodeURIComponent(docNo)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queueOrder: order }),
      }).catch((err) => console.error("Failed to persist queue order:", err));
    }
  },

  upsertProductionQueueItem: (item) =>
    set((state) => {
      // Disallow draft- or temp- placeholder IDs from entering productionQueue
      if (!item.id || item.id.startsWith("draft-") || item.id.startsWith("temp-")) {
        return state;
      }
      const matchKey = (item.docNo || item.id).trim().toLowerCase();
      const existsIndex = state.productionQueue.findIndex(
        (i) =>
          i.id.toLowerCase() === matchKey ||
          (i.docNo && i.docNo.toLowerCase() === matchKey) ||
          (item.id && i.id.toLowerCase() === item.id.toLowerCase()) ||
          (item.docNo && i.id.toLowerCase() === item.docNo.toLowerCase()) ||
          (item.clientOrderId && i.clientOrderId && i.clientOrderId.toLowerCase() === item.clientOrderId.toLowerCase())
      );

      if (existsIndex !== -1) {
        const existing = state.productionQueue[existsIndex];
        const mergedChecks: ProductionReadinessChecks = item.checks
          ? {
              designReady: item.checks.designReady !== undefined ? !!item.checks.designReady : !!existing.checks?.designReady,
              paperReady: item.checks.paperReady !== undefined ? !!item.checks.paperReady : !!existing.checks?.paperReady,
              platesReady: item.checks.platesReady !== undefined ? !!item.checks.platesReady : !!existing.checks?.platesReady,
              toolingReady: item.checks.toolingReady !== undefined ? !!item.checks.toolingReady : !!existing.checks?.toolingReady,
              audit: {
                ...(existing.checks?.audit || {}),
                ...(item.checks.audit || {}),
              },
            }
          : existing.checks;

        const updatedQueue = [...state.productionQueue];
        const mergedStage = item.stage || existing.stage;
        updatedQueue[existsIndex] = {
          ...existing,
          ...item,
          stage: mergedStage,
          status: deriveWorkOrderStatus(item.status ?? existing.status, mergedStage),
          checks: mergedChecks,
        } as ProductionQueueItem;

        return {
          productionQueue: updatedQueue,
        };
      }
      const newItem: ProductionQueueItem = {
        ...item,
        id: item.docNo || item.id,
        docNo: item.docNo || item.id,
        customer: item.customer || "New Customer",
        product: item.product || "Print Job",
        quantity: item.quantity || 1000,
        unit: item.unit || "pcs",
        pressMachine: item.pressMachine || "Heidelberg Speedmaster XL 106-8P",
        department: item.department || "Offset",
        priority: item.priority || "Normal",
        stage: item.stage || "Queue",
        status: deriveWorkOrderStatus(item.status, item.stage || "Queue"),
        queueOrder: state.productionQueue.filter((i) => i.pressMachine === item.pressMachine).length + 1,
        checks: item.checks || { designReady: false, paperReady: false, platesReady: false, toolingReady: false },
        orderDate: item.orderDate || new Date().toISOString().split("T")[0],
        startDate: item.startDate || "",
        deadline: item.deadline || new Date().toISOString().split("T")[0],
        actualEndDate: item.actualEndDate || "",
        plannedSheets: item.plannedSheets || item.quantity || 1000,
        completedSheets: item.completedSheets || 0,
        operator: item.operator,
        shift: item.shift,
      };
      return {
        productionQueue: [newItem, ...state.productionQueue],
      };
    }),

  // ── Notifications seed data ─────────────────────────────────────────────────
  isNotifPanelOpen: false,
  isNotifLoading: false,
  notificationRules: {
    woDeadlineEnabled: true,
    woDeadlineDays: 7,
    woStatusEnabled: true,
    stockLowEnabled: true,
    financeDocsEnabled: true,
    telegramMessagesEnabled: true,
  },
  notifications: [
    {
      id: "notif-1",
      entityCode: "WOOF-26-0351",
      category: "production",
      eventType: "wo_deadline",
      title: "WOOF-26-0351 dedlayn yaqinlashmoqda",
      description: "Hardcover Catalog buyurtmasi uchun 6 kun qoldi. Prepress: Tasdiqlangan.",
      severity: "warning",
      timestamp: Date.now() - 1000 * 60 * 8,
      read: false,
      link: { module: "production", subModule: "work-orders" },
      targetTab: {
        id: "wo-WOOF-26-0351",
        title: "WOOF-26-0351 (Buyurtma)",
        type: "work-order",
        module: "production",
      },
    },
    {
      id: "notif-2",
      entityCode: "PAP-GAS-150",
      category: "warehouse",
      eventType: "stock_low",
      title: "Ombor ogohlantirishi: Galerie Art Silk 150g",
      description: "Ombor qoldig'i reorder darajasidan past (42 varaq qoldi).",
      severity: "error",
      timestamp: Date.now() - 1000 * 60 * 35,
      read: false,
      link: { module: "warehouse", subModule: "stock-balance" },
      targetTab: {
        id: "stock-PAP-GAS-150",
        title: "PAP-GAS-150 (Qoldiq)",
        type: "warehouse-stock",
        module: "warehouse",
      },
    },
    {
      id: "notif-3",
      entityCode: "SF-8001",
      category: "finance",
      eventType: "invoice_posted",
      title: "Schet-faktura SF-8001 rasmiylashtirildi",
      description: "Alpha Media Group LLC — $14,850.00 (Ombor yuk xati: SHP-6000).",
      severity: "success",
      timestamp: Date.now() - 1000 * 60 * 60 * 2,
      read: false,
      link: { module: "finance", subModule: "delivery-acts" },
      targetTab: {
        id: "doc-delivery-act-SF-8001",
        title: "SF-8001 (Schet-faktura)",
        type: "delivery-act",
        module: "finance",
      },
    },
  ],

  setNotifPanelOpen: (open) => set({ isNotifPanelOpen: open }),

  loadNotifications: async (companyCode = "PRINTGOO") => {
    try {
      set({ isNotifLoading: true });
      const res = await fetch(`/api/v1/notifications?companyCode=${companyCode}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.success && Array.isArray(data.notifications)) {
        const mapped: AppNotification[] = data.notifications.map((n: any) => ({
          id: n.id,
          title: n.title,
          description: n.description || undefined,
          severity: n.severity || "info",
          category: n.category || "system",
          eventType: n.eventType,
          entityCode: n.entityCode || undefined,
          timestamp: new Date(n.createdAt).getTime(),
          read: Boolean(n.isRead),
          link: n.link || undefined,
          targetTab: n.targetTab || undefined,
          i18nKey: n.i18nKey || undefined,
          i18nParams: n.i18nParams || undefined,
        }));
        set({
          notifications: mapped,
          notificationRules: data.rules || get().notificationRules,
        });
      }
    } catch (e) {
      console.error("[loadNotifications] Failed:", e);
    } finally {
      set({ isNotifLoading: false });
    }
  },

  addNotification: (notif) => {
    // 1. Toast ko'rsatish sharti:
    // Xatolik va ogohlantirishlar (error/warning) doim ekranda toast bo'lib ko'rinsin.
    // Shuningdek, channel "toast" yoki "both" bo'lganda, yoki oddiy info/success bildirishnomalarida.
    const shouldShowToast =
      notif.channel === "toast" ||
      notif.channel === "both" ||
      notif.severity === "error" ||
      notif.severity === "warning" ||
      (!notif.targetTab && !notif.entityCode && !notif.link);

    if (shouldShowToast && notif.channel !== "inbox") {
      try {
        const hasAction = Boolean(notif.targetTab || notif.link);
        toast.add({
          title: notif.title,
          description: notif.description,
          type:
            notif.severity === "error"
              ? "error"
              : notif.severity === "warning"
              ? "warning"
              : notif.severity === "success"
              ? "success"
              : "info",
          actionProps: hasAction
            ? {
                children: "Ochish",
                onClick: () => {
                  const targetTab = notif.targetTab;
                  const link = notif.link;
                  const targetModule = targetTab?.module || link?.module;
                  const targetSubMod =
                    link?.subModule ||
                    (targetTab?.id?.includes("telegram-inbox")
                      ? "telegram-inbox"
                      : undefined);
                  const chatId =
                    (targetTab as any)?.documentData?.chatId ||
                    (targetTab as any)?.chatId ||
                    notif.entityCode;

                  if (targetModule) {
                    get().setActiveModule(targetModule);
                    if (targetSubMod) {
                      get().setModule(targetModule, targetSubMod);
                    }
                  }

                  if (chatId && (notif.category === "crm" || notif.eventType === "telegram_message")) {
                    get().setActiveTelegramChatId(chatId);
                  }

                  if (targetTab) {
                    get().openTab(targetTab);
                  }
                },
              }
            : undefined,
        });
      } catch (e) {}
    }

    if (notif.channel === "toast") {
      return;
    }

    const newId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const fullItem: AppNotification = {
      ...notif,
      id: newId,
      timestamp: Date.now(),
      read: false,
    };

    set((state) => ({
      notifications: [fullItem, ...state.notifications],
    }));

    try {
      fetch("/api/v1/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: notif.title,
          description: notif.description,
          severity: notif.severity,
          category: notif.category || "system",
          eventType: notif.eventType || "user_action",
          entityCode: notif.entityCode,
          link: notif.link,
          targetTab: notif.targetTab,
          i18nKey: notif.i18nKey,
          i18nParams: notif.i18nParams,
        }),
      }).catch(() => {});
    } catch (_) {}
  },

  markNotificationRead: async (id, read = true, companyCode = "PRINTGOO") => {
    set((state) => ({
      notifications: state.notifications.map((n) => (n.id === id ? { ...n, read } : n)),
    }));
    try {
      await fetch(`/api/v1/notifications?companyCode=${companyCode}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, read }),
      });
    } catch (_) {}
  },

  toggleNotificationRead: async (id, companyCode = "PRINTGOO") => {
    const target = get().notifications.find((n) => n.id === id);
    if (!target) return;
    const nextRead = !target.read;
    await get().markNotificationRead(id, nextRead, companyCode);
  },

  markAllRead: async (companyCode = "PRINTGOO") => {
    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, read: true })),
    }));
    try {
      await fetch(`/api/v1/notifications?companyCode=${companyCode}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
    } catch (_) {}
  },

  dismissNotification: async (id, companyCode = "PRINTGOO") => {
    set((state) => ({
      notifications: state.notifications.filter((n) => n.id !== id),
    }));
    try {
      await fetch(`/api/v1/notifications?id=${id}&companyCode=${companyCode}`, {
        method: "DELETE",
      });
    } catch (_) {}
  },

  clearAllNotifications: async (companyCode = "PRINTGOO") => {
    set({ notifications: [] });
    try {
      await fetch(`/api/v1/notifications?all=true&companyCode=${companyCode}`, {
        method: "DELETE",
      });
    } catch (_) {}
  },

  updateNotificationRules: async (rules, companyCode = "PRINTGOO") => {
    set((state) => ({
      notificationRules: { ...state.notificationRules, ...rules },
    }));
    try {
      const res = await fetch("/api/v1/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "updateRules", rules, companyCode }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.rules) {
          set({ notificationRules: data.rules });
        }
      }
    } catch (_) {}
  },

  // ── Toast Sound Configuration state & actions ─────────────────────────────
  toastSoundConfig: {
    enabled: true,
    theme: "modern",
    volume: 0.75,
    telegramToastEnabled: true,
  },
  setToastSoundConfig: (config) => {
    set((state) => {
      const next = { ...state.toastSoundConfig, ...config };
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("printgoo_toast_sound", JSON.stringify(next));
        } catch (e) {}
      }
      return { toastSoundConfig: next };
    });
  },

  // ── Telegram Active Chat State ─────────────────────────────────────────────
  activeTelegramChatId: null,
  setActiveTelegramChatId: (id) => set({ activeTelegramChatId: id }),
  isAiChatOpen: false,
  setAiChatOpen: (open) => set({ isAiChatOpen: open }),
  toggleAiChat: () => set((state) => ({ isAiChatOpen: !state.isAiChatOpen })),

  isCreateOrderOpen: false,
  setCreateOrderOpen: (open) => {
    if (open) {
      get().setCreateWorkOrderOpen(true);
    } else {
      set({ isCreateOrderOpen: false });
    }
  },
  isCreateWorkOrderOpen: false,
  setCreateWorkOrderOpen: (open) => {
    if (!open) {
      set({ isCreateWorkOrderOpen: false });
      return;
    }
    const draftId = `draft-wo-${Date.now()}`;
    const today = new Date().toISOString().split("T")[0];
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0];
    const state = get();
    if (state.masterSpecifications.length === 0 && state.loadSpecificationsAsync) {
      state.loadSpecificationsAsync();
    }
    get().openTab({
      id: draftId,
      title: "Yangi buyruq (Qoralama)",
      type: "work-order",
      module: "production",
      isUnsaved: false,
      activeLevel3Tab: "overview",
      documentData: {
        docNo: "",
        orderType: "Production",
        customer: "",
        product: "",
        department: "Offset",
        site: "Building 1",
        recipe: "",
        quantity: 0,
        unit: "pcs",
        status: "Draft",
        priority: "Normal",
        pressMachine: "",
        startDate: today,
        deadline: nextWeek,
        currency: "USD",
        priceTotal: 0,
        materials: [],
        operations: [],
      },
    });
  },

  openTab: (tab) => {
    const evicted: DocumentTab[] = [];
    let overLimit = false;
    set((state) => {
      // Normalize tab if referencing removed sales module
      const normalizedModule =
        tab.module === "sales"
          ? tab.type === "delivery-act"
            ? "finance"
            : "production"
          : tab.module;
      const normalizedTab = {
        ...tab,
        module: normalizedModule,
        isUnsaved: false,
      };

      // 1. Single Registry Tab Slot: replaces the one unpinned registry tab; pinned ones stay
      if (normalizedTab.type === "registry") {
        const pinnedTab = state.tabs.find((t) => t.id === normalizedTab.id && t.type === "registry" && t.pinned);
        if (pinnedTab) {
          return { activeTabId: pinnedTab.id, ...sidebarFor(pinnedTab) };
        }
        const kept = state.tabs.filter((t) => t.type !== "registry" || t.pinned);
        return {
          tabs: orderTabs([...kept, { ...normalizedTab, pinned: false }]),
          activeTabId: normalizedTab.id,
          ...(normalizedTab.module
            ? { activeModule: normalizedTab.module, currentModule: normalizedTab.module }
            : {}),
        };
      }

      // 2. If document tab already exists, activate it (and refresh documentData if not unsaved)
      const exists = state.tabs.find((t) => t.id === normalizedTab.id);
      if (exists) {
        const nextActiveLevel3Tab = normalizedTab.activeLevel3Tab || exists.activeLevel3Tab;
        return {
          tabs: state.tabs.map((t) =>
            t.id === normalizedTab.id
              ? {
                  ...t,
                  title: normalizedTab.title || t.title,
                  activeLevel3Tab: nextActiveLevel3Tab,
                  documentData:
                    !exists.isUnsaved && normalizedTab.documentData
                      ? { ...t.documentData, ...normalizedTab.documentData }
                      : t.documentData,
                }
              : t
          ),
          activeTabId: normalizedTab.id,
        };
      }

      // 3. Smart Tab Limit: Auto-evict the oldest saved document tab when full
      const nextTabs = [...state.tabs];
      // Pinned registries do not take document slots
      const pinnedCount = nextTabs.filter((t) => t.type === "registry" && t.pinned).length;
      while (nextTabs.length >= MAX_OPEN_TABS + pinnedCount) {
        let evictIdx = nextTabs.findIndex(
          (t) => t.type !== "registry" && !t.isUnsaved && t.id !== state.activeTabId
        );
        if (evictIdx === -1) {
          evictIdx = nextTabs.findIndex((t) => t.type !== "registry" && !t.isUnsaved);
        }
        if (evictIdx === -1) {
          // All open documents have unsaved changes; preserve them
          overLimit = true;
          break;
        }
        evicted.push(...nextTabs.splice(evictIdx, 1));
      }

      // A document opened from another tab remembers it, so closing it returns there
      const openedFrom =
        normalizedTab.openedFrom ??
        (state.tabs.some((t) => t.id === state.activeTabId) ? state.activeTabId : undefined);

      return {
        tabs: [...nextTabs, { ...normalizedTab, openedFrom }],
        activeTabId: normalizedTab.id,
        recentlyClosed: rememberClosed(state.recentlyClosed, evicted),
      };
    });

    // A tab closed to make room is announced, with a way back
    const first = evicted.find(canRemember);
    if (first) {
      const count = evicted.filter(canRemember).length;
      toast.add({
        title: count === 1 ? `"${first.title}" tabi yopildi` : `${count} ta tab yopildi`,
        description: "Ochiq tablar soni limitga yetdi",
        type: "info",
        actionProps: { children: "Qaytarish", onClick: () => get().reopenClosedTab(first.id) },
      });
    }
    if (overLimit) {
      toast.add({
        title: "Ochiq hujjatlar saqlanmagan",
        description: "Tablar limitdan oshdi: avval saqlang yoki yoping",
        type: "warning",
      });
    }
  },

  recentlyClosed: [],

  reopenClosedTab: (id) => {
    const list = get().recentlyClosed;
    const tab = id ? list.find((t) => t.id === id) : list[0];
    if (!tab) return;
    set({ recentlyClosed: list.filter((t) => t.id !== tab.id) });
    get().openTab(tab);
  },

  pinRegistryTab: (id) => {
    const tab = get().tabs.find((t) => t.id === id);
    if (!tab || tab.type !== "registry" || tab.pinned) return;
    if (get().tabs.filter((t) => t.type === "registry" && t.pinned).length >= MAX_PINNED_REGISTRIES) {
      toast.add({ title: `Ko'pi bilan ${MAX_PINNED_REGISTRIES} ta ro'yxatni mahkamlash mumkin`, type: "warning" });
      return;
    }
    set((state) => ({
      // The newly pinned tab goes after the ones pinned earlier
      tabs: orderTabs(
        state.tabs.map((t) => (t.id === id ? { ...t, pinned: true } : t))
      ),
    }));
  },

  unpinRegistryTab: (id) =>
    set((state) => {
      const tab = state.tabs.find((t) => t.id === id);
      if (!tab || tab.type !== "registry" || !tab.pinned) return state;
      // It becomes the replaceable registry, so the old replaceable one goes away
      const tabs = orderTabs(
        state.tabs
          .filter((t) => t.type !== "registry" || t.pinned || t.id === id)
          .map((t) => (t.id === id ? { ...t, pinned: false } : t))
      );
      const activeStillOpen = tabs.some((t) => t.id === state.activeTabId);
      return { tabs, activeTabId: activeStillOpen ? state.activeTabId : id };
    }),

  openRegistryPinned: (tab) => {
    const existing = get().tabs.find((t) => t.id === tab.id && t.type === "registry");
    if (existing) {
      get().pinRegistryTab(existing.id);
      get().setActiveTab(existing.id);
      return;
    }
    if (get().tabs.filter((t) => t.type === "registry" && t.pinned).length >= MAX_PINNED_REGISTRIES) {
      toast.add({ title: `Ko'pi bilan ${MAX_PINNED_REGISTRIES} ta ro'yxatni mahkamlash mumkin`, type: "warning" });
      get().openTab(tab);
      return;
    }
    const pinnedTab: DocumentTab = { ...tab, isUnsaved: false, pinned: true };
    set((state) => ({
      tabs: orderTabs([...state.tabs, pinnedTab]),
      activeTabId: pinnedTab.id,
      ...sidebarFor(pinnedTab),
    }));
  },

  tabToConfirmClose: null,
  setTabToConfirmClose: (tab) => set({ tabToConfirmClose: tab }),

  requestCloseTab: (id) => {
    if (!id) return;
    const matchKey = id.trim().toLowerCase();
    const tab = get().tabs.find(
      (t) =>
        t.id === id ||
        t.id.toLowerCase() === matchKey ||
        (t.documentData?.docNo && t.documentData.docNo.toLowerCase() === matchKey) ||
        (t.documentData?.id && t.documentData.id.toLowerCase() === matchKey)
    );
    if (!tab) return;
    if (tab.isUnsaved) {
      set({ tabToConfirmClose: tab });
    } else {
      get().closeTab(tab.id);
    }
  },

  closeTab: (id) =>
    set((state) => {
      if (!id) return state;
      const matchKey = id.trim().toLowerCase();
      if (!matchKey) return state;

      // Keep at least the primary registry tab open so workspace is never empty
      if (
        state.tabs.length === 1 &&
        (state.tabs[0].id.toLowerCase() === matchKey || state.tabs[0].id === id) &&
        state.tabs[0].type === "registry"
      ) {
        return state;
      }

      const targetTab = state.tabs.find(
        (t) =>
          t.id === id ||
          t.id.toLowerCase() === matchKey ||
          (t.documentData?.docNo && t.documentData.docNo.toLowerCase() === matchKey) ||
          (t.documentData?.id && t.documentData.id.toLowerCase() === matchKey)
      );

      const targetId = targetTab ? targetTab.id : id;
      let newTabs = state.tabs.filter(
        (t) =>
          t.id !== targetId &&
          t.id !== id &&
          t.id.toLowerCase() !== matchKey &&
          (!t.documentData?.docNo || t.documentData.docNo.toLowerCase() !== matchKey)
      );

      // If all tabs were closed, always fall back to the main work orders registry
      if (newTabs.length === 0) {
        newTabs = [
          {
            id: "registry-work-orders",
            title: "Work Orders (Registry)",
            type: "registry",
            module: state.activeModule || "production",
            isUnsaved: false,
          },
        ];
      }

      let newActiveId = state.activeTabId;
      const activeNeedsSwitch =
        state.activeTabId === id ||
        state.activeTabId === targetId ||
        state.activeTabId.toLowerCase() === matchKey ||
        !newTabs.some((t) => t.id === state.activeTabId);

      if (activeNeedsSwitch) {
        const closedIndex = state.tabs.findIndex((t) => t.id === targetId || t.id === id);
        // Go back to where the document was opened from, if that tab is still open
        const originTab = targetTab?.openedFrom
          ? newTabs.find((t) => t.id === targetTab.openedFrom)
          : undefined;
        const nextTab = originTab || newTabs[closedIndex] || newTabs[closedIndex - 1] || newTabs[0];
        newActiveId = nextTab ? nextTab.id : newTabs[0].id;
      }

      const newActiveTab = activeNeedsSwitch ? newTabs.find((t) => t.id === newActiveId) : undefined;

      return {
        tabs: newTabs,
        activeTabId: newActiveId,
        ...(newActiveTab ? sidebarFor(newActiveTab) : {}),
        recentlyClosed: targetTab ? rememberClosed(state.recentlyClosed, [targetTab]) : state.recentlyClosed,
        productionQueue:
          id.startsWith("draft-") || id.startsWith("temp-") || targetId.startsWith("draft-") || targetId.startsWith("temp-")
            ? state.productionQueue.filter((q) => q.id !== id && q.id !== targetId)
            : state.productionQueue,
        tabToConfirmClose:
          state.tabToConfirmClose?.id === id || state.tabToConfirmClose?.id === targetId
            ? null
            : state.tabToConfirmClose,
      };
    }),

  closeSavedTabs: () =>
    set((state) => {
      const keptTabs = state.tabs.filter((t) => t.type === "registry" || t.isUnsaved);
      const finalTabs = keptTabs.length > 0 ? keptTabs : state.tabs.slice(0, 1);
      const activeStillExists = finalTabs.some((t) => t.id === state.activeTabId);
      return {
        tabs: finalTabs,
        activeTabId: activeStillExists ? state.activeTabId : (finalTabs[0]?.id ?? ""),
        recentlyClosed: rememberClosed(
          state.recentlyClosed,
          state.tabs.filter((t) => !finalTabs.some((k) => k.id === t.id))
        ),
      };
    }),

  closeAllDocumentTabs: () =>
    set((state) => {
      const registryTabs = state.tabs.filter((t) => t.type === "registry");
      const finalTabs =
        registryTabs.length > 0
          ? registryTabs
          : [
              {
                id: "registry-work-orders",
                title: "Work Orders (Registry)",
                type: "registry" as const,
                module: state.activeModule || "production",
                isUnsaved: false,
              },
            ];
      return {
        tabs: finalTabs,
        activeTabId: finalTabs[0].id,
        recentlyClosed: rememberClosed(
          state.recentlyClosed,
          state.tabs.filter((t) => !finalTabs.some((k) => k.id === t.id))
        ),
      };
    }),

  setActiveTab: (id) =>
    set((state) => {
      const tab = state.tabs.find((t) => t.id === id);
      // Showing a registry tab moves the sidebar to its menu item
      return { activeTabId: id, ...(tab ? sidebarFor(tab) : {}) };
    }),

  setActiveModule: (module) =>
    set({ activeModule: module, currentModule: module }),

  setModule: (module, subMod = "work-orders") =>
    set((state) => {
      const regId = subMod === "work-orders" ? "registry-work-orders" : `tab-${module}-${subMod}`;
      const existingReg = state.tabs.find((t) => t.id === regId);
      const regTab: DocumentTab = existingReg ?? {
        id: regId,
        title: subMod,
        type: "registry",
        module,
        isUnsaved: false,
      };
      // A pinned registry is only shown; otherwise the replaceable registry slot is swapped
      if (existingReg?.pinned) {
        return {
          activeModule: module,
          currentModule: module,
          currentSubModule: subMod,
          activeTabId: regId,
        };
      }
      const kept = state.tabs.filter((t) => t.type !== "registry" || t.pinned);
      return {
        activeModule: module,
        currentModule: module,
        currentSubModule: subMod,
        tabs: orderTabs([...kept, regTab]),
        activeTabId: regId,
      };
    }),

  setSubModule: (subMod) => set({ currentSubModule: subMod }),

  setTabUnsaved: (id, isUnsaved) =>
    set((state) => ({
      tabs: state.tabs.map((t) => (t.id === id ? { ...t, isUnsaved } : t)),
    })),

  updateTabData: (id, documentData, title) =>
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === id
          ? {
              ...t,
              documentData: { ...(t.documentData || {}), ...documentData },
              ...(title ? { title } : {}),
            }
          : t
      ),
    })),

  replaceTabId: (oldId, newId, title, documentData) =>
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === oldId
          ? {
              ...t,
              id: newId,
              title: title || t.title,
              documentData: { ...(t.documentData || {}), ...(documentData || {}) },
              isUnsaved: false,
            }
          : t
      ),
      activeTabId: state.activeTabId === oldId ? newId : state.activeTabId,
    })),

  setLevel3Tab: (tabId, level3Tab) =>
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId ? { ...t, activeLevel3Tab: level3Tab } : t
      ),
    })),

  updateGridStats: (selectedCount, totalCount, cellCoords) =>
    set((state) => {
      const targetCoords = cellCoords || state.activeCellCoords;
      if (
        state.selectedCount === selectedCount &&
        state.totalCount === totalCount &&
        state.activeCellCoords === targetCoords
      ) {
        return state;
      }
      return {
        selectedCount,
        totalCount,
        activeCellCoords: targetCoords,
      };
    }),

  setTheme: (theme) => {
    if (typeof document !== "undefined") {
      if (theme === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
      try {
        localStorage.setItem("printgoo_theme", theme);
      } catch (e) {}
    }
    set({ theme });
  },

  toggleTheme: () => {
    set((state) => {
      const nextTheme = state.theme === "dark" ? "light" : "dark";
      if (typeof document !== "undefined") {
        if (nextTheme === "dark") {
          document.documentElement.classList.add("dark");
        } else {
          document.documentElement.classList.remove("dark");
        }
        try {
          localStorage.setItem("printgoo_theme", nextTheme);
        } catch (e) {}
      }
      return { theme: nextTheme };
    });
  },

  setCommandOpen: (open) => set({ isCommandOpen: open }),
  toggleCommand: () => set((state) => ({ isCommandOpen: !state.isCommandOpen })),
  setSidebarWidth: (width) => set({ sidebarWidth: width }),
  setShowStatusBar: (show) => {
    try {
      localStorage.setItem("printgoo_show_status_bar", String(show));
    } catch (e) {}
    set({ showStatusBar: show });
  },
  toggleStatusBar: () => {
    set((state) => {
      const next = !state.showStatusBar;
      try {
        localStorage.setItem("printgoo_show_status_bar", String(next));
      } catch (e) {}
      return { showStatusBar: next };
    });
  },
  setInspectorActive: (active) => set({ isInspectorActive: active }),
  toggleInspectorMode: () =>
    set((state) => ({ isInspectorActive: !state.isInspectorActive })),
  setLastInspectedElement: (info) => set({ lastInspectedElement: info }),

  isAuthenticated: false,
  currentUser: DEMO_USERS.admin,

  switchTab: (direction = "next") =>
    set((state) => {
      if (state.tabs.length <= 1) return state;
      const currentIndex = state.tabs.findIndex((t) => t.id === state.activeTabId);
      const step = direction === "prev" ? -1 : 1;
      let nextIndex = 0;
      if (currentIndex !== -1) {
        nextIndex = (currentIndex + step + state.tabs.length) % state.tabs.length;
      }
      const nextTab = state.tabs[nextIndex];
      if (!nextTab) return state;
      return {
        activeTabId: nextTab.id,
        ...sidebarFor(nextTab),
      };
    }),


  login: (user) => {
    set((state) => {
      const baseUser = user ? { ...state.currentUser, ...user } : state.currentUser;
      const updatedUser = {
        ...baseUser,
        initials: getUserInitials(baseUser.fullName || baseUser.name || baseUser.username, "AD"),
      };
      const targetMod = updatedUser.defaultModule || state.activeModule || "production";
      const defaultSubMap: Record<string, string> = {
        production: "work-orders",
        warehouse: "stock-balance",
        crm: "customers",
        finance: "settlements",
        settings: "plants",
      };
      const targetSub = defaultSubMap[targetMod] || "work-orders";
      const regId = targetSub === "work-orders" ? "registry-work-orders" : `tab-${targetMod}-${targetSub}`;
      const regTab: DocumentTab = {
        id: regId,
        title: targetSub,
        type: "registry",
        module: targetMod,
        isUnsaved: false,
      };
      const docTabs = state.tabs.filter((t) => t.type !== "registry");
      try {
        localStorage.setItem("printgoo_auth", "true");
        localStorage.setItem("printgoo_user", JSON.stringify(updatedUser));
      } catch (e) {}
      return {
        isAuthenticated: true,
        currentUser: updatedUser,
        activeModule: targetMod,
        currentModule: targetMod,
        currentSubModule: targetSub,
        tabs: [regTab, ...docTabs],
        activeTabId: regId,
      };
    });
  },

  logout: () => {
    try {
      fetch("/api/v1/auth/logout", { method: "POST" });
      localStorage.removeItem("printgoo_auth");
      localStorage.removeItem("printgoo_user");
    } catch (e) {}
    clearRegistryState();
    set({ isAuthenticated: false, recentlyClosed: [] });
  },
}));
