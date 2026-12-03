/**
 * Har bir tashkilotda bitta ombor: ombor va u nom bilan yozilgan barcha joylar "Ombor" deb nomlanadi.
 *
 * Ombor nomi qoldiq va hujjat jadvallarida matn sifatida saqlanadi (location_name, from_location_name,
 * delivery_acts.warehouse, hujjat jsonb'lari ...), shuning uchun nom hamma joyda bitta tranzaksiyada almashadi:
 *   - tashkilotlarning omborlari (nomi "Ombor" bo'lmasa), kodidagi "-RAW" / "-FG" olib tashlanadi;
 *   - ilgari kodda zaxira sifatida yozilgan nomlar (LEGACY_LOCATION_NAMES).
 * Matnli ustunlar faqat qiymat aynan teng bo'lganda, jsonb ustunlar faqat aynan shu satr qiymati ("…")
 * bo'lganda yangilanadi. Nomida "ombor" so'zi bo'lmagan ombor nomi (masalan, tashkilot nomi bilan bir xil)
 * faqat joy ustunlarida (LOCATION_COLUMNS) almashtiriladi. "Sex" va stanok kodlari o'zgarmaydi.
 *
 * Xavfsizlik: tashkilotda bir nechta ombor bo'lsa yoki nom almashganda bir SKU'ning ikki qoldiq qatori
 * bitta joyga tushib qolsa, hech narsa yozilmaydi — xato beriladi (qo'lda hal qilish kerak).
 */
import type postgres from "postgres";

export const UNIFIED_WAREHOUSE_NAME = "Ombor";

/** Ilgari kod ombor ko'rsatilmaganda yozgan nomlar */
export const LEGACY_LOCATION_NAMES = [
  "Xomashyo ombori",
  "Tayyor mahsulotlar ombori",
  "Tayyor Mahsulot Ombori",
  "Asosiy ombor",
  "Asosiy Ombor",
  "Asosiy Ombor (Tayyor Mahsulot)",
  "Asosiy Xomashyo Ombori",
  "Savdo ombori",
];

const SHOP_LOCATION = "Sex";

/** Ombor nomi joy sifatida yoziladigan ustunlar */
const LOCATION_COLUMNS = new Set([
  "warehouse_stock_balances.location_name",
  "warehouse_finished_goods.location_name",
  "warehouse_receipts.location_name",
  "warehouse_shipments.from_location_name",
  "warehouse_movements.from_location_name",
  "warehouse_movements.to_location_name",
  "warehouse_inventory_counts.location_name",
  "delivery_acts.warehouse",
]);

type Sql = postgres.Sql | postgres.TransactionSql;

export interface LocationTextHit {
  table: string;
  column: string;
  jsonb: boolean;
  count: number;
}

const ident = (s: string) => `"${s.replace(/"/g, '""')}"`;
export const unifiedWarehouseCode = (code: string) => code.replace(/-(RAW|FG)(?=-|$)/i, "");

async function textColumns(sql: Sql) {
  return sql<{ table_name: string; column_name: string; data_type: string }[]>`
    select c.table_name, c.column_name, c.data_type
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
      and c.data_type in ('character varying', 'text', 'jsonb')`;
}

/** `oldName` matn sifatida yozilgan ustunlar (warehouses.name bundan mustasno) */
export async function findLocationTextHits(sql: Sql, oldName: string): Promise<LocationTextHit[]> {
  const quoted = JSON.stringify(oldName);
  const hits: LocationTextHit[] = [];
  for (const c of await textColumns(sql)) {
    if (c.table_name === "warehouses" && c.column_name === "name") continue;
    const t = ident(c.table_name);
    const col = ident(c.column_name);
    const jsonb = c.data_type === "jsonb";
    const [{ n }] = jsonb
      ? await sql.unsafe(`select count(*)::int as n from ${t} where strpos(${col}::text, $1) > 0`, [quoted])
      : await sql.unsafe(`select count(*)::int as n from ${t} where ${col} = $1`, [oldName]);
    if (n > 0) hits.push({ table: c.table_name, column: c.column_name, jsonb, count: n });
  }
  return hits;
}

/** `findLocationTextHits` topgan ustunlarda `oldName` → `newName` */
export async function replaceLocationText(sql: Sql, oldName: string, newName: string, hits: LocationTextHit[]) {
  const quoted = JSON.stringify(oldName);
  const newQuoted = JSON.stringify(newName);
  for (const h of hits) {
    const t = ident(h.table);
    const col = ident(h.column);
    if (h.jsonb) {
      await sql.unsafe(
        `update ${t} set ${col} = replace(${col}::text, $1, $2)::jsonb where strpos(${col}::text, $1) > 0`,
        [quoted, newQuoted]
      );
    } else {
      await sql.unsafe(`update ${t} set ${col} = $2 where ${col} = $1`, [oldName, newName]);
    }
  }
}

/**
 * Asosiy ish: `sql` tranzaksiya bo'lishi kerak (xato bo'lsa hammasi qaytariladi).
 * Qaytaradi: almashtirilgan nomlar va yangilangan qatorlar soni.
 */
export async function unifyWarehouseNamesIn(sql: Sql, log: (line: string) => void = console.log) {
  const all = await sql<{ id: string; company_id: string; code: string; name: string }[]>`
    select id, company_id, code, name from warehouses order by created_at`;

  const perCompany = new Map<string, number>();
  for (const w of all) perCompany.set(w.company_id, (perCompany.get(w.company_id) || 0) + 1);
  const multi = [...perCompany.entries()].filter(([, n]) => n > 1);
  if (multi.length > 0) {
    throw new Error(`Bir nechta omborli tashkilotlar bor (${multi.map(([id, n]) => `${id}: ${n}`).join(", ")}) — qo'lda birlashtiring.`);
  }

  const names = new Set<string>(LEGACY_LOCATION_NAMES);
  for (const w of all) names.add(w.name);
  names.delete(UNIFIED_WAREHOUSE_NAME);
  names.delete(SHOP_LOCATION);
  const oldNames = [...names];

  // Bir SKU'ning qoldig'i ikki eski nom ostida bo'lsa, birlashtirishda unique (company, location, sku) buziladi
  const [{ n: clashes }] = await sql<{ n: number }[]>`
    select count(*)::int as n from (
      select company_id, sku from warehouse_stock_balances
      where location_name = any(${[...oldNames, UNIFIED_WAREHOUSE_NAME]})
      group by company_id, sku having count(*) > 1
    ) x`;
  if (clashes > 0) {
    throw new Error(`${clashes} ta SKU qoldig'i bir nechta ombor nomi ostida — qo'lda birlashtiring.`);
  }

  let rows = 0;
  for (const w of all) {
    const code = unifiedWarehouseCode(w.code);
    if (w.name === UNIFIED_WAREHOUSE_NAME && code === w.code) continue;
    await sql`update warehouses set name = ${UNIFIED_WAREHOUSE_NAME}, code = ${code}, updated_at = now() where id = ${w.id}`;
    log(`ombor ${w.code} "${w.name}" -> ${code} "${UNIFIED_WAREHOUSE_NAME}"`);
  }
  for (const oldName of oldNames) {
    const anyColumn = /ombor/i.test(oldName);
    const hits = (await findLocationTextHits(sql, oldName)).filter(
      (h) => anyColumn || LOCATION_COLUMNS.has(`${h.table}.${h.column}`)
    );
    if (hits.length === 0) continue;
    await replaceLocationText(sql, oldName, UNIFIED_WAREHOUSE_NAME, hits);
    for (const h of hits) {
      rows += h.count;
      log(`"${oldName}" -> "${UNIFIED_WAREHOUSE_NAME}": ${h.table}.${h.column}${h.jsonb ? " (jsonb)" : ""} ${h.count}`);
    }
  }
  return { renamed: oldNames, rows };
}

export async function unifyWarehouseNames(client: postgres.Sql, log: (line: string) => void = console.log) {
  return client.begin((tx) => unifyWarehouseNamesIn(tx, log));
}
