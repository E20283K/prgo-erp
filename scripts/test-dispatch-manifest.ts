/**
 * Reysga chiqim biriktirish qoidalari testi.
 * Har bir ssenariy alohida tranzaksiyada ishlaydi va oxirida ROLLBACK qilinadi.
 *
 *   npx tsx scripts/test-dispatch-manifest.ts
 */
import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db, pgClient, type DbExec } from "@/db";
import { warehouseShipments } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getCompanyIdByCode } from "@/lib/server/crmService";
import { saveDispatchManifestTx } from "@/lib/server/warehouseService";
import { ShipmentError, type ShipmentStatus } from "@/lib/server/shipmentEngine";

class Rollback extends Error {}

const results: { name: string; ok: boolean; error?: string }[] = [];

async function scenario(name: string, fn: (tx: DbExec, companyId: string) => Promise<void>) {
  const companyId = await getCompanyIdByCode("PRINTGOO");
  try {
    await db.transaction(async (tx) => {
      await fn(tx, companyId);
      throw new Rollback();
    });
  } catch (e) {
    if (e instanceof Rollback) results.push({ name, ok: true });
    else results.push({ name, ok: false, error: e instanceof Error ? e.stack || e.message : String(e) });
  }
}

const tag = () => randomUUID().slice(0, 8).toUpperCase();

async function shipment(tx: DbExec, companyId: string, status: ShipmentStatus) {
  const [row] = await tx
    .insert(warehouseShipments)
    .values({ companyId, shipmentNumber: `TST-SHP-${tag()}`, customerName: "TEST MIJOZ", status })
    .returning();
  return row;
}

function manifest(tx: DbExec, companyId: string, shipmentIds: string[], extra: { number?: string; status?: "Loading" | "Dispatched"; vehiclePlate?: string; driverName?: string } = {}) {
  return saveDispatchManifestTx(
    tx,
    {
      companyId,
      manifestNumber: extra.number || `TST-MNF-${tag()}`,
      status: extra.status || "Loading",
      vehiclePlate: extra.vehiclePlate ?? null,
      driverName: extra.driverName ?? null,
    },
    shipmentIds,
    "PRINTGOO",
    { afterCommit: [] }
  );
}

/** Kutilgan xato savepoint ichida bajariladi, tashqi tranzaksiya buzilmaydi */
async function expectError(tx: DbExec, fn: (sp: DbExec) => Promise<unknown>, pattern: RegExp) {
  await assert.rejects(
    () => tx.transaction(async (sp) => void (await fn(sp))),
    (e: unknown) => e instanceof ShipmentError && pattern.test(e.message)
  );
}

const manifestIdOf = async (tx: DbExec, id: string) =>
  (await tx.query.warehouseShipments.findFirst({ where: eq(warehouseShipments.id, id) }))?.manifestId ?? null;

async function main() {
  await scenario("qoralama chiqim yangi reysga biriktiriladi", async (tx, companyId) => {
    const shp = await shipment(tx, companyId, "Draft");
    const record = await manifest(tx, companyId, [shp.id]);
    assert.equal(await manifestIdOf(tx, shp.id), record.id);
  });

  await scenario("jo'natilgan, yetkazilgan va bekor qilingan chiqim biriktirilmaydi", async (tx, companyId) => {
    for (const status of ["Dispatched", "Delivered", "Cancelled"] as const) {
      const shp = await shipment(tx, companyId, status);
      await expectError(tx, (sp) => manifest(sp, companyId, [shp.id]), /bekor qilingan/);
      assert.equal(await manifestIdOf(tx, shp.id), null);
    }
  });

  await scenario("boshqa reysdagi chiqim ko'chirilmaydi, o'z reysida qayta saqlanadi", async (tx, companyId) => {
    const shp = await shipment(tx, companyId, "Packed");
    const number = `TST-MNF-${tag()}`;
    const first = await manifest(tx, companyId, [shp.id], { number });
    await expectError(tx, (sp) => manifest(sp, companyId, [shp.id]), /boshqa reysga/);
    await manifest(tx, companyId, [shp.id], { number });
    assert.equal(await manifestIdOf(tx, shp.id), first.id);
  });

  await scenario("davlat raqami va haydovchisiz jo'natilmaydi", async (tx, companyId) => {
    const shp = await shipment(tx, companyId, "Draft");
    await expectError(tx, (sp) => manifest(sp, companyId, [shp.id], { status: "Dispatched" }), /davlat raqami, haydovchi/);
    await expectError(tx, (sp) => manifest(sp, companyId, [shp.id], { status: "Dispatched", vehiclePlate: "T 1", driverName: "  " }), /haydovchi/);
  });

  for (const r of results) console.log(`${r.ok ? "OK  " : "FAIL"} ${r.name}${r.error ? `\n${r.error}` : ""}`);
  await pgClient.end();
  process.exit(results.every((r) => r.ok) ? 0 : 1);
}

main().catch(async (e) => {
  console.error(e);
  await pgClient.end();
  process.exit(1);
});
