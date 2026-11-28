import { db, type DbExec } from "@/db";
import { cachedCompanyId } from "./companyIdCache";
import {
  clients,
  clientContacts,
  clientContracts,
  companies,
  crmIndustries,
  deliveryActs,
  clientSettlements,
  clientPayments,
  workOrders,
  warehouseShipments,
  warehouseFinishedGoods,
} from "@/db/schema";
import { eq, desc, asc, sql, and } from "drizzle-orm";
import { getNextCustomerCode } from "./numberingService";
import type {
  CrmCustomerRecord,
  CustomerContactPerson,
  CustomerContractRecord,
} from "@/store/workspaceStore";

/**
 * Korxona kodi bo'yicha korxona ID sini topish (default: PRINTGOO)
 */
export async function getCompanyIdByCode(code: string = "PRINTGOO"): Promise<string> {
  return cachedCompanyId("crm", code, () => getCompanyIdByCodeUncached(code));
}

async function getCompanyIdByCodeUncached(code: string = "PRINTGOO"): Promise<string> {
  if (code) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(code);
    if (isUuid) {
      const compById = await db.query.companies.findFirst({
        where: eq(companies.id, code),
      });
      if (compById) return compById.id;
    }
  }

  const comp = await db.query.companies.findFirst({
    where: eq(companies.code, code),
  });
  if (!comp) {
    // Agar topilmasa, birinchi korxonani olish
    const firstComp = await db.query.companies.findFirst();
    if (firstComp) return firstComp.id;

    // Baza yangi bo'lsa asosiy korxonani avtomatik yaratish
    const [created] = await db
      .insert(companies)
      .values({
        code: "PRINTGOO",
        name: "PrintGoo Label & Packaging",
        legalName: "OOO «PRINTGOO INDUSTRIES»",
        industryType: "printing",
        inn: "309841205",
        baseCurrency: "UZS",
        settings: {
          timezone: "Asia/Tashkent",
          defaultTaxPercent: 12,
          allowNegativeStock: false,
          workOrderPrefix: "WO-PG",
        },
      })
      .onConflictDoNothing()
      .returning();
    if (created) return created.id;

    const retryComp = await db.query.companies.findFirst();
    if (!retryComp) throw new Error("Tizimda korxona (Company) topilmadi!");
    return retryComp.id;
  }
  return comp.id;
}

const CLIENT_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The one way every module finds a client: by id, then by TIN, then by name
 * (case and surrounding spaces ignored, no wildcards). Returns null when there is none —
 * callers decide whether that is an error; nobody creates a client on the side.
 */
export async function resolveClient(
  exec: DbExec,
  companyId: string,
  key: { id?: string | null; tin?: string | null; name?: string | null }
) {
  const id = String(key.id || "").trim();
  if (id && CLIENT_UUID_RE.test(id)) {
    const byId = await exec.query.clients.findFirst({
      where: and(eq(clients.companyId, companyId), eq(clients.id, id)),
    });
    if (byId) return byId;
  }
  const tin = String(key.tin || "").trim();
  if (tin) {
    const byTin = await exec.query.clients.findFirst({
      where: and(eq(clients.companyId, companyId), eq(clients.tin, tin)),
    });
    if (byTin) return byTin;
  }
  const name = String(key.name || "").trim();
  if (name) {
    const byName = await exec.query.clients.findFirst({
      where: and(eq(clients.companyId, companyId), sql`lower(trim(${clients.name})) = lower(${name})`),
      orderBy: [asc(clients.createdAt)],
    });
    if (byName) return byName;
  }
  return null;
}

/** Error text every module shows when a document names a client CRM does not know. */
export function unknownClientMessage(name: string | null | undefined): string {
  return `"${String(name || "").trim() || "—"}" mijozi CRM bazasida topilmadi. Mijozni ro'yxatdan tanlang yoki avval CRM'da ro'yxatdan o'tkazing.`;
}

/**
 * Bazadan barcha real mijozlarni kontaktlari va shartnomalari bilan yuklash
 */
export async function getCrmClients(companyCode: string = "PRINTGOO"): Promise<CrmCustomerRecord[]> {
  const companyId = await getCompanyIdByCode(companyCode);

  const rawClients = await db.query.clients.findMany({
    where: eq(clients.companyId, companyId),
    with: {
      contacts: true,
      contracts: true,
    },
    orderBy: [desc(clients.createdAt)],
  });

  return rawClients.map((c) => ({
    id: c.code || c.id,
    dbId: c.id,
    name: c.name,
    tin: c.tin || "",
    industry: c.industry || "",
    industryId: c.industryId || undefined,
    contactPerson: c.contactPerson || "",
    phone: c.phone || "",
    email: c.email || "",
    contractNo: c.contractNo || "",
    paymentTerms: c.paymentTerms || "",
    manager: c.managerName || "",
    status: (c.status as CrmCustomerRecord["status"]) || "New",
    currency: (c.currency as "UZS" | "USD") || "UZS",
    legalAddress: c.legalAddress || undefined,
    deliveryAddress: c.deliveryAddress || undefined,
    bankName: c.bankName || undefined,
    bankAccount: c.bankAccount || undefined,
    mfo: c.mfo || undefined,
    oked: c.oked || undefined,
    vatPayer: c.vatPayer ?? false,
    vatNumber: c.vatNumber || undefined,
    creditLimitUsd: Number(c.creditLimitUsd) || 0,
    contractDate: c.contractDate || undefined,
    contractExpiry: c.contractExpiry || undefined,
    notes: c.notes || undefined,
    receivingHours: c.receivingHours || undefined,
    requiresPowerOfAttorney: c.requiresPowerOfAttorney ?? true,
    deliveryTransportNote: c.deliveryTransportNote || undefined,
    specialRequirements: c.specialRequirements || undefined,
    logoUrl: c.logoUrl || undefined,
    contacts: c.contacts.map((contact) => ({
      id: contact.id,
      name: contact.name,
      role: (contact.role as any) || "other",
      roleLabel: contact.roleLabel || "Xodim",
      phone: contact.phone || "",
      email: contact.email || undefined,
      telegram: contact.telegram || undefined,
      isPrimary: contact.isPrimary,
      notes: contact.notes || undefined,
    })),
    contracts: c.contracts.map((cnt) => ({
      id: cnt.id,
      contractNo: cnt.contractNo,
      title: cnt.title,
      type: (cnt.type as any) || "annual",
      startDate: cnt.startDate,
      endDate: cnt.endDate || cnt.startDate,
      status: (cnt.status as any) || "active",
      isDefault: cnt.isDefault,
      paymentTerms: cnt.paymentTerms || undefined,
      notes: cnt.notes || undefined,
    })),
  }));
}

/**
 * Yangi mijoz yaratish yoki mavjudini to'liq yangilash (Upsert)
 */
export async function upsertCrmClient(
  data: Partial<CrmCustomerRecord>,
  companyCode: string = "PRINTGOO"
): Promise<{ success: boolean; client: CrmCustomerRecord }> {
  const companyId = await getCompanyIdByCode(companyCode);

  if (!data.name || data.name.trim().length === 0) {
    throw new Error("Mijoz nomi kiritilishi shart!");
  }

  // Mavjud mijozni tekshirish (id, code yoki name bo'yicha)
  const isUuid = data.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.id);
  const existingClient = await db.query.clients.findFirst({
    where: (t, { and, eq, or }) => {
      const matchers = [eq(t.name, data.name!.trim())];
      if (isUuid) matchers.push(eq(t.id, data.id!));
      if (data.id && data.id.startsWith("CUST-")) matchers.push(eq(t.code, data.id));
      return and(eq(t.companyId, companyId), or(...matchers));
    },
  });

  let code = existingClient?.code;
  if (!code) {
    const rawId = (data.id || "").trim();
    const isDraft = !rawId || rawId.startsWith("draft-") || rawId.startsWith("tab-") || rawId.startsWith("new-") || rawId.includes("Qoralama") || rawId.includes("Yangi") || rawId.startsWith("CUST-NEW-");
    code = isDraft ? await getNextCustomerCode(companyCode) : rawId;
  }

  let clientId: string;

  let industryId: string | null = data.industryId || null;
  const industryName = data.industry?.trim() || "";

  if (!industryId && industryName) {
    const matchedInd = await db.query.crmIndustries.findFirst({
      where: sql`LOWER(${crmIndustries.name}) = LOWER(${industryName})`,
    });
    if (matchedInd) {
      industryId = matchedInd.id;
    }
  }

  const clientPayload = {
    companyId,
    code,
    name: data.name,
    legalName: data.name,
    tin: data.tin || null,
    vatNumber: data.vatNumber || null,
    vatPayer: data.vatPayer ?? false,
    industryId: industryId,
    industry: industryName || null,
    phone: data.phone || null,
    email: data.email || null,
    bankName: data.bankName || null,
    bankAccount: data.bankAccount || null,
    mfo: data.mfo || null,
    oked: data.oked || null,
    legalAddress: data.legalAddress || null,
    deliveryAddress: data.deliveryAddress || null,
    currency: data.currency || "UZS",
    status: (data.status as any) || "New",
    creditLimitUsd: String(data.creditLimitUsd ?? 0),
    paymentTerms: data.paymentTerms || null,
    managerName: data.manager || null,
    contactPerson: data.contactPerson || null,
    receivingHours: data.receivingHours || null,
    requiresPowerOfAttorney: data.requiresPowerOfAttorney ?? true,
    deliveryTransportNote: data.deliveryTransportNote || null,
    specialRequirements: data.specialRequirements || null,
    logoUrl: data.logoUrl !== undefined ? (data.logoUrl || null) : (existingClient?.logoUrl || null),
    notes: data.notes || null,
    contractNo: data.contractNo || null,
    contractDate: data.contractDate || null,
    contractExpiry: data.contractExpiry || null,
    updatedAt: new Date(),
  };

  if (existingClient) {
    clientId = existingClient.id;
    await db
      .update(clients)
      .set(clientPayload)
      .where(eq(clients.id, clientId));
  } else {
    const [inserted] = await db
      .insert(clients)
      .values(clientPayload)
      .returning({ id: clients.id });
    clientId = inserted.id;
  }

  // Kontaktlarni sinxronlash (mavjudlarini yangilash/qayta yozish)
  if (data.contacts && Array.isArray(data.contacts)) {
    await db.delete(clientContacts).where(eq(clientContacts.clientId, clientId));
    if (data.contacts.length > 0) {
      await db.insert(clientContacts).values(
        data.contacts.map((contact) => ({
          clientId,
          name: contact.name,
          role: contact.role || "other",
          roleLabel: contact.roleLabel || null,
          phone: contact.phone || null,
          email: contact.email || null,
          telegram: contact.telegram || null,
          isPrimary: contact.isPrimary ?? false,
          notes: contact.notes || null,
        }))
      );
    }
  }

  // Shartnomalarni sinxronlash
  if (data.contracts && Array.isArray(data.contracts)) {
    await db.delete(clientContracts).where(eq(clientContracts.clientId, clientId));
    if (data.contracts.length > 0) {
      await db.insert(clientContracts).values(
        data.contracts.map((cnt) => ({
          clientId,
          contractNo: cnt.contractNo || `CON-${Date.now().toString().slice(-4)}`,
          title: cnt.title || "Yetkazib berish shartnomasi",
          type: (cnt.type as any) || "annual",
          startDate: cnt.startDate || new Date().toISOString().split("T")[0],
          endDate: cnt.endDate || null,
          status: (cnt.status as any) || "active",
          isDefault: cnt.isDefault ?? false,
          paymentTerms: cnt.paymentTerms || null,
          notes: cnt.notes || null,
        }))
      );
    }
  }

  // Yangilangan natijani qaytarish
  const allClients = await getCrmClients(companyCode);
  const updatedRecord = allClients.find((c) => c.dbId === clientId) || allClients[0];
  return {
    success: true,
    client: updatedRecord,
  };
}

/**
 * CRM Faoliyat sohalari (Industries) ma'lumotnomasini yuklash
 */
export async function getCrmIndustries() {
  const existing = await db.query.crmIndustries.findMany({
    where: eq(crmIndustries.isActive, true),
    orderBy: [asc(crmIndustries.sortOrder), asc(crmIndustries.name)],
  });

  if (existing.length === 0) {
    const defaultList = [
      "Oziq-ovqat va ichimliklar (FMCG)",
      "Farmatsevtika va tibbiyot",
      "To'qimachilik va kiyim-kechak",
      "Kosmetika va maishiy kimyo",
      "Logistika va yetkazib berish",
      "Qurilish mollari",
      "Elektronika va maishiy texnika",
      "Qandolatchilik va novvoylik",
      "Poligrafiya va qadoqlash",
      "Boshqa",
    ];
    let companyId = null;
    try {
      companyId = await getCompanyIdByCode("PRINTGOO");
    } catch {
      companyId = null;
    }
    await db
      .insert(crmIndustries)
      .values(
        defaultList.map((name, index) => ({
          name,
          companyId,
          sortOrder: (index + 1) * 10,
          isActive: true,
        }))
      )
      .onConflictDoNothing();

    return await db.query.crmIndustries.findMany({
      where: eq(crmIndustries.isActive, true),
      orderBy: [asc(crmIndustries.sortOrder), asc(crmIndustries.name)],
    });
  }

  return existing;
}

/**
 * Yangi faoliyat sohasini tekshirish yoki bazaga qo'shish (Inline / Creatable)
 */
export async function getOrCreateCrmIndustry(name: string, companyCode: string = "PRINTGOO") {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error("Faoliyat sohasi nomi bo'sh bo'lishi mumkin emas");
  }

  // Mavjudligini registrga bog'liq bo'lmagan holda tekshirish
  const existing = await db.query.crmIndustries.findFirst({
    where: sql`LOWER(${crmIndustries.name}) = LOWER(${trimmed})`,
  });

  if (existing) {
    return existing;
  }

  let companyId: string | null = null;
  try {
    companyId = await getCompanyIdByCode(companyCode);
  } catch {
    companyId = null;
  }

  const [created] = await db
    .insert(crmIndustries)
    .values({
      name: trimmed,
      companyId,
      sortOrder: 50,
      isActive: true,
    })
    .returning();

  return created;
}

/**
 * Mijozni o'chirish (id, code bo'yicha). Moliyaviy hujjatlari bo'lsa o'chirilmaydi.
 */
export async function deleteCrmClient(idOrCode: string, companyCode: string = "PRINTGOO") {
  const companyId = await getCompanyIdByCode(companyCode);
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrCode);

  const existing = await db.query.clients.findFirst({
    where: (t, { and, eq, or }) =>
      and(eq(t.companyId, companyId), isUuid ? or(eq(t.id, idOrCode), eq(t.code, idOrCode)) : eq(t.code, idOrCode)),
  });
  if (!existing) throw new Error("Mijoz topilmadi");

  // A client is deleted only when nothing in the chain points at it: orders, stock, shipments, money.
  const count = sql<number>`count(*)::int`;
  const [o, sh, fg, a, st, p] = await Promise.all([
    db.select({ n: count }).from(workOrders).where(eq(workOrders.clientId, existing.id)),
    db.select({ n: count }).from(warehouseShipments).where(eq(warehouseShipments.clientId, existing.id)),
    db.select({ n: count }).from(warehouseFinishedGoods).where(eq(warehouseFinishedGoods.clientId, existing.id)),
    db.select({ n: count }).from(deliveryActs).where(eq(deliveryActs.clientId, existing.id)),
    db.select({ n: count }).from(clientSettlements).where(eq(clientSettlements.clientId, existing.id)),
    db.select({ n: count }).from(clientPayments).where(eq(clientPayments.clientId, existing.id)),
  ]);
  const orders = o[0]?.n ?? 0;
  const shipments = sh[0]?.n ?? 0;
  const stock = fg[0]?.n ?? 0;
  const acts = a[0]?.n ?? 0;
  const settlements = st[0]?.n ?? 0;
  const payments = p[0]?.n ?? 0;
  const parts = [
    orders > 0 ? `${orders} ta buyurtma` : "",
    shipments > 0 ? `${shipments} ta ombor chiqimi` : "",
    stock > 0 ? `${stock} ta tayyor mahsulot` : "",
    acts + settlements + payments > 0 ? `${acts + settlements + payments} ta moliyaviy hujjat` : "",
  ].filter(Boolean);
  if (parts.length > 0) {
    throw new Error(
      `"${existing.name}" mijozida bog'langan hujjatlar bor (${parts.join(", ")}). O'chirib bo'lmaydi — holatini "Inactive" qiling.`
    );
  }

  await db.delete(clients).where(eq(clients.id, existing.id));
  return { success: true };
}
