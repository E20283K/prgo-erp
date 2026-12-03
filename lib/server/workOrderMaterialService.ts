/**
 * Buyurtma xomashyosi oqimi: reja (BOM) → rezerv → Ombor → Sex → buyurtmaga berish (ISS) → sarf / qaytarish (RET).
 *
 * - Reja: `work_orders.dimensions.materials` (BOM). Omborga ta'sir qilmaydi.
 * - Rezerv: avval Sex qoldig'idan, yetmagani ombordan band qilinadi (`warehouse_stock_balances.reserved`);
 *   buyurtmadagi band miqdor `dimensions.materialFlow.reservations` da saqlanadi.
 * - Ombor → Sex: buyurtmaga bog'lanmagan Transfer (paddon); ko'chgan materialning rezervi Sexga o'tadi.
 * - Buyurtmaga berish: Sex qoldig'idan `ProductionIssue`. Sexda yetmasa, yetmagan qismi ombordan
 *   avtomatik ko'chiriladi (Transfer hujjati bilan) va omborchiga xabar boradi.
 * - Yakunlash: haqiqiy sarf kiritiladi; ortgani Sex qoldig'iga qaytadi, yetmagani Sexdan qo'shimcha beriladi.
 *
 * Berilgan / qaytarilgan miqdor har doim ombor hujjatlaridan hisoblanadi (yagona haqiqat manbai).
 */
import { db, type DbExec } from "@/db";
import { companies, warehouseMovements, warehouseStockBalances, workOrders } from "@/db/schema";
import { SHOP_LOCATION, isShopLocation } from "@/lib/shopFloor";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getCompanyIdByCode, upsertWarehouseMovement } from "./warehouseService";
import { emitNotification } from "./notificationService";

const EPS = 1e-9;
const round3 = (n: number) => Math.round(n * 1000) / 1000;
const fmtQty = (n: number) => n.toLocaleString("ru-RU", { maximumFractionDigits: 3 });

export interface MaterialReservation {
  sku: string;
  name: string;
  unit: string;
  locationName: string;
  qty: number;
}

export interface MaterialFlowState {
  reservations: MaterialReservation[];
  reservedAt?: string;
  closedAt?: string;
  closedBy?: string;
  substitutions?: MaterialSubstitution[];
}

export interface MaterialFlowLine {
  sku: string;
  name: string;
  unit: string;
  category?: string;
  plan: number;
  reserved: number;
  issued: number;
  returned: number;
  /** Sexda turgan (berilgan − qaytarilgan) */
  net: number;
  locationName: string;
  /** Ombordagi bo'sh qoldiq (shu buyurtma rezervi hisobga olinmagan) */
  free: number;
  /** Sexdagi bo'sh qoldiq */
  shopFree: number;
}

export interface MaterialFlowDoc {
  number: string;
  type: "ProductionIssue" | "ProductionReturn";
  date: string;
  quantity: number;
  unit: string;
  /** Omborchi hali tasdiqlamagan (qoldiqqa ta'sir qilmagan) */
  pending?: boolean;
}

export interface MaterialFlowView {
  docNo: string;
  status: "planned" | "reserved" | "issued" | "closed";
  reservedAt?: string;
  closedAt?: string;
  closedBy?: string;
  lines: MaterialFlowLine[];
  docs: MaterialFlowDoc[];
  /** BOM qatorlari omborda topilmadi (katalogdan tanlanmagan) */
  unmatched: string[];
  /** Mijoz materiali — ombor oqimida qatnashmaydi */
  clientSupplied: string[];
  /** Oqimga kirmagan BOM qatorlari (panelda sababi bilan ko'rsatiladi) */
  outside: MaterialFlowOutsideLine[];
  /** Yakunlashda yozilgan almashtirishlar */
  substitutions: MaterialSubstitution[];
}

export interface MaterialFlowOutsideLine {
  sku: string;
  name: string;
  unit: string;
  plan: number;
  /**
   * no_catalog — ombor katalogidan tanlanmagan (qo'lda yozilgan); client — mijoz materiali omborda yuritilmaydi;
   * foreign_client — tanlangan karta boshqa mijozning materiali
   */
  reason: "no_catalog" | "client" | "foreign_client";
}

type Actor = { name?: string } | undefined;

// ─── Yordamchi funksiyalar ───────────────────────────────────────────────────

async function loadWorkOrder(exec: DbExec, companyId: string, docNoOrId: string, lock: boolean) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(docNoOrId);
  const base = exec
    .select()
    .from(workOrders)
    .where(and(eq(workOrders.companyId, companyId), isUuid ? eq(workOrders.id, docNoOrId) : eq(workOrders.docNo, docNoOrId)));
  const [wo] = lock ? await base.for("update").limit(1) : await base.limit(1);
  if (!wo) throw new Error(`Buyurtma topilmadi: ${docNoOrId}`);
  return wo;
}

function readFlow(wo: { dimensions: unknown }): MaterialFlowState {
  const raw = ((wo.dimensions as any) || {}).materialFlow || {};
  return {
    reservations: Array.isArray(raw.reservations)
      ? raw.reservations
          .map((r: any) => ({
            sku: String(r.sku || ""),
            name: String(r.name || r.sku || ""),
            unit: String(r.unit || "sheets"),
            locationName: String(r.locationName || ""),
            qty: Number(r.qty) || 0,
          }))
          .filter((r: MaterialReservation) => r.sku && r.locationName && r.qty > EPS)
      : [],
    reservedAt: raw.reservedAt || undefined,
    closedAt: raw.closedAt || undefined,
    closedBy: raw.closedBy || undefined,
    substitutions: Array.isArray(raw.substitutions) ? raw.substitutions : [],
  };
}

async function writeDimensions(exec: DbExec, woId: string, dims: Record<string, unknown>) {
  await exec.update(workOrders).set({ dimensions: dims as any, updatedAt: new Date() }).where(eq(workOrders.id, woId));
}

type StockRow = typeof warehouseStockBalances.$inferSelect;

async function loadStock(exec: DbExec, companyId: string): Promise<StockRow[]> {
  return exec.select().from(warehouseStockBalances).where(eq(warehouseStockBalances.companyId, companyId));
}

interface PlanLine {
  sku: string;
  name: string;
  unit: string;
  category?: string;
  plan: number;
  preferredLocation?: string;
}

const isClientBomRow = (m: any) =>
  (m?.acquisitionSource || m?.sourceType) === "client" ||
  /mijoz/i.test(String(m?.supplier || "")) ||
  /mijoz/i.test(String(m?.name || ""));

/**
 * BOM qatoriga ombor kartasi: avval SKU, keyin nom bo'yicha. Nom bo'yicha qidirishda mijoz qatori shu mijoz
 * kartasini, oddiy qator — egasiz kartani afzal ko'radi.
 */
function matchStockRow(m: any, stock: StockRow[], clientId: string | null | undefined) {
  const key = String(m?.sku || m?.id || "").trim().toLowerCase();
  const name = String(m?.name || "").trim().toLowerCase();
  const bySku = key ? stock.find((s) => s.sku.toLowerCase() === key) : undefined;
  if (bySku) return bySku;
  if (!name) return null;
  const named = stock.filter((s) => s.name.trim().toLowerCase() === name);
  const mine = named.find((s) => clientId && s.ownerClientId === clientId);
  const free = named.find((s) => !s.ownerClientId);
  return (isClientBomRow(m) ? mine || free : free || mine) || named[0] || null;
}

/** BOM ni katalogdagi SKU bo'yicha yig'ish. Mijoz materiali va katalogda yo'q qatorlar alohida. */
function buildPlan(wo: { dimensions: unknown; clientId?: string | null }, stock: StockRow[]) {
  const materials: any[] = Array.isArray((wo.dimensions as any)?.materials) ? (wo.dimensions as any).materials : [];
  const bySku = new Map<string, PlanLine>();
  const unmatched: string[] = [];
  const clientSupplied: string[] = [];
  const outside: MaterialFlowOutsideLine[] = [];
  for (const m of materials) {
    const name = String(m?.name || "").trim();
    const plan = Number(m?.planQty) || Number(m?.qty) || 0;
    const rawKey = String(m?.sku || m?.id || "").trim();
    const unit = String(m?.unit || "sheets");
    const clientRow = isClientBomRow(m);
    const key = rawKey.toLowerCase();
    const row = plan > 0 || clientRow ? matchStockRow(m, stock, wo.clientId) : null;
    // Mijoz materiali omborda o'z kartasida (egasi shu mijoz) bo'lsa — oddiy oqimda yuradi
    const ownedHere = !!row?.ownerClientId && row.ownerClientId === wo.clientId;
    if (clientRow && !ownedHere) {
      if (name) clientSupplied.push(name);
      if (name || rawKey) outside.push({ sku: rawKey, name: name || rawKey, unit, plan, reason: "client" });
      continue;
    }
    if (!(plan > 0)) continue;
    if (row?.ownerClientId && !ownedHere) {
      outside.push({ sku: row.sku, name: row.name, unit, plan, reason: "foreign_client" });
      continue;
    }
    if (!row) {
      // Katalog = ombor qoldiqlari jadvali. "Add Material" bilan qo'lda yozilgan qatorga vaqtinchalik id beriladi.
      unmatched.push(name || key || "?");
      outside.push({ sku: rawKey, name: name || rawKey || "?", unit, plan, reason: "no_catalog" });
      continue;
    }
    const cur = bySku.get(row.sku);
    if (cur) {
      cur.plan += plan;
    } else {
      bySku.set(row.sku, {
        sku: row.sku,
        name: row.name,
        unit: m?.unit || row.unit || "sheets",
        category: m?.category || row.category,
        plan,
        preferredLocation: m?.warehouseLocation || undefined,
      });
    }
  }
  return { lines: [...bySku.values()], unmatched, clientSupplied, outside };
}

interface IssuedState {
  /** sku → lokatsiya → sexda turgan miqdor */
  netByLoc: Map<string, Map<string, number>>;
  issued: Map<string, number>;
  returned: Map<string, number>;
  docs: MaterialFlowDoc[];
}

async function loadIssued(exec: DbExec, companyId: string, docNo: string): Promise<IssuedState> {
  const rows = await exec
    .select()
    .from(warehouseMovements)
    .where(
      and(
        eq(warehouseMovements.companyId, companyId),
        eq(warehouseMovements.workOrderId, docNo),
        // Qoralamalar faqat hujjat sifatida ko'rinadi — miqdorlar yakunlanganlardan hisoblanadi
        inArray(warehouseMovements.status, ["Completed", "Pending", "In Transit"])
      )
    );
  const netByLoc = new Map<string, Map<string, number>>();
  const issued = new Map<string, number>();
  const returned = new Map<string, number>();
  const docs: MaterialFlowDoc[] = [];
  const bump = (sku: string, loc: string, d: number) => {
    const m = netByLoc.get(sku) || new Map<string, number>();
    m.set(loc, (m.get(loc) || 0) + d);
    netByLoc.set(sku, m);
  };
  for (const r of rows) {
    let type = "";
    let items: any[] = [];
    try {
      const meta = r.reason && r.reason.startsWith("{") ? JSON.parse(r.reason) : null;
      type = meta?.movementType || "";
      items = Array.isArray(meta?.items) ? meta.items : [];
    } catch {
      /* eski matnli sabab */
    }
    if (!type) type = r.movementNumber.startsWith("ISS-") ? "ProductionIssue" : r.movementNumber.startsWith("RET-") ? "ProductionReturn" : "";
    if (type !== "ProductionIssue" && type !== "ProductionReturn") continue;
    if (items.length === 0 && r.materialSku) {
      items = [{ sku: r.materialSku, quantity: r.quantity, receivedQty: r.receivedQty }];
    }
    const pending = r.status !== "Completed";
    let docQty = 0;
    for (const it of items) {
      const sku = String(it?.sku || "");
      if (!sku) continue;
      if (pending) {
        docQty += Number(it.quantity) || 0;
        continue;
      }
      if (type === "ProductionIssue") {
        const q = Number(it.quantity) || 0;
        issued.set(sku, (issued.get(sku) || 0) + q);
        bump(sku, r.fromLocationName, q);
        docQty += q;
      } else {
        const q = Number(it.receivedQty !== undefined && it.receivedQty !== "" ? it.receivedQty : it.quantity) || 0;
        returned.set(sku, (returned.get(sku) || 0) + q);
        bump(sku, r.toLocationName, -q);
        docQty += q;
      }
    }
    docs.push({
      number: r.movementNumber,
      type: type as MaterialFlowDoc["type"],
      date: (r.movementDate instanceof Date ? r.movementDate : new Date(r.movementDate as any)).toISOString(),
      quantity: round3(docQty),
      unit: r.unit,
      ...(pending ? { pending: true } : {}),
    });
  }
  docs.sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));
  return { netByLoc, issued, returned, docs };
}

/** Rezervni o'zgartirish (qatorni qulflab). Musbat delta bo'sh qoldiqdan oshsa, bor qadarini band qiladi. */
async function adjustReserved(exec: DbExec, companyId: string, locationName: string, sku: string, delta: number) {
  const [row] = await exec
    .select()
    .from(warehouseStockBalances)
    .where(
      and(
        eq(warehouseStockBalances.companyId, companyId),
        eq(warehouseStockBalances.locationName, locationName),
        eq(warehouseStockBalances.sku, sku)
      )
    )
    .for("update")
    .limit(1);
  if (!row) return 0;
  const stock = Number(row.stockLevel) || 0;
  const reserved = Number(row.reserved) || 0;
  const applied = delta > 0 ? Math.min(delta, Math.max(0, stock - reserved)) : Math.max(delta, -reserved);
  if (Math.abs(applied) < EPS) return 0;
  const nextReserved = round3(Math.max(0, reserved + applied));
  await exec
    .update(warehouseStockBalances)
    .set({
      reserved: nextReserved.toString(),
      available: Math.max(0, stock - nextReserved).toString(),
      updatedAt: new Date(),
    })
    .where(eq(warehouseStockBalances.id, row.id));
  return applied;
}

async function releaseAll(exec: DbExec, companyId: string, reservations: MaterialReservation[]) {
  for (const r of reservations) {
    await adjustReserved(exec, companyId, r.locationName, r.sku, -r.qty);
  }
}

function freeOf(stock: StockRow[], sku: string, loc: string) {
  const row = stock.find((s) => s.sku === sku && s.locationName === loc);
  return row ? Math.max(0, Number(row.stockLevel) - Number(row.reserved)) : 0;
}

/** Rezerv qaysi ombordan (Sexdan tashqari): avvalgi rezerv → BOM da ko'rsatilgan → bo'sh qoldig'i eng ko'p ombor */
function pickLocation(stock: StockRow[], line: PlanLine, previous?: string) {
  const rows = stock.filter((s) => s.sku === line.sku && !isShopLocation(s.locationName));
  if (previous && rows.some((r) => r.locationName === previous)) return previous;
  if (line.preferredLocation && rows.some((r) => r.locationName === line.preferredLocation)) return line.preferredLocation;
  const best = [...rows].sort(
    (a, b) => Number(b.stockLevel) - Number(b.reserved) - (Number(a.stockLevel) - Number(a.reserved))
  )[0];
  return best?.locationName || "";
}

function buildView(
  docNo: string,
  flow: MaterialFlowState,
  plan: ReturnType<typeof buildPlan>,
  issuedState: IssuedState,
  stock: StockRow[]
): MaterialFlowView {
  const skus = new Set<string>([
    ...plan.lines.map((l) => l.sku),
    ...flow.reservations.map((r) => r.sku),
    ...issuedState.issued.keys(),
  ]);
  const lines: MaterialFlowLine[] = [];
  for (const sku of skus) {
    const p = plan.lines.find((l) => l.sku === sku);
    const res = flow.reservations.filter((r) => r.sku === sku);
    const reserved = res.reduce((s, r) => s + r.qty, 0);
    const issued = issuedState.issued.get(sku) || 0;
    const returned = issuedState.returned.get(sku) || 0;
    const stockRow = stock.find((s) => s.sku === sku);
    const resLocs = [...new Set(res.map((r) => r.locationName))];
    const whLoc =
      resLocs.find((l) => !isShopLocation(l)) ||
      (p ? pickLocation(stock, p) : "") ||
      [...(issuedState.netByLoc.get(sku)?.keys() || [])].find((l) => !isShopLocation(l)) ||
      "";
    const locationName = resLocs.length > 0 ? resLocs.join(" + ") : whLoc;
    lines.push({
      sku,
      name: p?.name || res[0]?.name || stockRow?.name || sku,
      unit: p?.unit || res[0]?.unit || stockRow?.unit || "sheets",
      category: p?.category || stockRow?.category,
      plan: round3(p?.plan || 0),
      reserved: round3(reserved),
      issued: round3(issued),
      returned: round3(returned),
      net: round3(issued - returned),
      locationName,
      free: round3(whLoc ? freeOf(stock, sku, whLoc) : 0),
      shopFree: round3(freeOf(stock, sku, SHOP_LOCATION)),
    });
  }
  const anyIssued = lines.some((l) => l.issued > EPS);
  const status: MaterialFlowView["status"] = flow.closedAt
    ? "closed"
    : anyIssued
      ? "issued"
      : flow.reservations.length > 0
        ? "reserved"
        : "planned";
  return {
    docNo,
    status,
    reservedAt: flow.reservedAt,
    closedAt: flow.closedAt,
    closedBy: flow.closedBy,
    lines,
    docs: issuedState.docs,
    unmatched: plan.unmatched,
    clientSupplied: plan.clientSupplied,
    outside: plan.outside,
    substitutions: flow.substitutions || [],
  };
}

async function viewOf(exec: DbExec, companyId: string, docNoOrId: string) {
  const wo = await loadWorkOrder(exec, companyId, docNoOrId, false);
  const stock = await loadStock(exec, companyId);
  return buildView(wo.docNo, readFlow(wo), buildPlan(wo, stock), await loadIssued(exec, companyId, wo.docNo), stock);
}

function assertOpen(flow: MaterialFlowState, docNo: string) {
  if (flow.closedAt) throw new Error(`${docNo}: xomashyo sarfi allaqachon yakunlangan.`);
}

// ─── Ommaviy API ─────────────────────────────────────────────────────────────

export async function getWorkOrderMaterialFlow(docNoOrId: string, companyCode = "PRINTGOO") {
  const companyId = await getCompanyIdByCode(companyCode);
  return viewOf(db, companyId, docNoOrId);
}

/**
 * Rejadagi (BOM) materiallarni omborda band qilish. Qayta chaqirilsa, rezerv BOM ga moslab
 * qayta hisoblanadi: kerak = reja − sexga berilgan. Bo'sh qoldiq yetmasa, bor qadarini band qiladi.
 */
export async function reserveWorkOrderMaterials(docNoOrId: string, companyCode = "PRINTGOO") {
  const companyId = await getCompanyIdByCode(companyCode);
  const shortages: string[] = [];
  const docNo = await db.transaction(async (tx) => {
    const wo = await loadWorkOrder(tx, companyId, docNoOrId, true);
    const flow = readFlow(wo);
    assertOpen(flow, wo.docNo);

    await releaseAll(tx, companyId, flow.reservations);
    const stock = await loadStock(tx, companyId);
    const plan = buildPlan(wo, stock);
    const issuedState = await loadIssued(tx, companyId, wo.docNo);

    const next: MaterialReservation[] = [];
    for (const line of plan.lines) {
      const net = (issuedState.issued.get(line.sku) || 0) - (issuedState.returned.get(line.sku) || 0);
      const need = round3(Math.max(0, line.plan - net));
      if (need <= EPS) continue;
      // Avval sexda turgan materialdan, yetmagani ombordan
      const fromShop = round3(await adjustReserved(tx, companyId, SHOP_LOCATION, line.sku, need));
      if (fromShop > EPS) next.push({ sku: line.sku, name: line.name, unit: line.unit, locationName: SHOP_LOCATION, qty: fromShop });
      let got = fromShop;
      if (got + EPS < need) {
        const prev = flow.reservations.find((r) => r.sku === line.sku && !isShopLocation(r.locationName))?.locationName;
        const loc = pickLocation(stock, line, prev);
        const fromWh = loc ? round3(await adjustReserved(tx, companyId, loc, line.sku, round3(need - got))) : 0;
        if (fromWh > EPS) next.push({ sku: line.sku, name: line.name, unit: line.unit, locationName: loc, qty: fromWh });
        got = round3(got + fromWh);
      }
      if (got + EPS < need) shortages.push(`${line.name}: kerak ${fmtQty(need)}, band ${fmtQty(got)} ${line.unit}`);
    }

    const dims = { ...((wo.dimensions as any) || {}) };
    dims.materialFlow = {
      ...((dims.materialFlow as any) || {}),
      reservations: next,
      reservedAt: next.length > 0 ? new Date().toISOString() : undefined,
    };
    await writeDimensions(tx, wo.id, dims);
    return wo.docNo;
  });
  return { flow: await viewOf(db, companyId, docNo), shortages };
}

/** Buyurtma rezervini to'liq bo'shatish (bekor qilish, o'chirish). */
export async function releaseWorkOrderMaterials(docNoOrId: string, companyCode = "PRINTGOO", exec?: DbExec) {
  const companyId = await getCompanyIdByCode(companyCode);
  const run = async (tx: DbExec) => {
    const wo = await loadWorkOrder(tx, companyId, docNoOrId, true);
    const flow = readFlow(wo);
    if (flow.reservations.length === 0) return wo.docNo;
    await releaseAll(tx, companyId, flow.reservations);
    const dims = { ...((wo.dimensions as any) || {}) };
    dims.materialFlow = { ...((dims.materialFlow as any) || {}), reservations: [], reservedAt: undefined };
    await writeDimensions(tx, wo.id, dims);
    return wo.docNo;
  };
  const docNo = exec ? await run(exec) : await db.transaction((tx) => run(tx));
  return viewOf(exec ?? db, companyId, docNo);
}

interface IssueInput {
  /** Berilmasa — butun rezerv (rezerv bo'lmasa, reja − berilgan) */
  lines?: Array<{ sku: string; qty: number }>;
  operator?: string;
  pressMachine?: string;
}

interface IssueLine {
  sku: string;
  name: string;
  unit: string;
  /** Sexda yetmasa, shu ombordan ko'chiriladi (bo'sh bo'lsa — bo'sh qoldig'i eng ko'p ombor) */
  locationName: string;
  qty: number;
}

interface AutoTransfer {
  number: string;
  from: string;
  total: number;
  unit: string;
  workOrderNo: string;
}

/** Sexdagi bo'sh qoldiq (qatorni qulflab) */
async function shopFreeOf(tx: DbExec, companyId: string, sku: string) {
  const [row] = await tx
    .select()
    .from(warehouseStockBalances)
    .where(
      and(
        eq(warehouseStockBalances.companyId, companyId),
        eq(warehouseStockBalances.locationName, SHOP_LOCATION),
        eq(warehouseStockBalances.sku, sku)
      )
    )
    .for("update")
    .limit(1);
  return row ? Math.max(0, Number(row.stockLevel) - Number(row.reserved)) : 0;
}

/**
 * Buyurtmaga Sex qoldig'idan berish (bitta ISS hujjati). Avval shu buyurtmaning rezervi (qaysi
 * lokatsiyada bo'lsa ham) yechiladi; Sexda yetmagan qism ombordan avtomatik ko'chiriladi.
 */
async function issueLines(
  tx: DbExec,
  companyId: string,
  companyCode: string,
  wo: { docNo: string; productName: string; pressMachine: string | null },
  flow: MaterialFlowState,
  lines: IssueLine[],
  input: { operator?: string; pressMachine?: string; note: string }
) {
  const group = lines.filter((l) => l.qty > EPS);
  const numbers: string[] = [];
  const autoTransfers: AutoTransfer[] = [];
  if (group.length === 0) return { numbers, autoTransfers };

  // 1. O'z rezervimizni bo'shatamiz (Sexdagisidan boshlab) — aks holda bo'sh qoldiq tekshiruvi unga uriladi
  for (const l of group) {
    let left = l.qty;
    const mine = flow.reservations
      .filter((r) => r.sku === l.sku)
      .sort((a, b) => Number(isShopLocation(b.locationName)) - Number(isShopLocation(a.locationName)));
    for (const res of mine) {
      if (left <= EPS) break;
      const take = round3(Math.min(res.qty, left));
      await adjustReserved(tx, companyId, res.locationName, l.sku, -take);
      res.qty = round3(res.qty - take);
      left = round3(left - take);
    }
  }
  flow.reservations = flow.reservations.filter((r) => r.qty > EPS);

  // 2. Sexda yetmagan qismi ombordan Sexga ko'chiriladi
  const stock = await loadStock(tx, companyId);
  const transfers = new Map<string, IssueLine[]>();
  for (const l of group) {
    const short = round3(l.qty - (await shopFreeOf(tx, companyId, l.sku)));
    if (short <= EPS) continue;
    const sources = stock
      .filter((s) => s.sku === l.sku && !isShopLocation(s.locationName))
      .map((s) => ({ loc: s.locationName, free: Math.max(0, Number(s.stockLevel) - Number(s.reserved)) }))
      .sort((a, b) => Number(b.loc === l.locationName) - Number(a.loc === l.locationName) || b.free - a.free);
    let left = short;
    for (const src of sources) {
      if (left <= EPS) break;
      const take = round3(Math.min(left, src.free));
      if (take <= EPS) continue;
      transfers.set(src.loc, [...(transfers.get(src.loc) || []), { ...l, locationName: src.loc, qty: take }]);
      left = round3(left - take);
    }
    if (left > EPS) {
      throw new Error(
        `${l.name}: kerak ${fmtQty(l.qty)} ${l.unit}, sex va omborda bo'sh qoldiq ${fmtQty(round3(l.qty - left))}.`
      );
    }
  }
  for (const [loc, items] of transfers) {
    const total = round3(items.reduce((s, l) => s + l.qty, 0));
    const rec = await upsertWarehouseMovement(
      {
        movementNumber: "",
        movementType: "Transfer",
        status: "Completed",
        date: new Date().toISOString().slice(0, 10),
        from: loc,
        to: SHOP_LOCATION,
        operator: input.operator || "",
        quantity: total,
        receivedQty: total,
        unit: items[0].unit,
        material: items.map((l) => l.name).join(", "),
        reason: `Avto ko'chirish: sexda yetmadi — ${wo.docNo} (${wo.productName})`,
        items: items.map((l, i) => ({
          id: `line-${i + 1}`,
          sku: l.sku,
          name: l.name,
          quantity: l.qty,
          receivedQty: l.qty,
          unit: l.unit,
        })),
      },
      companyCode,
      { tx, keepReservations: true }
    );
    autoTransfers.push({ number: rec.movementNumber, from: loc, total, unit: items[0].unit, workOrderNo: wo.docNo });
  }

  // 3. Sexdan buyurtmaga
  const total = group.reduce((s, l) => s + l.qty, 0);
  const press = input.pressMachine || wo.pressMachine || "Pechat";
  const rec = await upsertWarehouseMovement(
    {
      movementNumber: "",
      movementType: "ProductionIssue",
      status: "Completed",
      date: new Date().toISOString().slice(0, 10),
      from: SHOP_LOCATION,
      to: press,
      pressMachine: press,
      operator: input.operator || "",
      workOrderId: wo.docNo,
      quantity: total,
      receivedQty: total,
      unit: group[0].unit,
      material: group.map((l) => l.name).join(", "),
      reason: `${input.note} — ${wo.docNo} (${wo.productName})`,
      items: group.map((l, i) => ({
        id: `line-${i + 1}`,
        sku: l.sku,
        name: l.name,
        quantity: round3(l.qty),
        receivedQty: round3(l.qty),
        unit: l.unit,
      })),
    },
    companyCode,
    // Rezerv yuqorida yechildi; buyurtma o'lchamlari tranzaksiya oxirida yoziladi
    { tx, reservationHandled: true }
  );
  numbers.push(...autoTransfers.map((t) => t.number), rec.movementNumber);
  return { numbers, autoTransfers };
}

/** Omborchiga: sexda yetmagan material hujjatsiz olib ketilgan bo'lishi mumkin — tekshirish uchun */
async function notifyAutoTransfers(list: AutoTransfer[], companyCode: string) {
  for (const t of list) {
    try {
      await emitNotification(
        {
          dedupKey: `shop-auto-transfer:${t.number}`,
          severity: "warning",
          category: "warehouse",
          eventType: "shop_transfer:auto",
          entityCode: t.number,
          title: `Avto ko'chirish: ${t.number}`,
          description: `${t.workOrderNo}: sexda yetmagan ${fmtQty(t.total)} ${t.unit} "${t.from}" omboridan sexga ko'chirildi. Tekshiring.`,
          link: { module: "warehouse", subModule: "movements" },
        },
        companyCode
      );
    } catch {
      /* hujjat ombor harakatlari ro'yxatida ko'rinadi */
    }
  }
}

export async function issueWorkOrderMaterials(docNoOrId: string, companyCode = "PRINTGOO", input: IssueInput = {}) {
  const companyId = await getCompanyIdByCode(companyCode);
  const result = await db.transaction(async (tx) => {
    const wo = await loadWorkOrder(tx, companyId, docNoOrId, true);
    const flow = readFlow(wo);
    assertOpen(flow, wo.docNo);
    const stock = await loadStock(tx, companyId);
    const plan = buildPlan(wo, stock);
    const issuedState = await loadIssued(tx, companyId, wo.docNo);

    const describe = (sku: string) => {
      const p = plan.lines.find((l) => l.sku === sku);
      const r = flow.reservations.find((x) => x.sku === sku);
      const s = stock.find((x) => x.sku === sku);
      if (!p && !r && !s) throw new Error(`${sku}: material katalogda topilmadi.`);
      return {
        name: p?.name || r?.name || s!.name,
        unit: p?.unit || r?.unit || s!.unit,
        locationName: r?.locationName || (p ? pickLocation(stock, p) : s!.locationName),
      };
    };

    let lines: IssueLine[];
    if (input.lines && input.lines.length > 0) {
      lines = input.lines
        .map((l) => ({ sku: String(l.sku), qty: round3(Number(l.qty) || 0) }))
        .filter((l) => l.qty > EPS)
        .map((l) => ({ ...l, ...describe(l.sku) }));
    } else if (flow.reservations.length > 0) {
      const bySku = new Map<string, IssueLine>();
      for (const r of flow.reservations) {
        const cur = bySku.get(r.sku);
        if (cur) cur.qty = round3(cur.qty + r.qty);
        else bySku.set(r.sku, { ...r, locationName: isShopLocation(r.locationName) ? "" : r.locationName });
      }
      lines = [...bySku.values()];
    } else {
      lines = plan.lines
        .map((p) => {
          const net = (issuedState.issued.get(p.sku) || 0) - (issuedState.returned.get(p.sku) || 0);
          return { sku: p.sku, name: p.name, unit: p.unit, locationName: pickLocation(stock, p), qty: round3(Math.max(0, p.plan - net)) };
        })
        .filter((l) => l.qty > EPS);
    }
    if (lines.length === 0) throw new Error("Sexga beriladigan material yo'q: reja to'liq berilgan yoki BOM bo'sh.");

    const { numbers, autoTransfers } = await issueLines(tx, companyId, companyCode, wo, flow, lines, {
      operator: input.operator,
      pressMachine: input.pressMachine,
      note: "Buyurtmaga berish",
    });

    const dims = { ...((wo.dimensions as any) || {}) };
    dims.materialFlow = { ...((dims.materialFlow as any) || {}), reservations: flow.reservations };
    await writeDimensions(tx, wo.id, dims);
    return { docNo: wo.docNo, numbers, autoTransfers };
  });
  await notifyAutoTransfers(result.autoTransfers, companyCode);
  return { flow: await viewOf(db, companyId, result.docNo), documents: result.numbers };
}

interface CloseInput {
  /** Har SKU bo'yicha haqiqiy sarf (chiqindi bilan). Berilmagan SKU — sexda turgani to'liq sarflangan. */
  lines?: Array<{ sku: string; actualQty: number }>;
  /** Rejadagi material o'rniga boshqasi ishlatildi: `toSku` sarfi `qty` ga oshadi, sababi yoziladi */
  substitutions?: Array<{ fromSku: string; toSku: string; qty: number; reason?: string }>;
  operator?: string;
  pressMachine?: string;
}

export interface MaterialSubstitution {
  fromSku: string;
  fromName: string;
  toSku: string;
  toName: string;
  qty: number;
  unit: string;
  reason: string;
  at: string;
  by?: string;
}

/**
 * Sarfni yakunlash: sexda ortgani omborga qaytadi (RET), yetmagani qo'shimcha beriladi (ISS),
 * qolgan rezerv bo'shatiladi va BOM dagi haqiqiy sarf yangilanadi.
 */
export async function closeWorkOrderMaterials(
  docNoOrId: string,
  companyCode = "PRINTGOO",
  input: CloseInput = {},
  actor?: Actor
) {
  const companyId = await getCompanyIdByCode(companyCode);
  const result = await db.transaction(async (tx) => {
    const wo = await loadWorkOrder(tx, companyId, docNoOrId, true);
    const flow = readFlow(wo);
    assertOpen(flow, wo.docNo);
    const stock = await loadStock(tx, companyId);
    const plan = buildPlan(wo, stock);
    const issuedState = await loadIssued(tx, companyId, wo.docNo);

    const actualBySku = new Map<string, number>();
    for (const l of input.lines || []) {
      const q = Number(l.actualQty);
      if (!Number.isFinite(q) || q < 0) throw new Error(`${l.sku}: haqiqiy sarf noto'g'ri.`);
      actualBySku.set(String(l.sku), round3(q));
    }

    const substitutions: MaterialSubstitution[] = [];
    for (const sub of input.substitutions || []) {
      const fromSku = String(sub.fromSku || "");
      const toSku = String(sub.toSku || "");
      const q = round3(Number(sub.qty) || 0);
      if (!toSku || !(q > EPS)) continue;
      if (toSku === fromSku) throw new Error("Almashtirishda boshqa material tanlang.");
      const toRow = stock.find((x) => x.sku === toSku);
      if (!toRow) throw new Error(`${toSku}: almashtiriladigan material katalogda topilmadi.`);
      const fromName = plan.lines.find((l) => l.sku === fromSku)?.name || stock.find((x) => x.sku === fromSku)?.name || fromSku;
      const reason = String(sub.reason || "").trim();
      if (!reason) throw new Error(`${toRow.name}: almashtirish sababini yozing.`);
      actualBySku.set(toSku, round3((actualBySku.get(toSku) || 0) + q));
      substitutions.push({
        fromSku,
        fromName,
        toSku,
        toName: toRow.name,
        qty: q,
        unit: toRow.unit || "sheets",
        reason,
        at: new Date().toISOString(),
        by: actor?.name || input.operator || undefined,
      });
    }

    const skus = new Set<string>([...plan.lines.map((l) => l.sku), ...issuedState.issued.keys(), ...actualBySku.keys()]);
    const extra: IssueLine[] = [];
    const returns = new Map<string, Array<{ sku: string; name: string; unit: string; qty: number }>>();
    const consumed = new Map<string, number>();

    for (const sku of skus) {
      const net = round3((issuedState.issued.get(sku) || 0) - (issuedState.returned.get(sku) || 0));
      const actual = actualBySku.has(sku) ? actualBySku.get(sku)! : Math.max(0, net);
      consumed.set(sku, actual);
      const p = plan.lines.find((l) => l.sku === sku);
      const s = stock.find((x) => x.sku === sku);
      const name = p?.name || s?.name || sku;
      const unit = p?.unit || s?.unit || "sheets";
      const diff = round3(actual - net);
      if (diff > EPS) {
        const res = flow.reservations.find((r) => r.sku === sku && !isShopLocation(r.locationName));
        const loc = res?.locationName || (p ? pickLocation(stock, p) : "");
        extra.push({ sku, name, unit, locationName: loc, qty: diff });
      } else if (diff < -EPS) {
        // Ortgan material berilgan joyga qaytadi: Sexdan berilgani — Sexga (eng ko'p berilganidan boshlab)
        let left = -diff;
        const locs = [...(issuedState.netByLoc.get(sku) || new Map()).entries()].filter(([, q]) => q > EPS).sort((a, b) => b[1] - a[1]);
        for (const [loc, q] of locs) {
          if (left <= EPS) break;
          const take = round3(Math.min(left, q));
          returns.set(loc, [...(returns.get(loc) || []), { sku, name, unit, qty: take }]);
          left = round3(left - take);
        }
      }
    }

    const numbers: string[] = [];
    let autoTransfers: AutoTransfer[] = [];
    if (extra.length > 0) {
      const issued = await issueLines(tx, companyId, companyCode, wo, flow, extra, {
        operator: input.operator,
        pressMachine: input.pressMachine,
        note: "Qo'shimcha sarf",
      });
      numbers.push(...issued.numbers);
      autoTransfers = issued.autoTransfers;
    }
    // Sexga qaytgan material shu zahoti Sex qoldig'iga o'tadi (jismonan joyidan siljimaydi).
    // Omborga (eski tartibda ombordan berilgan) qaytish qoralama (Pending): omborchi qabul qilib tasdiqlaydi.
    const pendingReturns: Array<{ number: string; location: string; total: number; unit: string }> = [];
    for (const [loc, group] of returns) {
      const total = group.reduce((s, l) => s + l.qty, 0);
      const press = input.pressMachine || wo.pressMachine || "Pechat";
      const toShop = isShopLocation(loc);
      const rec = await upsertWarehouseMovement(
        {
          movementNumber: "",
          movementType: "ProductionReturn",
          status: toShop ? "Completed" : "Pending",
          date: new Date().toISOString().slice(0, 10),
          from: press,
          to: loc,
          pressMachine: press,
          operator: input.operator || "",
          workOrderId: wo.docNo,
          quantity: total,
          receivedQty: total,
          unit: group[0].unit,
          material: group.map((l) => l.name).join(", "),
          reason: `${toShop ? "Sex qoldig'iga qaytarish" : "Sexdan qaytarish"} (ortgan material) — ${wo.docNo} (${wo.productName})`,
          items: group.map((l, i) => ({
            id: `line-${i + 1}`,
            sku: l.sku,
            name: l.name,
            quantity: l.qty,
            receivedQty: l.qty,
            unit: l.unit,
          })),
        },
        companyCode,
        { tx }
      );
      numbers.push(rec.movementNumber);
      if (!toShop) pendingReturns.push({ number: rec.movementNumber, location: loc, total: round3(total), unit: group[0].unit });
    }

    await releaseAll(tx, companyId, flow.reservations);

    // BOM dagi haqiqiy sarfni SKU bo'yicha reja ulushiga qarab taqsimlash (tannarx shu qatorlardan olinadi)
    const dims = { ...((wo.dimensions as any) || {}) };
    const materials: any[] = Array.isArray(dims.materials) ? dims.materials : [];
    const rowsBySku = new Map<string, number[]>();
    materials.forEach((m, idx) => {
      const row = matchStockRow(m, stock, wo.clientId);
      if (row && consumed.has(row.sku)) rowsBySku.set(row.sku, [...(rowsBySku.get(row.sku) || []), idx]);
    });
    const nextMaterials = materials.map((m) => ({ ...m }));
    for (const [sku, idxs] of rowsBySku) {
      const total = consumed.get(sku) || 0;
      const planSum = idxs.reduce((s, i) => s + (Number(materials[i].planQty) || Number(materials[i].qty) || 0), 0);
      let left = total;
      idxs.forEach((i, k) => {
        const p = Number(materials[i].planQty) || Number(materials[i].qty) || 0;
        const share = k === idxs.length - 1 ? left : round3(planSum > 0 ? (total * p) / planSum : total / idxs.length);
        left = round3(left - share);
        const unitPrice = Number(nextMaterials[i].unitPrice) || 0;
        nextMaterials[i].actualQty = share;
        nextMaterials[i].qty = share;
        nextMaterials[i].wasteQty = round3(Math.max(0, share - p));
        if (unitPrice > 0) nextMaterials[i].totalPrice = round3(share * unitPrice);
      });
    }

    // Almashtirilgan material BOM da bo'lmasa — yangi qator (narx almashtirilgan qatordan, ombor narxlari nisbatida)
    for (const sub of substitutions) {
      if (rowsBySku.has(sub.toSku)) continue;
      const fromIdx = rowsBySku.get(sub.fromSku)?.[0];
      const fromRow = fromIdx !== undefined ? nextMaterials[fromIdx] : null;
      const priceOf = (sku: string) => Number(stock.find((x) => x.sku === sku && Number(x.unitPriceUsd) > 0)?.unitPriceUsd) || 0;
      const ratio = priceOf(sub.fromSku) > 0 && priceOf(sub.toSku) > 0 ? priceOf(sub.toSku) / priceOf(sub.fromSku) : 1;
      const unitPrice = round3((Number(fromRow?.unitPrice) || 0) * ratio);
      const toRow = stock.find((x) => x.sku === sub.toSku);
      const total = consumed.get(sub.toSku) || sub.qty;
      nextMaterials.push({
        id: `sub-${sub.toSku}-${Date.now()}`,
        sku: sub.toSku,
        name: sub.toName,
        spec: "",
        category: toRow?.category || fromRow?.category,
        sheetFormat: toRow?.sheetFormat || undefined,
        grammage: toRow?.grammage || undefined,
        planQty: 0,
        actualQty: total,
        qty: total,
        wasteQty: 0,
        unit: sub.unit,
        unitPrice,
        totalPrice: round3(unitPrice * total),
        ...(fromRow?.originalCurrency ? { originalCurrency: fromRow.originalCurrency } : {}),
        supplier: fromRow?.supplier || "",
        availability: "In Stock",
        warehouseLocation: SHOP_LOCATION,
        substitutedFor: sub.fromSku,
        notes: `Almashtirish: ${sub.fromName} o'rniga — ${sub.reason}`,
      });
      rowsBySku.set(sub.toSku, [nextMaterials.length - 1]);
    }

    const firstIssue = issuedState.docs.find((d) => d.type === "ProductionIssue" && !d.pending)?.number || numbers.find((n) => n.startsWith("ISS-"));
    dims.materials = nextMaterials;
    dims.materialsConsumed = true;
    dims.materialsConsumedAt = new Date().toISOString();
    if (firstIssue) dims.materialIssueDocNo = firstIssue;
    const prevSubs = Array.isArray((dims.materialFlow as any)?.substitutions) ? (dims.materialFlow as any).substitutions : [];
    dims.materialFlow = {
      ...((dims.materialFlow as any) || {}),
      reservations: [],
      ...(substitutions.length > 0 ? { substitutions: [...prevSubs, ...substitutions] } : {}),
      closedAt: new Date().toISOString(),
      closedBy: actor?.name || input.operator || undefined,
    };
    await writeDimensions(tx, wo.id, dims);
    return { docNo: wo.docNo, numbers, materials: nextMaterials, materialIssueDocNo: firstIssue, pendingReturns, autoTransfers };
  });
  await notifyAutoTransfers(result.autoTransfers, companyCode);

  for (const r of result.pendingReturns) {
    try {
      await emitNotification(
        {
          dedupKey: `production-return-pending:${r.number}`,
          severity: "warning",
          category: "warehouse",
          eventType: "production_return:pending",
          entityCode: r.number,
          title: `Qaytarishni qabul qiling: ${r.number}`,
          description: `${result.docNo}: sexdan ${fmtQty(r.total)} ${r.unit} ortgan material "${r.location}" omboriga qaytariladi.`,
          link: { module: "warehouse", subModule: "production-issue" },
        },
        companyCode
      );
    } catch {
      /* bildirishnoma yetmasa ham hujjat ro'yxatda va menyu hisoblagichida ko'rinadi */
    }
  }

  return {
    flow: await viewOf(db, companyId, result.docNo),
    documents: result.numbers,
    materials: result.materials,
    materialIssueDocNo: result.materialIssueDocNo,
  };
}

// ─── Bosqichga bog'langan avtomatik amallar ──────────────────────────────────

async function companyCodeOf(companyId: string) {
  const [c] = await db.select({ code: companies.code }).from(companies).where(eq(companies.id, companyId)).limit(1);
  return c?.code || "PRINTGOO";
}

/**
 * Smena jurnalidagi bosqich o'zgarishi: ish boshlanganda reja Sex qoldig'idan buyurtmaga beriladi,
 * ish tugaganda sarf yakunlanmagan bo'lsa — eslatma. Xatolar ishni to'xtatmaydi, xabar sifatida chiqadi.
 */
export async function onWorkOrderStageChange(workOrderId: string, prevStage: string | null, nextStage: string) {
  const started = (s: string | null) => s === "In Production" || s === "Completed";
  if (!started(nextStage)) return;
  const [wo] = await db.select().from(workOrders).where(eq(workOrders.id, workOrderId)).limit(1);
  if (!wo || wo.status === "Cancelled" || wo.status === "Draft") return;
  const flow = readFlow(wo);
  if (flow.closedAt) return;
  const companyCode = await companyCodeOf(wo.companyId);

  if (!started(prevStage)) {
    const stock = await loadStock(db, wo.companyId);
    const plan = buildPlan(wo, stock);
    const issuedState = await loadIssued(db, wo.companyId, wo.docNo);
    const nothingIssued = issuedState.issued.size === 0;
    if (plan.lines.length > 0 && nothingIssued) {
      try {
        await issueWorkOrderMaterials(wo.id, companyCode, { operator: "Avto" });
      } catch (e) {
        await emitNotification(
          {
            dedupKey: `wo-material-issue-failed:${wo.docNo}`,
            severity: "warning",
            category: "warehouse",
            eventType: "shop_issue:failed",
            entityCode: wo.docNo,
            title: `Xomashyo berilmadi: ${wo.docNo}`,
            description: e instanceof Error ? e.message : String(e),
            link: { module: "production", subModule: "work-orders" },
          },
          companyCode
        ).catch(() => null);
      }
    }
  }

  if (nextStage === "Completed") {
    await emitNotification(
      {
        dedupKey: `wo-material-close:${wo.docNo}`,
        severity: "info",
        category: "production",
        eventType: "shop_issue:close_pending",
        entityCode: wo.docNo,
        title: `Sarfni yakunlang: ${wo.docNo}`,
        description: `${wo.productName}: ish tugadi, xomashyoning haqiqiy sarfi kiritilmagan.`,
        link: { module: "production", subModule: "work-orders" },
      },
      companyCode
    ).catch(() => null);
  }
}

// ─── Sex ko'rinishi ──────────────────────────────────────────────────────────

export interface ShopFloorJob {
  docNo: string;
  productName: string;
  customerName: string;
  stage: string;
  qty: number;
}

export interface ShopFloorLine {
  sku: string;
  name: string;
  category: string;
  sheetFormat: string;
  unit: string;
  ownerClientName: string;
  /** Sexdagi qoldiq */
  stock: number;
  /** Buyurtmalar uchun band */
  reserved: number;
  /** Hech kimga band qilinmagan */
  free: number;
  unitPriceUsd: number;
  /** Shu materialni Sexda band qilgan buyurtmalar */
  reservedBy: ShopFloorJob[];
  /** Sexdan berilgan, sarfi hali yakunlanmagan buyurtmalar (material dastgohda / ishda) */
  inWork: ShopFloorJob[];
  inWorkQty: number;
  /** Ombordagi bo'sh qoldiq — sexga yana olib kelish mumkin bo'lgani */
  warehouseFree: number;
}

/**
 * Sex bo'limi: Sexdagi har material bo'yicha qoldiq, band, bo'sh va qaysi buyurtmalar uchun turgani.
 * Band — `materialFlow.reservations` (lokatsiya = Sex); ishda — Sexdan berilgan va hali yopilmagan buyurtmalar.
 */
export async function getShopFloorView(companyCode = "PRINTGOO"): Promise<{ lines: ShopFloorLine[] }> {
  const companyId = await getCompanyIdByCode(companyCode);
  const stock = await loadStock(db, companyId);
  const shopRows = stock.filter((s) => isShopLocation(s.locationName));

  // Sexda band qilgan buyurtmalar
  const reservingOrders = await db
    .select({
      docNo: workOrders.docNo,
      productName: workOrders.productName,
      customerName: workOrders.customerName,
      stage: workOrders.stage,
      dimensions: workOrders.dimensions,
    })
    .from(workOrders)
    .where(
      and(
        eq(workOrders.companyId, companyId),
        sql`${workOrders.dimensions}->'materialFlow'->'reservations' @> ${JSON.stringify([{ locationName: SHOP_LOCATION }])}::jsonb`
      )
    );

  // Sexdan berilgan / Sexga qaytgan hujjatlar (buyurtmaga bog'langan)
  const moves = await db
    .select()
    .from(warehouseMovements)
    .where(
      and(
        eq(warehouseMovements.companyId, companyId),
        eq(warehouseMovements.status, "Completed"),
        sql`${warehouseMovements.workOrderId} is not null`,
        sql`(${warehouseMovements.fromLocationName} = ${SHOP_LOCATION} or ${warehouseMovements.toLocationName} = ${SHOP_LOCATION})`
      )
    );
  const netByWo = new Map<string, Map<string, number>>();
  for (const m of moves) {
    let type = "";
    let items: any[] = [];
    try {
      const meta = m.reason && m.reason.startsWith("{") ? JSON.parse(m.reason) : null;
      type = meta?.movementType || "";
      items = Array.isArray(meta?.items) ? meta.items : [];
    } catch {
      /* eski matnli sabab */
    }
    const sign =
      type === "ProductionIssue" && isShopLocation(m.fromLocationName)
        ? 1
        : type === "ProductionReturn" && isShopLocation(m.toLocationName)
          ? -1
          : 0;
    if (!sign || !m.workOrderId) continue;
    const bySku = netByWo.get(m.workOrderId) || new Map<string, number>();
    for (const it of items) {
      const sku = String(it?.sku || "");
      if (!sku) continue;
      const q = Number(sign < 0 && it.receivedQty !== undefined && it.receivedQty !== "" ? it.receivedQty : it.quantity) || 0;
      bySku.set(sku, (bySku.get(sku) || 0) + sign * q);
    }
    netByWo.set(m.workOrderId, bySku);
  }
  const workingOrders = netByWo.size
    ? await db
        .select({
          docNo: workOrders.docNo,
          productName: workOrders.productName,
          customerName: workOrders.customerName,
          stage: workOrders.stage,
          status: workOrders.status,
          dimensions: workOrders.dimensions,
        })
        .from(workOrders)
        .where(and(eq(workOrders.companyId, companyId), inArray(workOrders.docNo, [...netByWo.keys()])))
    : [];

  const lines = new Map<string, ShopFloorLine>();
  const lineOf = (sku: string) => {
    let l = lines.get(sku);
    if (l) return l;
    const row = shopRows.find((s) => s.sku === sku) || stock.find((s) => s.sku === sku);
    l = {
      sku,
      name: row?.name || sku,
      category: row?.category || "",
      sheetFormat: row?.sheetFormat || "",
      unit: row?.unit || "sheets",
      ownerClientName: row?.ownerClientName || "",
      stock: 0,
      reserved: 0,
      free: 0,
      unitPriceUsd: Number(row?.unitPriceUsd) || 0,
      reservedBy: [],
      inWork: [],
      inWorkQty: 0,
      warehouseFree: round3(
        stock
          .filter((s) => s.sku === sku && !isShopLocation(s.locationName))
          .reduce((sum, s) => sum + Math.max(0, Number(s.stockLevel) - Number(s.reserved)), 0)
      ),
    };
    lines.set(sku, l);
    return l;
  };

  for (const r of shopRows) {
    const l = lineOf(r.sku);
    l.stock = round3(Number(r.stockLevel) || 0);
    l.reserved = round3(Number(r.reserved) || 0);
    l.free = round3(Math.max(0, l.stock - l.reserved));
  }
  for (const wo of reservingOrders) {
    const flow = readFlow(wo);
    for (const r of flow.reservations) {
      if (!isShopLocation(r.locationName)) continue;
      lineOf(r.sku).reservedBy.push({
        docNo: wo.docNo,
        productName: wo.productName,
        customerName: wo.customerName,
        stage: wo.stage,
        qty: round3(r.qty),
      });
    }
  }
  for (const wo of workingOrders) {
    if (wo.status === "Cancelled" || readFlow(wo).closedAt) continue;
    for (const [sku, q] of netByWo.get(wo.docNo) || []) {
      if (q <= EPS) continue;
      const l = lineOf(sku);
      l.inWork.push({ docNo: wo.docNo, productName: wo.productName, customerName: wo.customerName, stage: wo.stage, qty: round3(q) });
      l.inWorkQty = round3(l.inWorkQty + q);
    }
  }

  const sorted = [...lines.values()]
    .filter((l) => l.stock > EPS || l.reservedBy.length > 0 || l.inWork.length > 0)
    .map((l) => ({
      ...l,
      reservedBy: l.reservedBy.sort((a, b) => a.docNo.localeCompare(b.docNo)),
      inWork: l.inWork.sort((a, b) => a.docNo.localeCompare(b.docNo)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { lines: sorted };
}
