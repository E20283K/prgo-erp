import { db, type DbExec } from "@/db";
import {
  warehouseShipments,
  warehouseReceipts,
  warehouseMovements,
  warehouseInventoryCounts,
  warehouseStockBalances,
  warehouseDispatchManifests,
  productionSpecifications,
  clients,
  deliveryActs,
} from "@/db/schema";
import { eq, and, ilike, sql } from "drizzle-orm";
import { getCompanyIdByCode } from "./crmService";

/**
 * 2 xonali joriy yil qo'shimchasini olish (masalan, 2026 -> "26")
 */
export function getCurrentYearSuffix(): string {
  return new Date().getFullYear().toString().slice(-2);
}

/**
 * Serialises number allocation for one document series of a company. Held until the surrounding
 * transaction ends, so "read the highest number, write the next one" cannot interleave between
 * two saves. Has no effect outside a transaction.
 */
export async function lockNumbering(exec: DbExec, companyId: string, series: string): Promise<void> {
  await exec.execute(sql`select pg_advisory_xact_lock(hashtext(${`${companyId}:${series}`}))`);
}

/**
 * Berilgan prefiks, yil va mavjud raqamlar ro'yxatidan navbatdagi unikal raqamni hisoblash
 * Format: PREFIX-YY-XXXX (masalan, SHP-26-0001)
 */
export function calculateNextNumber(
  prefix: string,
  existingList: (string | null | undefined)[],
  yearSuffix: string = getCurrentYearSuffix(),
  padLength: number = 4
): string {
  const cleanPrefix = prefix.trim().toUpperCase();
  const pattern = new RegExp(`^${cleanPrefix}-${yearSuffix}-(\\d+)$`, "i");

  let maxNum = 0;
  for (const item of existingList) {
    if (!item) continue;
    const match = item.trim().match(pattern);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > maxNum) {
        maxNum = num;
      }
    }
  }

  const nextNum = maxNum + 1;
  return `${cleanPrefix}-${yearSuffix}-${String(nextNum).padStart(padLength, "0")}`;
}

/**
 * Ombor Chiqimi (Shipment) uchun navbatdagi unikal raqam: SHP-26-XXXX
 */
export async function getNextShipmentNumber(
  companyCode: string = "PRINTGOO"
): Promise<string> {
  const companyId = await getCompanyIdByCode(companyCode);
  const yearSuffix = getCurrentYearSuffix();
  const searchPattern = `SHP-${yearSuffix}-%`;

  const rows = await db
    .select({ num: warehouseShipments.shipmentNumber })
    .from(warehouseShipments)
    .where(
      and(
        eq(warehouseShipments.companyId, companyId),
        ilike(warehouseShipments.shipmentNumber, searchPattern)
      )
    );

  return calculateNextNumber("SHP", rows.map((r) => r.num), yearSuffix);
}

/**
 * Ombor Kirimi (Receipt) uchun navbatdagi unikal raqam: RCV-26-XXXX
 */
export async function getNextReceiptNumber(
  companyCode: string = "PRINTGOO",
  exec: DbExec = db
): Promise<string> {
  const companyId = await getCompanyIdByCode(companyCode);
  const yearSuffix = getCurrentYearSuffix();
  const searchPattern = `RCV-${yearSuffix}-%`;

  const rows = await exec
    .select({ num: warehouseReceipts.receiptNumber })
    .from(warehouseReceipts)
    .where(
      and(
        eq(warehouseReceipts.companyId, companyId),
        ilike(warehouseReceipts.receiptNumber, searchPattern)
      )
    );

  return calculateNextNumber("RCV", rows.map((r) => r.num), yearSuffix);
}

/**
 * Schet-faktura / Bajarilgan ishlar dalolatnomasi (Delivery Act) uchun raqam: SF-26-XXXX
 */
export async function getNextDeliveryActNumber(
  companyCode: string = "PRINTGOO",
  exec: DbExec = db
): Promise<string> {
  const companyId = await getCompanyIdByCode(companyCode);
  const yearSuffix = getCurrentYearSuffix();
  const searchPattern = `SF-${yearSuffix}-%`;

  // The acts themselves are the source of truth; shipments are read too so that a number
  // a shipment still points at is never handed out again.
  const [actRows, shipmentRows] = await Promise.all([
    exec
      .select({ num: deliveryActs.docNo })
      .from(deliveryActs)
      .where(and(eq(deliveryActs.companyId, companyId), ilike(deliveryActs.docNo, searchPattern))),
    exec
      .select({ num: warehouseShipments.deliveryActId })
      .from(warehouseShipments)
      .where(
        and(eq(warehouseShipments.companyId, companyId), ilike(warehouseShipments.deliveryActId, searchPattern))
      ),
  ]);

  return calculateNextNumber("SF", [...actRows, ...shipmentRows].map((r) => r.num), yearSuffix);
}

/**
 * Mahsulot texnologik xaritasi (Specification / BOM) uchun raqam: SPEC-26-XXXX
 */
export async function getNextSpecNumber(
  companyCode: string = "PRINTGOO"
): Promise<string> {
  const companyId = await getCompanyIdByCode(companyCode);
  const yearSuffix = getCurrentYearSuffix();
  const searchPattern = `SPEC-${yearSuffix}-%`;

  const rows = await db
    .select({ num: productionSpecifications.code })
    .from(productionSpecifications)
    .where(
      and(
        eq(productionSpecifications.companyId, companyId),
        ilike(productionSpecifications.code, searchPattern)
      )
    );

  return calculateNextNumber("SPEC", rows.map((r) => r.num), yearSuffix);
}

/**
 * Mijoz (Customer / Client) kodi uchun navbatdagi raqam: CUST-26-XXXX
 */
export async function getNextCustomerCode(
  companyCode: string = "PRINTGOO"
): Promise<string> {
  const companyId = await getCompanyIdByCode(companyCode);
  const yearSuffix = getCurrentYearSuffix();
  const searchPattern = `CUST-${yearSuffix}-%`;

  const rows = await db
    .select({ num: clients.code })
    .from(clients)
    .where(
      and(
        eq(clients.companyId, companyId),
        ilike(clients.code, searchPattern)
      )
    );

  return calculateNextNumber("CUST", rows.map((r) => r.num), yearSuffix);
}

/**
 * Xomashyo / Material artikuli (SKU) uchun navbatdagi unikal ketma-ket raqam: MAT-0001, MAT-0002...
 */
export async function getNextMaterialSku(
  companyCode: string = "PRINTGOO",
  padLength: number = 4,
  exec: DbExec = db
): Promise<string> {
  const companyId = await getCompanyIdByCode(companyCode);
  const rows = await exec
    .select({ sku: warehouseStockBalances.sku })
    .from(warehouseStockBalances)
    .where(
      and(
        eq(warehouseStockBalances.companyId, companyId),
        ilike(warehouseStockBalances.sku, "MAT-%")
      )
    );

  let maxNum = 0;
  for (const r of rows) {
    if (!r.sku) continue;
    const match = r.sku.trim().match(/^MAT-(\d+)$/i);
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

/**
 * Ombor Harakatlari (Sexga berish, qaytish, brak, siljitish) uchun rasmiy tartib raqami:
 * - ISS-26-XXXX (Sexga xomashyo berish)
 * - RET-26-XXXX (Sexdan xomashyo qaytishi)
 * - WOF-26-XXXX (Hisobdan chiqarish / Brak)
 * - MOV-26-XXXX (Ichki omborlararo ko'chirish)
 */
export async function getNextMovementNumber(
  prefix: "ISS" | "RET" | "WOF" | "MOV" | "REZ" = "MOV",
  companyCode: string = "PRINTGOO",
  exec: DbExec = db
): Promise<string> {
  const companyId = await getCompanyIdByCode(companyCode);
  const yearSuffix = getCurrentYearSuffix();
  const searchPattern = `${prefix}-${yearSuffix}-%`;

  const rows = await exec
    .select({ num: warehouseMovements.movementNumber })
    .from(warehouseMovements)
    .where(
      and(
        eq(warehouseMovements.companyId, companyId),
        ilike(warehouseMovements.movementNumber, searchPattern)
      )
    );

  return calculateNextNumber(prefix, rows.map((r) => r.num), yearSuffix);
}

/**
 * Ombor Inventarizatsiyasi uchun rasmiy tartib raqami: INV-26-XXXX
 */
export async function getNextInventoryCountNumber(
  companyCode: string = "PRINTGOO",
  exec: DbExec = db
): Promise<string> {
  const companyId = await getCompanyIdByCode(companyCode);
  const yearSuffix = getCurrentYearSuffix();
  const searchPattern = `INV-${yearSuffix}-%`;

  const rows = await exec
    .select({ num: warehouseInventoryCounts.countNumber })
    .from(warehouseInventoryCounts)
    .where(
      and(
        eq(warehouseInventoryCounts.companyId, companyId),
        ilike(warehouseInventoryCounts.countNumber, searchPattern)
      )
    );

  return calculateNextNumber("INV", rows.map((r) => r.num), yearSuffix);
}

/**
 * Yuk Marshruti / Reys Manifesti uchun navbatdagi unikal raqam: MNF-26-XXXX
 */
export async function getNextManifestNumber(
  companyCode: string = "PRINTGOO"
): Promise<string> {
  const companyId = await getCompanyIdByCode(companyCode);
  const yearSuffix = getCurrentYearSuffix();
  const searchPattern = `MNF-${yearSuffix}-%`;

  const rows = await db
    .select({ num: warehouseDispatchManifests.manifestNumber })
    .from(warehouseDispatchManifests)
    .where(
      and(
        eq(warehouseDispatchManifests.companyId, companyId),
        ilike(warehouseDispatchManifests.manifestNumber, searchPattern)
      )
    );

  return calculateNextNumber("MNF", rows.map((r) => r.num), yearSuffix);
}
