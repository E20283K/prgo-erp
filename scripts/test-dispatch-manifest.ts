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
import { selectableManifestStatuses, type ManifestStatus } from "@/lib/dispatchManifestRules";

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

function manifest(tx: DbExec, companyId: string, shipmentIds: string[], extra: { number?: string; status?: ManifestStatus; vehiclePlate?: string; driverName?: string } = {}) {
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

const shipmentOf = (tx: DbExec, id: string) => tx.query.warehouseShipments.findFirst({ where: eq(warehouseShipments.id, id) });
const manifestIdOf = async (tx: DbExec, id: string) => (await shipmentOf(tx, id))?.manifestId ?? null;

/** Qoldiq harakatisiz "yechilgan" chiqim: reys qoidalari faqat holatga qaraydi */
const markStatus = (tx: DbExec, id: string, status: ShipmentStatus) =>
  tx.update(warehouseShipments).set({ status }).where(eq(warehouseShipments.id, id));

const TRIP = { vehiclePlate: "T 1", driverName: "TEST HAYDOVCHI" };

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

  await scenario("topilmagan chiqim jimgina tashlab ketilmaydi", async (tx, companyId) => {
    await expectError(tx, (sp) => manifest(sp, companyId, [randomUUID()]), /topilmadi/);
    const otherCompanyId = await getCompanyIdByCode("APPAREL");
    assert.notEqual(otherCompanyId, companyId);
    const foreign = await shipment(tx, otherCompanyId, "Draft");
    await expectError(tx, (sp) => manifest(sp, companyId, [foreign.id]), /boshqa tashkilot/);
  });

  await scenario("reysdan olib tashlangan chiqimda tashuvchi va haydovchi qolmaydi", async (tx, companyId) => {
    const shp = await shipment(tx, companyId, "Draft");
    const number = `TST-MNF-${tag()}`;
    await manifest(tx, companyId, [shp.id], { number, ...TRIP });
    assert.equal((await shipmentOf(tx, shp.id))?.driverName, TRIP.driverName);
    await manifest(tx, companyId, [], { number, ...TRIP });
    const after = await shipmentOf(tx, shp.id);
    assert.deepEqual([after?.manifestId, after?.carrier, after?.driverName, after?.trackingNo], [null, null, null, null]);
  });

  await scenario("bekor qilish chiqimlarni bo'shatadi, bekor qilingan reys o'zgarmaydi", async (tx, companyId) => {
    const shp = await shipment(tx, companyId, "Packed");
    const number = `TST-MNF-${tag()}`;
    await manifest(tx, companyId, [shp.id], { number });
    const record = await manifest(tx, companyId, [shp.id], { number, status: "Cancelled" });
    assert.equal(record.status, "Cancelled");
    assert.equal(await manifestIdOf(tx, shp.id), null);
    await expectError(tx, (sp) => manifest(sp, companyId, [], { number, status: "Loading" }), /Bekor qilingan reys/);
    await expectError(tx, (sp) => manifest(sp, companyId, [], { status: "Cancelled" }), /Yangi reys/);
  });

  await scenario("jo'natilgan chiqimli reys bekor qilinmaydi, ortga qaytmaydi, yuk olinmaydi", async (tx, companyId) => {
    const shp = await shipment(tx, companyId, "Draft");
    const number = `TST-MNF-${tag()}`;
    await manifest(tx, companyId, [shp.id], { number, ...TRIP });
    await markStatus(tx, shp.id, "In Transit");
    await manifest(tx, companyId, [shp.id], { number, status: "Dispatched", ...TRIP });
    assert.equal((await shipmentOf(tx, shp.id))?.status, "In Transit");
    await expectError(tx, (sp) => manifest(sp, companyId, [], { number, status: "Cancelled", ...TRIP }), /storno/);
    await expectError(tx, (sp) => manifest(sp, companyId, [shp.id], { number, status: "Loading", ...TRIP }), /ortga/);
    await expectError(tx, (sp) => manifest(sp, companyId, [], { number, status: "Dispatched", ...TRIP }), /olib tashlanmaydi/);
    assert.notEqual(await manifestIdOf(tx, shp.id), null);
  });

  await scenario("yetkazilgan reys o'zgartirilmaydi", async (tx, companyId) => {
    const shp = await shipment(tx, companyId, "Draft");
    const number = `TST-MNF-${tag()}`;
    await manifest(tx, companyId, [shp.id], { number, ...TRIP });
    await markStatus(tx, shp.id, "Delivered");
    await manifest(tx, companyId, [shp.id], { number, status: "Delivered", ...TRIP });
    await expectError(tx, (sp) => manifest(sp, companyId, [shp.id], { number, status: "Loading", ...TRIP }), /Yetkazilgan reys/);
  });

  await scenario("holat ro'yxati bazadagi qoidaga mos", async () => {
    assert.deepEqual(selectableManifestStatuses(null, false), ["Draft", "Loading", "Dispatched", "Delivered"]);
    assert.deepEqual(selectableManifestStatuses("Dispatched", true), ["Dispatched", "Delivered"]);
    assert.deepEqual(selectableManifestStatuses("Delivered", true), ["Delivered"]);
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
