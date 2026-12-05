// Ish buyrug'i uchun boshlang'ich jihoz (qolip/klishe) ro'yxati. "use client" siz: server ham ishlatadi.
import type { SupplierOrderToolingSpec } from "@/db/schema/crm";
import {
  orderSideInks,
  type ToolingCategory,
  type ToolingSide,
  type WorkOrderFormData,
  type WorkOrderToolingItem,
} from "./types";

/** Delivery cost that counts toward the item's landed cost (zero when it is included in the price). */
export function toolingDeliveryCost(item: Pick<WorkOrderToolingItem, "deliveryMethod" | "deliveryCost">): number {
  if (!item.deliveryMethod || item.deliveryMethod === "included") return 0;
  return Number(item.deliveryCost) || 0;
}

/** Landed cost of a tooling item: purchase price (fact over plan) plus delivery. */
export function toolingItemTotalCost(
  item: Pick<WorkOrderToolingItem, "actualCost" | "estimatedCost" | "deliveryMethod" | "deliveryCost">
): number {
  const base = Number(item.actualCost !== undefined ? item.actualCost : item.estimatedCost || 0) || 0;
  return base + toolingDeliveryCost(item);
}

/** The supplier-order fields needed to tie an order (and its delivery) to a work-order tooling item. */
export interface ToolingOrderLink {
  /** Set on orders placed for one item; older orders are matched by PO number, name or kind. */
  toolingItemId?: string | null;
  orderNo?: string;
  orderType?: string;
  title?: string;
  status?: string;
  supplierId?: string;
  supplierName?: string;
  deliveryMethod?: WorkOrderToolingItem["deliveryMethod"];
  deliveryCost?: number;
  /** Order total and its currency: the item's purchase fact when the currency matches the item's */
  amount?: number;
  currency?: string;
}

const SIDE_NAME: Record<ToolingSide, string> = { front: "Oldi", back: "Orqa", set: "Komplekt" };

const KIND_NAME: Record<ToolingCategory, string> = {
  ctp_plates: "CTP",
  die_cutting: "Shtamp",
  foil_cliche: "Folga klishe",
  emboss_cliche: "Kongrev klishe",
  varnish_plate: "Lak trafareti",
  flexo_polymer: "Flexo klishe",
};

/** Plates and polymers are made per print side; other tooling is one piece. */
export const isSidedTooling = (category?: ToolingCategory) =>
  category === "ctp_plates" || category === "flexo_polymer";

/** What item names start with: the saved order number, else the product name of a draft. */
export function toolingOrderLabel(docNo: string | undefined, product: string | undefined): string {
  const isDraft = !docNo || docNo.startsWith("draft-") || docNo.startsWith("temp-");
  return (isDraft ? product : docNo)?.trim() || "";
}

type AutoItem = Pick<WorkOrderToolingItem, "category" | "side" | "phase" | "isRemake">;

/** Item name built from its kind, side and phase, e.g. "WOOF-26-0013 CTP Oldi Namuna". */
export function toolingAutoName(item: AutoItem, label: string): string {
  return [
    label,
    KIND_NAME[item.category] || "",
    isSidedTooling(item.category) && item.side ? SIDE_NAME[item.side] : "",
    item.phase === "sample" ? "Namuna" : "",
    item.isRemake ? "qayta" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

type SpecForm = Partial<
  Pick<
    WorkOrderFormData,
    | "department"
    | "width"
    | "height"
    | "dimensionUnit"
    | "shapeType"
    | "pressSheetW"
    | "pressSheetH"
    | "colorsConfig"
    | "frontColors"
    | "backColors"
    | "spotColorItems"
    | "flexoWebWidth"
    | "flexoCylinderTeeth"
    | "flexoPlateThickness"
    | "flexoColors"
    | "flexoLanes"
    | "termoCornerRadius"
    | "termoDieRows"
  >
>;

const positiveNum = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Product size in mm (orders may keep it in cm). */
function productSizeMm(f: SpecForm): { w: number | null; h: number | null } {
  const k = (f.dimensionUnit || "mm").toLowerCase() === "cm" ? 10 : 1;
  const w = positiveNum(f.width);
  const h = positiveNum(f.height);
  return { w: w ? w * k : null, h: h ? h * k : null };
}

/** Inks on the front and back: ticked channels and Pantones, else the "4+0" formula. */
function orderInks(f: SpecForm): { front: number; back: number } {
  let front = orderSideInks("front", f.frontColors, f.spotColorItems);
  let back = orderSideInks("back", f.backColors, f.spotColorItems);
  const legacy = (f.colorsConfig || "").match(/(\d+)\s*\+\s*(\d+)/);
  if (front + back === 0 && legacy) {
    front = Number(legacy[1]);
    back = Number(legacy[2]);
  }
  return { front, back };
}

const fmt = (n: number) => String(Math.round(n * 10) / 10);

/** Die / cliche kind and sizes from the order, for the supplier order; undefined for plates. */
export function toolingAutoDieSpec(
  item: Pick<WorkOrderToolingItem, "category">,
  f: SpecForm
): SupplierOrderToolingSpec | undefined {
  if (item.category === "foil_cliche") return { dieType: "hot_stamp" };
  if (item.category === "emboss_cliche") return { dieType: "embossing" };
  if (item.category !== "die_cutting") return undefined;
  const { w, h } = productSizeMm(f);
  const radius = positiveNum(f.termoCornerRadius);
  const rotary = f.department === "Flexo";
  const shape: SupplierOrderToolingSpec["shape"] =
    radius ? "rounded_rect" : f.shapeType === "circle" || f.shapeType === "oval" ? f.shapeType : f.shapeType === "rectangle" || !f.shapeType ? "rectangle" : "custom";
  return {
    dieType: rotary ? "rotary_magnetic" : "flatbed",
    shape,
    widthMm: w,
    heightMm: h,
    cornerRadiusMm: radius,
    acrossCount: positiveNum(f.flexoLanes),
    aroundCount: positiveNum(f.termoDieRows),
    cylinderTeeth: rotary ? positiveNum(f.flexoCylinderTeeth) : null,
  };
}

/** One-line spec from the order: format, inks, die size and count, material. */
export function toolingAutoSpec(item: Pick<WorkOrderToolingItem, "category" | "side">, f: SpecForm): string {
  const { front, back } = orderInks(f);
  const sideInks =
    item.side === "front" ? front : item.side === "back" ? back : null;
  const inksText =
    sideInks !== null
      ? sideInks > 0 ? `${sideInks} rang` : ""
      : front + back > 0 ? `${front}+${back}` : "";
  const sheet =
    positiveNum(f.pressSheetW) && positiveNum(f.pressSheetH) ? `${f.pressSheetW}×${f.pressSheetH} mm` : "";
  const parts: string[] = [];
  switch (item.category) {
    case "ctp_plates":
      parts.push(sheet, inksText);
      break;
    case "flexo_polymer": {
      const web = positiveNum(f.flexoWebWidth) || productSizeMm(f).w;
      const thick = positiveNum(f.flexoPlateThickness);
      const teeth = positiveNum(f.flexoCylinderTeeth);
      const inks = positiveNum(f.flexoColors);
      parts.push(
        web ? `eni ${fmt(web)} mm` : "",
        thick ? `${thick} mm` : "",
        inks ? `${inks} rang` : inksText,
        teeth ? `Z${teeth}` : ""
      );
      break;
    }
    case "die_cutting": {
      const d = toolingAutoDieSpec(item, f)!;
      parts.push(
        d.dieType === "rotary_magnetic" ? "Magnit val" : "Tekis shtamp",
        d.widthMm && d.heightMm ? `${fmt(d.widthMm)}×${fmt(d.heightMm)} mm` : "",
        d.cornerRadiusMm ? `R${fmt(d.cornerRadiusMm)}` : "",
        d.acrossCount && d.aroundCount ? `${d.acrossCount}×${d.aroundCount} dona` : "",
        d.cylinderTeeth ? `Z${d.cylinderTeeth}` : "",
        d.dieType === "flatbed" ? "pichoq 23.8 mm" : ""
      );
      break;
    }
    case "foil_cliche":
      parts.push("Latun 3 mm", "termo-folga");
      break;
    case "emboss_cliche":
      parts.push("Magniy 4 mm");
      break;
    case "varnish_plate":
      parts.push(sheet);
      break;
  }
  return parts.filter(Boolean).join(" · ");
}

/**
 * The item after its kind, side or phase changed. The name and spec follow the new values
 * while they still read as built for the old ones; text the user wrote is kept.
 */
export function withToolingAutoText<T extends Partial<WorkOrderToolingItem>>(
  prev: T,
  patch: Partial<WorkOrderToolingItem>,
  label: string,
  f: SpecForm
): T {
  const next = { ...prev, ...patch } as T;
  if (!next.category) return next;
  if (patch.category && !isSidedTooling(patch.category)) next.side = undefined;
  const was = { ...prev, category: prev.category || next.category } as AutoItem;
  const nowItem = next as AutoItem;
  const name = (prev.name || "").trim();
  if (!name || name === toolingAutoName(was, label)) next.name = toolingAutoName(nowItem, label);
  const spec = (prev.specDetails || "").trim();
  if (!spec || spec === toolingAutoSpec(was, f)) next.specDetails = toolingAutoSpec(nowItem, f);
  return next;
}

/** Plate sets a montaj needs: one per printed side, or one shared set. */
export interface MontajCtpSide {
  side: ToolingSide;
  plates: number;
}

/**
 * Production CTP items after a montaj is applied: one item per side (Oldi, Orqa) or one Komplekt,
 * each carrying the montaj file. An item already ordered is never changed; such items are returned
 * in `locked` so the user can be told. Sample plates and other tooling are left as they are.
 */
export function applyMontajCtpItems(
  current: WorkOrderToolingItem[],
  sides: MontajCtpSide[],
  opts: {
    orderLabel: string;
    specDetails: string;
    unitCost: number;
    currency: string;
    files: Pick<WorkOrderToolingItem, "fileUrl" | "fileName" | "imageUrl">;
  }
): { items: WorkOrderToolingItem[]; locked: WorkOrderToolingItem[] } {
  const isProductionCtp = (t: WorkOrderToolingItem) => t.category === "ctp_plates" && t.phase !== "sample";
  const ordered = (t: WorkOrderToolingItem) => !!t.purchaseOrderNo;
  const wanted = sides.filter((s) => s.plates > 0);
  const locked: WorkOrderToolingItem[] = [];

  // An older single CTP item (no side) that is already ordered still stands for the whole set
  const legacyOrdered = current.find((t) => isProductionCtp(t) && !t.side && ordered(t));
  if (legacyOrdered) return { items: current, locked: [legacyOrdered] };

  const next: WorkOrderToolingItem[] = [];
  for (const t of current) {
    if (!isProductionCtp(t)) {
      next.push(t);
      continue;
    }
    if (!t.side) continue; // replaced by the side items below
    if (ordered(t)) {
      next.push(t);
      if (wanted.some((w) => w.side === t.side)) locked.push(t);
      continue;
    }
    if (wanted.some((w) => w.side === t.side)) next.push(t); // updated below
  }

  const now = Date.now();
  wanted.forEach((w, i) => {
    const idx = next.findIndex((t) => isProductionCtp(t) && t.side === w.side);
    if (idx >= 0 && ordered(next[idx])) return;
    const fields = {
      ...opts.files,
      name: `${opts.orderLabel ? opts.orderLabel + " " : ""}CTP ${SIDE_NAME[w.side]}`,
      quantity: w.plates,
      specDetails: opts.specDetails,
      estimatedCost: opts.unitCost * w.plates,
    };
    if (idx >= 0) {
      next[idx] = { ...next[idx], ...fields };
    } else {
      next.unshift({
        id: `TL-CTP-${w.side}-${now + i}`,
        category: "ctp_plates",
        side: w.side,
        phase: "production",
        unit: "dona",
        currency: opts.currency,
        status: "Draft",
        createdAt: new Date(now).toISOString(),
        ...fields,
      });
    }
  });
  // Oldi before Orqa
  const rank = (t: WorkOrderToolingItem) => (t.side === "front" ? 0 : t.side === "back" ? 1 : t.side === "set" ? 0 : 2);
  const ctp = next.filter(isProductionCtp).sort((a, b) => rank(a) - rank(b));
  return { items: [...ctp, ...next.filter((t) => !isProductionCtp(t))], locked };
}

/** Same rule the Tooling & CTP grid uses for status sync: item id, else PO number, else name, else category. */
export function toolingItemMatchesOrder(t: WorkOrderToolingItem, order: ToolingOrderLink): boolean {
  if (order.toolingItemId) return t.id === order.toolingItemId;
  if (t.purchaseOrderNo && order.orderNo && t.purchaseOrderNo === order.orderNo) return true;
  if (t.name && order.title && t.name.toLowerCase() === order.title.toLowerCase()) return true;
  return (
    (order.orderType === "ctp_plates" && (t.category === "ctp_plates" || t.category === "flexo_polymer")) ||
    (order.orderType === "die_tooling" && t.category === "die_cutting") ||
    (order.orderType === "cliche" && (t.category === "foil_cliche" || t.category === "emboss_cliche"))
  );
}

/** The one item an order is for: its linked item, else the PO's own item, else the first unclaimed match. */
export function findDeliveryTarget(
  items: WorkOrderToolingItem[],
  order: ToolingOrderLink,
  claimed: ReadonlySet<string> = new Set()
): WorkOrderToolingItem | undefined {
  if (order.toolingItemId) return items.find((t) => t.id === order.toolingItemId);
  return (
    items.find((t) => order.orderNo && t.purchaseOrderNo === order.orderNo) ||
    items.find((t) => !claimed.has(t.id) && toolingItemMatchesOrder(t, order)) ||
    items.find((t) => toolingItemMatchesOrder(t, order))
  );
}

// Tooling item lifecycle order; a supplier order may move an item forward, never back (e.g. Mounted stays Mounted)
const TOOLING_STATUS_RANK: Record<string, number> = {
  Draft: 0,
  Ordered: 1,
  In_Production: 2,
  Ready: 3,
  Delivered: 4,
  Mounted: 5,
};

const SUPPLIER_TO_TOOLING_STATUS: Record<string, WorkOrderToolingItem["status"]> = {
  Ordered: "Ordered",
  In_Production: "In_Production",
  Ready: "Ready",
  Delivered: "Delivered",
};

/**
 * Supplier orders (Tooling & CTP) are the source of truth for what was ordered from whom, how far it got
 * and what its delivery cost: fold them into the work order's tooling items. Cancelled and draft orders
 * are ignored; several orders landing on one item have their delivery and amount summed. The summed
 * amount is the item's actual cost (only orders in the item's currency count); an item whose orders
 * were all cancelled loses the fact again.
 */
export function applySupplierOrders(items: WorkOrderToolingItem[], orders: ToolingOrderLink[]): WorkOrderToolingItem[] {
  if (!items.length || !orders.length) return items;
  const patches = new Map<string, Partial<WorkOrderToolingItem>>();
  // Items with an order placed for them by id take only those orders; older orders match the rest.
  const linkedIds = new Set(orders.map((o) => o.toolingItemId).filter((id): id is string => !!id));
  const claimed = new Set<string>(linkedIds);
  const cancelledIds = new Set<string>();

  for (const order of orders) {
    const nextStatus = order.status ? SUPPLIER_TO_TOOLING_STATUS[order.status] : undefined;
    if (!nextStatus) {
      if (order.status === "Cancelled" && order.toolingItemId) cancelledIds.add(order.toolingItemId);
      continue;
    }
    const target = order.toolingItemId
      ? items.find((t) => t.id === order.toolingItemId)
      : findDeliveryTarget(items.filter((t) => !linkedIds.has(t.id)), order, claimed);
    if (!target) continue;
    claimed.add(target.id);

    const prev = patches.get(target.id) || {};
    const current = (prev.status || target.status) as string;
    // An item's own orders come oldest first: the latest one (a remake replaces the original) sets its
    // status; only a mounted plate stays mounted. Older unlinked orders may only move an item forward.
    const status: WorkOrderToolingItem["status"] = order.toolingItemId
      ? nextStatus === "Delivered" && target.status === "Mounted"
        ? "Mounted"
        : nextStatus
      : (TOOLING_STATUS_RANK[nextStatus] ?? 0) > (TOOLING_STATUS_RANK[current] ?? 0)
        ? nextStatus
        : (current as WorkOrderToolingItem["status"]);
    const patch: Partial<WorkOrderToolingItem> = {
      ...prev,
      purchaseOrderNo: order.orderNo || target.purchaseOrderNo,
      supplierId: order.supplierId || target.supplierId,
      supplierName: order.supplierName || target.supplierName,
      status,
    };
    if (order.deliveryMethod) {
      const cost = order.deliveryMethod !== "included" ? Number(order.deliveryCost) || 0 : 0;
      const prevCost = prev.deliveryMethod ? Number(prev.deliveryCost) || 0 : 0;
      patch.deliveryMethod =
        prev.deliveryMethod && prev.deliveryMethod !== "included" ? prev.deliveryMethod : order.deliveryMethod;
      patch.deliveryCost = prevCost + cost;
    }
    const amount = Number(order.amount) || 0;
    const sameCurrency =
      (order.currency || "UZS").toUpperCase() === (target.currency || "UZS").toUpperCase();
    if (amount > 0 && sameCurrency) patch.actualCost = Math.round(((prev.actualCost || 0) + amount) * 100) / 100;
    patches.set(target.id, patch);
  }
  for (const id of cancelledIds) {
    if (patches.has(id)) continue;
    const item = items.find((t) => t.id === id);
    if (item && item.actualCost !== undefined) patches.set(id, { actualCost: undefined });
  }

  if (patches.size === 0) return items;
  return items.map((t) => {
    const p = patches.get(t.id);
    return p ? { ...t, ...p } : t;
  });
}

const SUPPLIER_SOURCED_FIELDS = [
  // Given by the server on save; carried over so the open order shows it without a reload
  "code",
  "purchaseOrderNo",
  "supplierId",
  "supplierName",
  "status",
  "deliveryMethod",
  "deliveryCost",
  "actualCost",
] as const;

/**
 * An open work order keeps its own copy of the tooling list. Supplier-order facts (PO, supplier,
 * progress, delivery) arrive with the refreshed server copy: copy just those fields onto matching
 * items. Returns the same array when nothing changed, so callers can skip a state update.
 */
export function mergeSupplierSourcedFields(
  local: WorkOrderToolingItem[],
  server: WorkOrderToolingItem[]
): WorkOrderToolingItem[] {
  if (!local.length || !server.length) return local;
  const byId = new Map(server.map((t) => [t.id, t]));
  let changed = false;
  const next = local.map((t) => {
    const src = byId.get(t.id);
    if (!src) return t;
    const patch: Partial<WorkOrderToolingItem> = {};
    for (const f of SUPPLIER_SOURCED_FIELDS) {
      if (src[f] === undefined || src[f] === t[f]) continue;
      // Status only moves forward, unless a new order (a remake) took over the item.
      const sameOrder = !src.purchaseOrderNo || src.purchaseOrderNo === t.purchaseOrderNo;
      if (f === "status" && sameOrder && (TOOLING_STATUS_RANK[src.status] ?? 0) <= (TOOLING_STATUS_RANK[t.status] ?? 0)) continue;
      (patch as Record<string, unknown>)[f] = src[f];
    }
    if (Object.keys(patch).length === 0) return t;
    changed = true;
    return { ...t, ...patch };
  });
  return changed ? next : local;
}

// ─── Tooling codes ───────────────────────────────────────────────────────────
// Every plate, die (noj) and cliche gets a code the moment it is on the order, so the passport can
// print it before anything is ordered; the manager writes it on the tool when it arrives, and a
// delivered die / cliche is registered in the library under the same code.
// Format: <order no without "WO-">-<N namuna | T tiraj>-<kind>[-<side>][-<n>], e.g. OF-26-0001-T-CTP-OL.

const CODE_KIND: Record<string, string> = {
  ctp_plates: "CTP",
  flexo_polymer: "FP",
  varnish_plate: "LAK",
  die_cutting: "NOJ",
  foil_cliche: "FK",
  emboss_cliche: "KK",
};
const CODE_SIDE: Record<ToolingSide, string> = { front: "OL", back: "OR", set: "KM" };
/** States in which the tool physically exists: an old one is already marked with its PO number. */
const ON_HAND_STATUSES = new Set(["Ready", "Delivered", "Mounted"]);

/** Base code of an item (without the -2, -3 suffix a second item of the same kind gets). */
export function toolingCodeBase(item: Pick<WorkOrderToolingItem, "category" | "side" | "phase">, docNo: string): string {
  const order = docNo.trim().toUpperCase().replace(/^WO-/, "");
  const phase = item.phase === "sample" ? "N" : "T";
  const kind = CODE_KIND[item.category] || "JH";
  return [order, phase, kind, item.side ? CODE_SIDE[item.side] : ""].filter(Boolean).join("-");
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function isGeneratedCode(code: string, docNo: string): boolean {
  return code.startsWith(`${docNo.trim().toUpperCase().replace(/^WO-/, "")}-`);
}

/** Code an item already carries from before codes were assigned: a catalog code in its name, or the PO it arrived on. */
function legacyToolingCode(item: WorkOrderToolingItem): string | undefined {
  if (item.id.startsWith("TL-EXIST-") && item.name.includes(" — ")) return item.name.split(" — ")[0].trim() || undefined;
  if (item.purchaseOrderNo && ON_HAND_STATUSES.has(item.status)) return item.purchaseOrderNo.trim().toUpperCase();
  return undefined;
}

/**
 * Gives every item without a code its code. A code never changes once given: codes saved before
 * (`previous`, matched by item id) are kept even when the client sent the item without one.
 * Returns the same array when nothing changed.
 */
export function assignToolingCodes(
  items: WorkOrderToolingItem[],
  docNo: string,
  previous: WorkOrderToolingItem[] = []
): WorkOrderToolingItem[] {
  if (!items.length || !docNo.trim()) return items;
  const saved = new Map(previous.filter((t) => t?.id && t.code).map((t) => [t.id, t.code as string]));
  const withKept = items.map((t) => {
    let code = t.code || saved.get(t.id) || legacyToolingCode(t);
    // Until it is ordered nothing is made yet: a draft whose kind, side or sample / run phase
    // changed takes the code that matches it now
    if (code && t.status === "Draft" && !t.purchaseOrderNo && isGeneratedCode(code, docNo)) {
      const base = toolingCodeBase(t, docNo);
      if (code !== base && !new RegExp(`^${escapeRegExp(base)}-\\d+$`).test(code)) code = undefined;
    }
    if (code === t.code) return t;
    return { ...t, code };
  });
  const taken = new Set(withKept.map((t) => t.code?.toUpperCase()).filter(Boolean));
  let changed = withKept.some((t, i) => t !== items[i]);
  const next = withKept.map((t) => {
    if (t.code) return t;
    const base = toolingCodeBase(t, docNo);
    let code = base;
    for (let n = 2; taken.has(code); n++) code = `${base}-${n}`;
    taken.add(code);
    changed = true;
    return { ...t, code };
  });
  return changed ? next : items;
}

export function getInitialToolingItems(data: Partial<WorkOrderFormData>, docNo: string): WorkOrderToolingItem[] {
  const hasAppliedImposition = Boolean((data as any).plannedSheets && Number((data as any).plannedSheets) > 0);

  if (data.toolingItems && data.toolingItems.length > 0) {
    // Filter out legacy auto-generated placeholder CTP item if imposition has not been applied yet
    if (!hasAppliedImposition) {
      return data.toolingItems.filter(
        (item) =>
          !(
            item.category === "ctp_plates" &&
            item.status === "Draft" &&
            !item.purchaseOrderNo &&
            item.specDetails.includes("(CMYK 4 rang)")
          )
      );
    }
    return data.toolingItems;
  }

  const items: WorkOrderToolingItem[] = [];
  const dept = data.department || "Offset";
  const isUsd = (data.currency || "UZS").toUpperCase() === "USD";

  // 1. CTP / Polimer formalar:
  // Offset uchun CTP formalar faqat Imposition ("Montaj / Hisob") bo'limida,
  // Flexo uchun polimer formalar esa faqat FlexoCalcTab da yakuniy fayl biriktirilgandan keyin
  // haqiqiy ranglar soni bilan shakllanadi.

  // 2. Kesish shtampi (agar shaklli kesim yoki die-cut bo'lsa)
  if (
    data.shapeType === "custom_die" ||
    data.shapeType === "carton_box" ||
    data.shapeType === "circle" ||
    data.shapeType === "oval" ||
    data.cornerType === "Die-cut" ||
    data.selectedToolingId
  ) {
    items.push({
      id: `TL-DIE-${Date.now() + 1}`,
      category: "die_cutting",
      name: data.selectedToolingName || `${data.product || "Mahsulot"} Kesish Shtampi (Flatbed Die)`,
      specDetails: `Razmer: ${data.width || 700}×${data.height || 1000} mm, 23.8mm pichoq`,
      quantity: 1,
      unit: "dona",
      estimatedCost: data.toolingProcurementCost || (isUsd ? 65 : 800000),
      currency: data.currency || "UZS",
      status: data.selectedToolingId ? "Ready" : "Draft",
      createdAt: new Date().toISOString(),
    });
  }

  // 3. Folga klishesi
  if (data.embellishment?.toLowerCase().includes("foil") || data.coating?.toLowerCase().includes("foil")) {
    items.push({
      id: `TL-FOIL-${Date.now() + 2}`,
      category: "foil_cliche",
      name: `${data.product || "Mahsulot"} Zarhal (Hot Foil) Klishesi`,
      specDetails: "Material: Latun (Jez 3mm CNC gravirovka)",
      quantity: 1,
      unit: "dona",
      estimatedCost: isUsd ? 30 : 350000,
      currency: data.currency || "UZS",
      status: "Draft",
      createdAt: new Date().toISOString(),
    });
  }

  // 4. Kongrev klishesi
  if (data.embellishment?.toLowerCase().includes("emboss") || data.coating?.toLowerCase().includes("emboss")) {
    items.push({
      id: `TL-EMB-${Date.now() + 3}`,
      category: "emboss_cliche",
      name: `${data.product || "Mahsulot"} Kongrev (Embossing) Klishesi`,
      specDetails: "Material: Magniy 4mm (Matritsa + Patriysa)",
      quantity: 1,
      unit: "dona",
      estimatedCost: isUsd ? 25 : 300000,
      currency: data.currency || "UZS",
      status: "Draft",
      createdAt: new Date().toISOString(),
    });
  }

  return items;
}
