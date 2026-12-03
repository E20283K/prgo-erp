import type { DbExec } from "@/db";
import { warehouses } from "@/db/schema";
import { asc, eq } from "drizzle-orm";

/** Nom topilmasa ishlatiladi (tashkilotda ombor hali yaratilmagan bo'lsa). */
export const DEFAULT_WAREHOUSE_NAME = "Ombor";

/** Tashkilotning yagona ombori (har bir tashkilotda bitta ombor bo'ladi). */
export async function getCompanyWarehouse(exec: DbExec, companyId: string) {
  const [row] = await exec
    .select({ id: warehouses.id, name: warehouses.name })
    .from(warehouses)
    .where(eq(warehouses.companyId, companyId))
    .orderBy(asc(warehouses.createdAt))
    .limit(1);
  return row || null;
}

/** Tashkilot omborining nomi; ombor bo'lmasa "Ombor". */
export async function getCompanyWarehouseName(exec: DbExec, companyId: string): Promise<string> {
  return (await getCompanyWarehouse(exec, companyId))?.name || DEFAULT_WAREHOUSE_NAME;
}
