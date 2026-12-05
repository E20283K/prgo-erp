/**
 * An order without route steps has nothing that could finish it on the floor: its goods reach
 * the FG warehouse through packaging alone. Such an order closes when the warehouse receipt
 * brings it to the ordered quantity within the run tolerance (see runTolerance). Orders left
 * open from before are not swept: a person allowed to (admin, or production "approve") closes
 * them by hand, stating the day they were finished.
 */
import { db, type DbExec } from "@/db";
import { warehouseFinishedGoods, warehouseShipmentItems, warehouseShipments, workOrders } from "@/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { deriveWorkOrderStatus } from "@/lib/workOrderStatus";
import { onWorkOrderStageChange } from "./workOrderMaterialService";
import { recordWorkOrderAuditLog } from "./workOrderAuditService";
import { getCompanyIdByCode, runTolerance } from "./warehouseService";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export class RoutelessCloseError extends Error {
  httpStatus = 422;
}

/** Received into the FG warehouse for the order: on hand now plus what has left with shipments. */
async function receivedQty(exec: DbExec, companyId: string, docNo: string): Promise<number> {
  const fgs = await exec
    .select({ id: warehouseFinishedGoods.id, quantity: warehouseFinishedGoods.quantity })
    .from(warehouseFinishedGoods)
    .where(and(eq(warehouseFinishedGoods.companyId, companyId), eq(warehouseFinishedGoods.workOrderId, docNo)));
  if (fgs.length === 0) return 0;
  const [shipped] = await exec
    .select({ qty: sql<string>`coalesce(sum(${warehouseShipmentItems.quantity}), 0)` })
    .from(warehouseShipmentItems)
    .innerJoin(warehouseShipments, eq(warehouseShipments.id, warehouseShipmentItems.shipmentId))
    .where(
      and(
        inArray(
          warehouseShipmentItems.finishedGoodId,
          fgs.map((f) => f.id)
        ),
        inArray(warehouseShipments.status, ["Dispatched", "In Transit", "Delivered"])
      )
    );
  return fgs.reduce((s, f) => s + (Number(f.quantity) || 0), 0) + (Number(shipped?.qty) || 0);
}

/** Day the last box was handed over to the warehouse, or null when no box says so. */
function handOverDay(packagingData: unknown): string | null {
  const boxes = (packagingData as { boxes?: { handedOverAt?: string }[] } | null)?.boxes;
  const times = (Array.isArray(boxes) ? boxes : [])
    .map((b) => Date.parse(String(b.handedOverAt || "")))
    .filter((t) => Number.isFinite(t));
  return times.length > 0 ? new Date(Math.max(...times)).toISOString().split("T")[0] : null;
}

async function findOrder(exec: DbExec, companyId: string, idOrDocNo: string) {
  return exec.query.workOrders.findFirst({
    where: and(eq(workOrders.companyId, companyId), sql`(${workOrders.docNo} = ${idOrDocNo} or ${workOrders.id}::text = ${idOrDocNo})`),
    with: { operations: { columns: { id: true } } },
  });
}

function closeBlock(wo: Awaited<ReturnType<typeof findOrder>>): string {
  if (!wo) return "Buyurtma topilmadi";
  if ((wo.operations || []).length > 0) return "Buyurtmada marshrut bor: u bosqichlar orqali yopiladi";
  if (wo.status === "Draft") return "Qoralama buyurtmani yopib bo'lmaydi";
  if (wo.status === "Cancelled") return "Buyurtma bekor qilingan";
  if (wo.stage === "Completed") return "Buyurtma allaqachon yakunlangan";
  return "";
}

/** What the close dialog shows: whether it can be closed, how much the warehouse took, the suggested day. */
export async function getRoutelessCloseInfo(companyCode: string, idOrDocNo: string, exec: DbExec = db) {
  const companyId = await getCompanyIdByCode(companyCode);
  const wo = await findOrder(exec, companyId, idOrDocNo);
  return {
    blockReason: closeBlock(wo),
    orderQty: Number(wo?.quantity) || 0,
    receivedQty: wo ? await receivedQty(exec, companyId, wo.docNo) : 0,
    suggestedEndDate: handOverDay(wo?.packagingData),
  };
}

/**
 * Closes an order without route steps. `issueMaterials` lets the usual completion issue the
 * planned materials from stock when none were issued; left off, the warehouse is not touched.
 */
export async function closeRoutelessOrder(
  companyCode: string,
  idOrDocNo: string,
  {
    endDate,
    issueMaterials = false,
    author,
  }: { endDate: string; issueMaterials?: boolean; author: { id?: string; name: string } },
  exec: DbExec = db
) {
  const companyId = await getCompanyIdByCode(companyCode);
  const wo = await findOrder(exec, companyId, idOrDocNo);
  const block = closeBlock(wo);
  if (!wo || block) throw new RoutelessCloseError(block);
  // A day ahead of UTC is allowed: the person closing it may already be in tomorrow (UTC+5).
  const latest = new Date(Date.now() + 24 * 3600 * 1000).toISOString().split("T")[0];
  if (!DAY_RE.test(endDate) || endDate > latest) {
    throw new RoutelessCloseError("Tugash sanasi noto'g'ri");
  }

  const closed = await exec
    .update(workOrders)
    .set({
      stage: "Completed",
      status: deriveWorkOrderStatus(wo.status, "Completed"),
      actualEndDate: endDate,
      updatedAt: new Date(),
    })
    // Only while it is still open: two people pressing at once do not close it twice.
    .where(and(eq(workOrders.id, wo.id), sql`${workOrders.stage} is distinct from 'Completed'`))
    .returning({ id: workOrders.id });
  if (closed.length === 0) throw new RoutelessCloseError("Buyurtma allaqachon yakunlangan");

  const received = await receivedQty(exec, companyId, wo.docNo);
  await recordWorkOrderAuditLog({
    companyId,
    workOrderId: wo.id,
    docNo: wo.docNo,
    action: "update",
    author,
    category: "status",
    actionText: "Marshrutsiz yopildi",
    details: `Tugash sanasi ${endDate}; buyurtma ${Number(wo.quantity) || 0}, omborga qabul ${received}${
      issueMaterials ? "; xomashyo avtomatik chiqim" : ""
    }`,
    diffs: [{ field: "status", fieldLabel: "Holat", oldValue: wo.status, newValue: "Completed" }],
    badgeText: "Completed",
    oldDataSnapshot: { status: wo.status, stage: wo.stage, actualEndDate: wo.actualEndDate },
    newDataSnapshot: { status: "Completed", stage: "Completed", actualEndDate: endDate },
  }).catch((e) => console.warn("[WorkOrder] Tarixga yozilmadi:", e));

  if (issueMaterials) {
    try {
      await onWorkOrderStageChange(wo.id, wo.stage, "Completed");
    } catch (e) {
      console.warn("[WorkOrder] Xomashyo avto amali bajarilmadi:", e);
    }
  }
  return { docNo: wo.docNo, endDate, receivedQty: received };
}

/**
 * Run after a warehouse receipt: closes the order when it has no route steps and the warehouse
 * has now received the ordered quantity within the run tolerance. End date is the day its last
 * boxes were handed over; materials follow the usual completion. Returns whether it was closed.
 */
export async function closeRoutelessOrderIfReceived(companyId: string, docNo: string, exec: DbExec = db): Promise<boolean> {
  const wo = await exec.query.workOrders.findFirst({
    where: and(eq(workOrders.companyId, companyId), eq(workOrders.docNo, docNo)),
    with: { operations: { columns: { id: true } } },
  });
  if (!wo || closeBlock(wo)) return false;
  const orderQty = Number(wo.quantity) || 0;
  if (!(orderQty > 0)) return false;
  const received = await receivedQty(exec, companyId, docNo);
  if (received + 1e-6 < orderQty * (1 - runTolerance(orderQty))) return false;

  const closed = await exec
    .update(workOrders)
    .set({
      stage: "Completed",
      status: deriveWorkOrderStatus(wo.status, "Completed"),
      actualEndDate: wo.actualEndDate || handOverDay(wo.packagingData) || new Date().toISOString().split("T")[0],
      updatedAt: new Date(),
    })
    .where(and(eq(workOrders.id, wo.id), sql`${workOrders.stage} is distinct from 'Completed'`))
    .returning({ id: workOrders.id });
  if (closed.length === 0) return false;

  try {
    await onWorkOrderStageChange(wo.id, wo.stage, "Completed");
  } catch (e) {
    console.warn("[WorkOrder] Xomashyo avto amali bajarilmadi:", e);
  }
  return true;
}
