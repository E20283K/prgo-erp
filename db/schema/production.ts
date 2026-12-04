import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  boolean,
  numeric,
  integer,
  jsonb,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { companies, branches } from "./core";
import { departments, employees } from "./hr";
import { clients } from "./crm";
import type { FrozenCostRates } from "@/components/documents/work-order/utils/operationCost";

// ─── Enums ─────────────────────────────────────────────────────────────────────

export const workOrderStatusEnum = pgEnum("work_order_status", [
  "Draft",
  "Active",
  "In Production",
  "Completed",
  "Cancelled",
]);

export const workOrderPriorityEnum = pgEnum("work_order_priority", [
  "Normal",
  "High",
  "Urgent",
]);

export const workOrderStageEnum = pgEnum("work_order_stage", [
  "Queue",
  "Ready to Print",
  "In Production",
  "Post-press",
  "Packaging",
  "Completed",
  "On Hold",
]);

export const workOrderTypeEnum = pgEnum("work_order_type", [
  "Production",
  "Sample",
  "Reprint",
]);

export const attachmentCategoryEnum = pgEnum("attachment_category", [
  "proofs",
  "artwork",
  "dieline",
  "docs",
]);

// ─── 0. Tariffs & Pricing Rules (Operatsiyalar va Narx Belgilash Qoidalari) ─────

export const tariffs = pgTable(
  "tariffs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 64 }).notNull(), // TRF-001, TRF-002...
    category: varchar("category", { length: 128 }).notNull(), // Prepress / CTP, Offset Printing, Surface Coating...
    operationName: varchar("operation_name", { length: 255 }).notNull(),
    department: varchar("department", { length: 64 }).default("Offset").notNull(),
    machineOrDept: varchar("machine_or_dept", { length: 255 }),
    unit: varchar("unit", { length: 64 }).default("1,000 impressions").notNull(),
    unitDivisor: integer("unit_divisor").default(1000).notNull(),
    currency: varchar("currency", { length: 8 }).default("USD").notNull(),
    rateUsd: numeric("rate_usd", { precision: 14, scale: 4 }).default("0.0000").notNull(),
    setupFeeUsd: numeric("setup_fee_usd", { precision: 14, scale: 2 }).default("0.00").notNull(),
    minChargeUsd: numeric("min_charge_usd", { precision: 14, scale: 2 }).default("0.00").notNull(),
    vatRate: numeric("vat_rate", { precision: 5, scale: 2 }).default("12.00").notNull(),
    pieceworkRateUsd: numeric("piecework_rate_usd", { precision: 14, scale: 4 }).default("0.0000").notNull(),
    helperPieceworkRateUsd: numeric("helper_piecework_rate_usd", { precision: 14, scale: 4 }).default("0.0000").notNull(),
    normOutputPerShift: integer("norm_output_per_shift").default(0).notNull(),
    volumeTiers: jsonb("volume_tiers").$type<Array<{
      id: string;
      minQty: number;
      maxQty: number | null;
      rateUsd: number;
      setupFeeUsd?: number;
      discountPct?: number;
      note?: string;
    }>>().default([]).notNull(),
    pricingRules: jsonb("pricing_rules").$type<{
      vipDiscountPct: number;
      wholesaleDiscountPct: number;
      urgentSurchargePct: number;
    }>().default({
      vipDiscountPct: 10,
      wholesaleDiscountPct: 15,
      urgentSurchargePct: 25,
    }).notNull(),
    techNorms: jsonb("tech_norms").$type<{
      makeReadyMinutes: number;
      makeReadyWasteSheets: number;
      runningWastePercent: number;
      ratedSpeedPerHour: number;
      effectiveSpeedPerHour: number;
    }>().default({
      makeReadyMinutes: 20,
      makeReadyWasteSheets: 50,
      runningWastePercent: 1.5,
      ratedSpeedPerHour: 10000,
      effectiveSpeedPerHour: 7500,
    }).notNull(),
    costBreakdown: jsonb("cost_breakdown").$type<{
      depreciationHourlyUsd: number;
      powerKwPerHour: number;
      powerCostPerKwh: number;
      auxiliaryMaterialsPerUnit: number;
      overheadPercent: number;
      targetMarginPercent: number;
    }>().default({
      depreciationHourlyUsd: 5.0,
      powerKwPerHour: 15.0,
      powerCostPerKwh: 0.08,
      auxiliaryMaterialsPerUnit: 1.0,
      overheadPercent: 15.0,
      targetMarginPercent: 25.0,
    }).notNull(),
    pricingMatrix: jsonb("pricing_matrix").$type<Array<{
      id: string;
      format: string;
      colors: string;
      weightBand: "light" | "standard" | "heavy" | "microflute";
      rateUsd: number;
      setupFeeUsd: number;
      speedFactor: number;
      note?: string;
    }>>().default([]).notNull(),
    operatorGrid: jsonb("operator_grid").$type<{
      baseGrade: number;
      gradeMultipliers: Record<string, number>;
      nightShiftSurchargePct: number;
      overtimeMultiplier: number;
      helperSharePct: number;
    }>().default({
      baseGrade: 3,
      gradeMultipliers: { "3": 1.0, "4": 1.15, "5": 1.3, "6": 1.5 },
      nightShiftSurchargePct: 15,
      overtimeMultiplier: 1.5,
      helperSharePct: 35,
    }).notNull(),
    lifecycle: jsonb("lifecycle").$type<{
      version: string;
      effectiveFrom: string;
      effectiveTo: string | null;
      approvedBy: string | null;
      approvedAt: string | null;
      approvalStatus: "Draft" | "Pending" | "Approved" | "Archived";
      auditLog: Array<{
        date: string;
        user: string;
        action: string;
        details: string;
      }>;
    }>().default({
      version: "v1.0",
      effectiveFrom: "2026-01-01",
      effectiveTo: null,
      approvedBy: "Bosh Texnolog",
      approvedAt: "2026-01-01T08:00:00Z",
      approvalStatus: "Approved",
      auditLog: [
        {
          date: "2026-01-01T08:00:00Z",
          user: "Bosh Texnolog",
          action: "INITIAL_APPROVAL",
          details: "Dastlabki korxona tarifi tasdiqlandi.",
        },
      ],
    }).notNull(),
    status: varchar("status", { length: 32 }).default("Active").notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("tariffs_company_code_uq").on(table.companyId, table.code),
    index("tariffs_company_idx").on(table.companyId),
    index("tariffs_category_idx").on(table.category),
    index("tariffs_dept_idx").on(table.department),
  ]
);

// ─── 0.1 Operation catalog (Operatsiyalar spravochnigi) ───────────────────────
// Route steps pick their operation from here: name, default machine and piecework pay.
// Tariffs are customer prices; the piece rates here are what operators earn.

export const workRates = pgTable(
  "work_rates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "restrict" }),
    code: varchar("code", { length: 64 }).notNull(), // "IT-001"
    name: varchar("name", { length: 255 }).notNull(), // "Ofset bosma 4+0"
    department: varchar("department", { length: 64 }),
    defaultMachineId: uuid("default_machine_id").references(() => productionMachines.id, { onDelete: "set null" }),
    unit: varchar("unit", { length: 64 }).default("1,000 sheets").notNull(), // TARIFF_CALC_UNITS value
    unitDivisor: integer("unit_divisor").default(1000).notNull(),
    currency: varchar("currency", { length: 8 }).default("UZS").notNull(),
    pieceRate: numeric("piece_rate", { precision: 14, scale: 4 }).default("0").notNull(), // lead operator, per unit
    helperPieceRate: numeric("helper_piece_rate", { precision: 14, scale: 4 }).default("0").notNull(),
    status: varchar("status", { length: 16 }).default("Active").notNull(), // Active | Archived
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("work_rates_company_code_uq").on(table.companyId, table.code),
    index("work_rates_company_idx").on(table.companyId),
  ]
);

// ─── 1. Production Machines (Barcha texnologiyalar uchun uskunalar/stanoklar) ───

export const productionMachines = pgTable(
  "production_machines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "restrict" }),
    branchId: uuid("branch_id").references(() => branches.id, { onDelete: "set null" }),
    departmentId: uuid("department_id").references(() => departments.id, { onDelete: "set null" }),

    code: varchar("code", { length: 64 }).notNull(), // Masalan: "M-OFF-106"
    name: varchar("name", { length: 255 }).notNull(), // Masalan: "Heidelberg Speedmaster XL 106"
    department: varchar("department", { length: 64 }).notNull(), // "Offset" | "Flexo" | "Jacquard" | "Post-press"
    category: varchar("category", { length: 64 }), // "offset" | "flexo" | "die-cutting" | "lamination" | "guillotine" | "jacquard" | "mounting" | "casing-in"
    speed: varchar("speed", { length: 64 }), // "18,000 sheets/hr"
    format: varchar("format", { length: 64 }), // "B1 (750 × 1050 mm)"
    features: text("features"),
    manufacturer: varchar("manufacturer", { length: 255 }),
    country: varchar("country", { length: 128 }),
    year: integer("year"),
    serialNo: varchar("serial_no", { length: 128 }),
    imageUrl: text("image_url"),
    location: varchar("location", { length: 255 }),
    leadOperator: varchar("lead_operator", { length: 128 }),
    assistantOperator: varchar("assistant_operator", { length: 128 }),
    shiftPattern: varchar("shift_pattern", { length: 128 }),
    hourlyRate: numeric("hourly_rate", { precision: 12, scale: 2 }).default("0"),
    powerKw: numeric("power_kw", { precision: 10, scale: 2 }).default("0"),
    overallEfficiency: integer("overall_efficiency").default(90),
    totalLifetimeCounter: numeric("total_lifetime_counter", { precision: 16, scale: 0 }).default("0"),
    counterUnit: varchar("counter_unit", { length: 32 }).default("sheets"),

    specs: jsonb("specs").$type<any>(),
    energy: jsonb("energy").$type<any>(),
    costing: jsonb("costing").$type<any>(),
    telemetry: jsonb("telemetry").$type<any>(),
    maintenanceLogs: jsonb("maintenance_logs").$type<any[]>().default([]),
    notes: text("notes"),

    status: varchar("status", { length: 64 }).default("Available").notNull(),
    isAvailable: boolean("is_available").default(true).notNull(),

    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("production_machines_company_code_uq").on(table.companyId, table.code),
    index("production_machines_department_idx").on(table.department),
  ]
);

// ─── 2. Production Specifications (Master Retseptlar va Spetsifikatsiyalar) ────

export const productionSpecifications = pgTable(
  "production_specifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "restrict" }),

    code: varchar("code", { length: 64 }).notNull(), // Masalan: "SPEC-OFF-01"
    name: varchar("name", { length: 255 }).notNull(),
    category: varchar("category", { length: 64 }).default("Commercial Print").notNull(), // "Commercial Print" | "Packaging" | "Labels & Tags" | "Publishing" | "Stationery" | "Textile & Garment"
    department: varchar("department", { length: 64 }).notNull(), // "Offset" | "Flexo" | "Jacquard" | "Post-press"
    status: varchar("status", { length: 32 }).default("Active").notNull(), // "Active" | "Draft" | "Archived"
    version: varchar("version", { length: 32 }).default("1.0").notNull(),
    basePrice: numeric("base_price", { precision: 14, scale: 2 }).default("0.00").notNull(),
    currency: varchar("currency", { length: 16 }).default("USD").notNull(),
    unit: varchar("unit", { length: 32 }).default("1k pcs").notNull(),
    description: text("description"),

    baseMaterial: varchar("base_material", { length: 255 }),
    dimensions: jsonb("dimensions").$type<{
      width?: number;
      height?: number;
      depth?: number;
      dimensionUnit?: string;
    }>().default({ width: 210, height: 297, depth: 0, dimensionUnit: "mm" }).notNull(),

    // Maxsus texnologik parametrlar (Offset / Flexo / Jacquard)
    techSpecs: jsonb("tech_specs").$type<Record<string, any>>().default({}).notNull(),

    materialsCount: integer("materials_count").default(0).notNull(),
    estimatedCost: varchar("estimated_cost", { length: 64 }).default("$0"),

    materials: jsonb("materials").$type<Array<{
      id?: string;
      name: string;
      spec?: string;
      quantity?: number;
      unit: string;
      unitPrice?: number;
      wastePercent?: number;
      stock?: number;
    }>>().default([]).notNull(),

    operations: jsonb("operations").$type<Array<{
      id?: string;
      name: string;
      machineStr?: string;
      durationHours?: number;
      operator?: string;
    }>>().default([]).notNull(),

    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("production_specifications_code_uq").on(table.companyId, table.code),
    index("production_specifications_dept_idx").on(table.department),
    index("production_specifications_cat_idx").on(table.category),
    index("production_specifications_status_idx").on(table.status),
  ]
);

// ─── 3. Work Orders (Ishlab chiqarish buyruqlari) ──────────────────────────────

export interface WorkOrderTelegramMeta {
  chatId?: string;
  messageId?: number;
  lastSentAt?: string;
  channelTitle?: string;
  /** The reply message under the card photo that holds the two-page passport PDF */
  cardPdfMessageId?: number;
  /** Header logo the card was last sent with: "printgoo" | "label" | "none" */
  cardLogo?: string;
}

export const workOrders = pgTable(
  "work_orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "restrict" }),
    clientId: uuid("client_id")
      .references(() => clients.id, { onDelete: "set null" }),

    docNo: varchar("doc_no", { length: 64 }).notNull(), // Masalan: WO-00101
    clientOrderId: varchar("client_order_id", { length: 64 }), // Masalan: CO-00041
    customerName: varchar("customer_name", { length: 255 }).notNull(), // Mijoz nomi
    productName: varchar("product_name", { length: 255 }).notNull(), // Mahsulot nomi
    productType: varchar("product_type", { length: 128 }), // Buxgalteriya uchun mahsulot turi: "Satin etiketka"

    department: varchar("department", { length: 64 }).default("Offset").notNull(),
    site: varchar("site", { length: 128 }),
    pressMachine: varchar("press_machine", { length: 128 }),
    recipeCode: varchar("recipe_code", { length: 64 }),
    /** Why the order was cancelled (set together with status "Cancelled"). */
    cancelReason: text("cancel_reason"),

    quantity: numeric("quantity", { precision: 14, scale: 2 }).default("0").notNull(),
    unit: varchar("unit", { length: 32 }).default("pcs").notNull(),

    status: workOrderStatusEnum("status").default("Draft").notNull(),
    priority: workOrderPriorityEnum("priority").default("Normal").notNull(),
    stage: workOrderStageEnum("stage").default("Queue").notNull(),
    /** The planner's run order on the shop floor (lower runs first); the operator terminal follows it. */
    queueOrder: integer("queue_order"),
    orderType: workOrderTypeEnum("order_type").default("Production").notNull(),

    orderDate: varchar("order_date", { length: 32 }),
    startDate: varchar("start_date", { length: 32 }),
    deadline: varchar("deadline", { length: 32 }),
    actualEndDate: varchar("actual_end_date", { length: 32 }),

    paperStock: varchar("paper_stock", { length: 255 }),
    coating: varchar("coating", { length: 255 }),
    lamination: varchar("lamination", { length: 255 }),
    embellishment: varchar("embellishment", { length: 255 }),

    priceTotal: numeric("price_total", { precision: 16, scale: 2 }).default("0.00").notNull(),
    currency: varchar("currency", { length: 3 }).default("UZS").notNull(),

    operator: varchar("operator", { length: 128 }),
    shift: varchar("shift", { length: 64 }),

    photoUrl: text("photo_url"),
    photoUrls: jsonb("photo_urls").$type<string[]>().default([]).notNull(),

    // Texnik parametrlar (o'lchamlar, ruxlar, qoliplar, fayllar, tekshiruvlar)
    dimensions: jsonb("dimensions").$type<{
      width?: number;
      height?: number;
      dimensionUnit?: string;
      bleed?: number;
      shapeType?: string;
      cornerType?: string;
      itemCategory?: string;
      boxDepth?: number;
    }>().default({}).notNull(),

    colorsConfig: jsonb("colors_config").$type<{
      formula?: string;
      frontColors?: Record<string, boolean>;
      backColors?: Record<string, boolean>;
      spotColors?: string[];
      spotColorItems?: Array<{ id: string; name: string; code?: string; hex?: string; side?: string }>;
    }>().default({}).notNull(),

    checks: jsonb("checks").$type<{
      designReady?: boolean;
      paperReady?: boolean;
      platesReady?: boolean;
      toolingReady?: boolean;
      audit?: Record<string, { status: string; verifiedBy?: string; verifiedAt?: string }>;
    }>().default({
      designReady: false,
      paperReady: false,
      platesReady: false,
      toolingReady: false,
    }).notNull(),

    sampleData: jsonb("sample_data").$type<Record<string, unknown>>().default({}).notNull(),
    packagingData: jsonb("packaging_data").$type<Record<string, unknown>>().default({}).notNull(),
    deliveryBatches: jsonb("delivery_batches").$type<any[]>().default([]).notNull(),

    telegramMeta: jsonb("telegram_meta").$type<WorkOrderTelegramMeta>(),

    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("work_orders_company_doc_no_uq").on(table.companyId, table.docNo),
    index("work_orders_company_idx").on(table.companyId),
    index("work_orders_client_idx").on(table.clientId),
    index("work_orders_stage_idx").on(table.stage),
    index("work_orders_status_idx").on(table.status),
    index("work_orders_priority_idx").on(table.priority),
    index("work_orders_order_date_idx").on(table.orderDate),
    // Registry pages: newest first, keyset cursor on (created_at, id)
    index("work_orders_company_created_idx").on(table.companyId, table.createdAt, table.id),
  ]
);

// ─── 3b. Product Types (Buxgalteriya uchun mahsulot turlari ma'lumotnomasi) ────
// work_orders.product_type shu ro'yxatdagi nomni saqlaydi.

export const productTypes = pgTable(
  "product_types",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 128 }).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("product_types_company_name_uq").on(table.companyId, table.name)]
);

// ─── 3c. Finishing Options (Laminatsiya / lak / pardoz turlari ma'lumotnomasi) ──
// work_orders.lamination | coating | embellishment shu ro'yxatdagi `value` ni saqlaydi.

export const finishingOptions = pgTable(
  "finishing_options",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 32 }).notNull(), // "lamination" | "coating" | "embellishment" | "paper_type"
    value: varchar("value", { length: 255 }).notNull(),
    label: varchar("label", { length: 255 }).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("finishing_options_company_kind_value_uq").on(table.companyId, table.kind, table.value),
  ]
);

// ─── 4. Work Order Operations (Texnologik marshrut operatsiyalari) ──────────────

export const workOrderOperations = pgTable(
  "work_order_operations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workOrderId: uuid("work_order_id")
      .notNull()
      .references(() => workOrders.id, { onDelete: "cascade" }),
    tariffId: uuid("tariff_id")
      .references(() => tariffs.id, { onDelete: "set null" }),
    tariffCode: varchar("tariff_code", { length: 64 }),
    workRateId: uuid("work_rate_id").references(() => workRates.id, { onDelete: "set null" }),
    name: varchar("name", { length: 128 }).notNull(), // Pechat, Lak, Kesim, Qadoqlash
    department: varchar("department", { length: 64 }),
    machineStr: varchar("machine_str", { length: 128 }),
    machineId: uuid("machine_id").references(() => productionMachines.id, { onDelete: "set null" }),
    operator: varchar("operator", { length: 255 }),
    costMode: varchar("cost_mode", { length: 16 }).default("auto").notNull(), // auto | outsourced | manual
    manualCostUsd: numeric("manual_cost_usd", { precision: 14, scale: 2 }).default("0.00").notNull(),
    costNote: text("cost_note"),
    durationHours: numeric("duration_hours", { precision: 10, scale: 2 }).default("1.00"),
    toolingId: varchar("tooling_id", { length: 64 }),
    toolingName: varchar("tooling_name", { length: 255 }),
    calcUnit: varchar("calc_unit", { length: 64 }),
    unitDivisor: integer("unit_divisor").default(1000),
    rateUsd: numeric("rate_usd", { precision: 14, scale: 4 }).default("0.0000"),
    setupFeeUsd: numeric("setup_fee_usd", { precision: 14, scale: 2 }).default("0.00"),
    pieceworkRateUsd: numeric("piecework_rate_usd", { precision: 14, scale: 4 }).default("0.0000"),
    plannedCostUsd: numeric("planned_cost_usd", { precision: 14, scale: 2 }).default("0.00"),
    pieceworkTotalUsd: numeric("piecework_total_usd", { precision: 14, scale: 2 }).default("0.00"),
    // Machine rates frozen at planning: { machineId, machineRateUsd, crewRateUsd, frozenAt }
    costRates: jsonb("cost_rates").$type<FrozenCostRates>(),
    sequence: integer("sequence").default(1).notNull(),
    status: varchar("status", { length: 32 }).default("pending").notNull(),
    plannedQty: numeric("planned_qty", { precision: 14, scale: 2 }).default("0").notNull(),
    completedQty: numeric("completed_qty", { precision: 14, scale: 2 }).default("0").notNull(),
    // Actuals from the shift journal (fakt)
    startedAt: timestamp("started_at", { withTimezone: true }),
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    downtimeMinutes: integer("downtime_minutes").default(0).notNull(),
    actualDurationMinutes: integer("actual_duration_minutes"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("work_order_operations_wo_idx").on(table.workOrderId),
    index("work_order_operations_tariff_idx").on(table.tariffId),
  ]
);

// ─── 5. Work Order Events & Pallet Logs (Timeline & Smena/Palet loglari) ────────

export const workOrderEvents = pgTable(
  "work_order_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workOrderId: uuid("work_order_id")
      .notNull()
      .references(() => workOrders.id, { onDelete: "cascade" }),
    opId: varchar("op_id", { length: 64 }), // Marshrut operatsiyasi ID si
    time: varchar("time", { length: 32 }).notNull(), // "14:30"
    type: varchar("type", { length: 32 }).default("Run").notNull(), // "Setup" | "Run" | "Waste" | "QC" | "Delay"
    note: text("note").notNull(),
    operator: varchar("operator", { length: 128 }),
    /** The employee behind "operator", when HR knows them: piecework is paid to this person. */
    employeeId: uuid("employee_id").references(() => employees.id, { onDelete: "set null" }),
    wasteQty: integer("waste_qty").default(0),
    wasteReason: varchar("waste_reason", { length: 128 }),
    grossInput: integer("gross_input"),
    /**
     * Where the report's quantities come from: "counter" (machine counter), "counted",
     * "estimated" (weight / stack height) or "derived" (input unknown: good + make-ready + defect).
     */
    qtySource: varchar("qty_source", { length: 16 }),
    goodOutput: integer("good_output"),
    /** Id the client gave the event: saves are idempotent upserts on it. */
    clientEventId: varchar("client_event_id", { length: 64 }),
    /** When it happened on the floor (date and time); "time" keeps the HH:MM label. */
    occurredAt: timestamp("occurred_at", { withTimezone: true }),
    shift: varchar("shift", { length: 16 }),
    batchLabel: varchar("batch_label", { length: 128 }),
    makeReadyQty: integer("make_ready_qty"),
    defectQty: integer("defect_qty"),
    outputPiecesQty: integer("output_pieces_qty"),
    downtimeReason: varchar("downtime_reason", { length: 128 }),
    downtimeMinutes: integer("downtime_minutes"),
    palletCode: varchar("pallet_code", { length: 64 }),
    palletNumber: integer("pallet_number"),
    status: varchar("status", { length: 16 }),
    /** "paper": copied from the work order passport by a manager or shop master; null: logged live. */
    entrySource: varchar("entry_source", { length: 16 }),
    /** Paper output reports: minutes the step ran in that shift (start to end on the sheet). */
    runMinutes: integer("run_minutes"),
    /** Correction entries: the status the step was set to. */
    toStatus: varchar("to_status", { length: 16 }),
    createdBy: varchar("created_by", { length: 128 }),
    updatedBy: varchar("updated_by", { length: 128 }),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    /** Events are never hard-deleted from the journal: a delete is recorded with who did it. */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: varchar("deleted_by", { length: 128 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("work_order_events_wo_idx").on(table.workOrderId),
    uniqueIndex("work_order_events_client_uq").on(table.workOrderId, table.clientEventId),
  ]
);

// ─── 6. Work Order Attachments (Fayllar va Hujjatlar Metadatasi) ───────────────

export const workOrderAttachments = pgTable(
  "work_order_attachments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workOrderId: uuid("work_order_id")
      .notNull()
      .references(() => workOrders.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    category: attachmentCategoryEnum("category").default("docs").notNull(), // proofs, artwork, dieline, docs
    fileType: varchar("file_type", { length: 128 }).notNull(),
    fileSize: varchar("file_size", { length: 64 }),
    storagePath: text("storage_path").notNull(), // Masalan: "PRINTGOO/orders/WO-00101/proofs/..."
    url: text("url").notNull(),
    uploadedBy: varchar("uploaded_by", { length: 128 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("work_order_attachments_wo_idx").on(table.workOrderId),
    index("work_order_attachments_cat_idx").on(table.category),
  ]
);

// ─── Relations ────────────────────────────────────────────────────────────────

export const tariffsRelations = relations(tariffs, ({ one, many }) => ({
  company: one(companies, {
    fields: [tariffs.companyId],
    references: [companies.id],
  }),
  operations: many(workOrderOperations),
}));

export const workRatesRelations = relations(workRates, ({ one }) => ({
  company: one(companies, {
    fields: [workRates.companyId],
    references: [companies.id],
  }),
}));

export const productionMachinesRelations = relations(productionMachines, ({ one }) => ({
  company: one(companies, {
    fields: [productionMachines.companyId],
    references: [companies.id],
  }),
  branch: one(branches, {
    fields: [productionMachines.branchId],
    references: [branches.id],
  }),
  departmentRel: one(departments, {
    fields: [productionMachines.departmentId],
    references: [departments.id],
  }),
}));

export const productionSpecificationsRelations = relations(productionSpecifications, ({ one }) => ({
  company: one(companies, {
    fields: [productionSpecifications.companyId],
    references: [companies.id],
  }),
}));

export const workOrdersRelations = relations(workOrders, ({ one, many }) => ({
  company: one(companies, {
    fields: [workOrders.companyId],
    references: [companies.id],
  }),
  client: one(clients, {
    fields: [workOrders.clientId],
    references: [clients.id],
  }),
  operations: many(workOrderOperations),
  events: many(workOrderEvents),
  attachments: many(workOrderAttachments),
}));

export const workOrderOperationsRelations = relations(workOrderOperations, ({ one }) => ({
  workOrder: one(workOrders, {
    fields: [workOrderOperations.workOrderId],
    references: [workOrders.id],
  }),
  tariff: one(tariffs, {
    fields: [workOrderOperations.tariffId],
    references: [tariffs.id],
  }),
}));

export const workOrderEventsRelations = relations(workOrderEvents, ({ one }) => ({
  workOrder: one(workOrders, {
    fields: [workOrderEvents.workOrderId],
    references: [workOrders.id],
  }),
}));

export const workOrderAttachmentsRelations = relations(workOrderAttachments, ({ one }) => ({
  workOrder: one(workOrders, {
    fields: [workOrderAttachments.workOrderId],
    references: [workOrders.id],
  }),
}));
