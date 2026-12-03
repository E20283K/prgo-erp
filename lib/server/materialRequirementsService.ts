import { db } from "@/db";
import { workOrders } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import type { ProductionQueueItem } from "@/store/workspaceStore";
import { computeMaterialDeficits, type MaterialDeficitRow } from "@/lib/deficits";
import { deriveWorkOrderStatus } from "@/lib/workOrderStatus";
import { getCompanyIdByCode } from "./crmService";
import { getStockBalances } from "./warehouseService";

/**
 * Open orders with only what the deficit calculation reads. The full order list carries every
 * order's events, attachments and embedded artwork, which this needs none of.
 */
export async function getMaterialDemandOrders(companyCode: string): Promise<ProductionQueueItem[]> {
  const companyId = await getCompanyIdByCode(companyCode);
  const rows = await db
    .select({
      docNo: workOrders.docNo,
      customer: workOrders.customerName,
      product: workOrders.productName,
      deadline: workOrders.deadline,
      priority: workOrders.priority,
      stage: workOrders.stage,
      status: workOrders.status,
      materials: sql<unknown>`${workOrders.dimensions}->'materials'`,
      // Same truthiness as the order mapping: any non-empty materialsConsumed or a closed material flow
      consumed: sql<boolean>`coalesce(${workOrders.dimensions}->'materialsConsumed', 'null'::jsonb)
          not in ('null'::jsonb, 'false'::jsonb, '0'::jsonb, '""'::jsonb)
        or coalesce(${workOrders.dimensions}->'materialFlow'->>'closedAt', '') <> ''`,
      issueDocNo: sql<string | null>`${workOrders.dimensions}->>'materialIssueDocNo'`,
    })
    .from(workOrders)
    .where(
      and(
        eq(workOrders.companyId, companyId),
        sql`coalesce(${workOrders.stage}::text, '') <> 'Completed'`,
        sql`coalesce(${workOrders.status}::text, '') <> 'Cancelled'`
      )
    );

  return rows
    .filter((r) => !r.docNo.startsWith("draft-") && !r.docNo.startsWith("temp-"))
    .map(
      (r) =>
        ({
          id: r.docNo,
          docNo: r.docNo,
          customer: r.customer,
          product: r.product,
          deadline: r.deadline || "",
          priority: r.priority || "Normal",
          stage: r.stage || "Queue",
          status: r.status ? deriveWorkOrderStatus(r.status, r.stage) : "Draft",
          materials: Array.isArray(r.materials) ? r.materials : [],
          materialsConsumed: !!r.consumed,
          materialIssueDocNo: r.issueDocNo || undefined,
        }) as unknown as ProductionQueueItem
    );
}

/** Material shortfall rows for the warehouse "Requirements" registry. */
export async function getMaterialDeficits(companyCode: string): Promise<MaterialDeficitRow[]> {
  const [orders, stock] = await Promise.all([getMaterialDemandOrders(companyCode), getStockBalances(companyCode)]);
  return computeMaterialDeficits(orders, stock as any);
}
