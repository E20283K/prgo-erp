/**
 * Tashkilotlarning yagona omborini qayta nomlaydi (shu nomdagi barcha omborlar). Ombor nomi qoldiq va hujjat
 * jadvallarida matn sifatida saqlanadi (location_name, from_location_name, ...), shuning uchun nom hamma joyda
 * bir tranzaksiyada almashadi. Matnli ustunlar faqat nom aynan teng bo'lganda, jsonb ustunlar faqat aynan shu
 * qiymat ("…") bo'lganda yangilanadi. Kodlardagi "-RAW" / "-FG" qismi olib tashlanadi (WH-RAW-PRINTGOO → WH-PRINTGOO).
 *
 *   npx tsx scripts/rename-company-warehouse.ts "Xomashyo ombori" "Ombor"            # faqat ko'rsatish
 *   npx tsx scripts/rename-company-warehouse.ts "Xomashyo ombori" "Ombor" --apply    # yozish
 */
import "dotenv/config";
import { pgClient } from "@/db";

const args = process.argv.slice(2).filter((a) => a !== "--apply");
const APPLY = process.argv.includes("--apply");
const [OLD_NAME, NEW_NAME] = args;

const ident = (s: string) => `"${s.replace(/"/g, '""')}"`;
const newCode = (code: string) => code.replace(/-(RAW|FG)(?=-|$)/i, "");

async function main() {
  if (!OLD_NAME || !NEW_NAME) {
    console.error('Foydalanish: rename-company-warehouse.ts "<eski nom>" "<yangi nom>" [--apply]');
    process.exit(1);
  }
  const all = await pgClient`select id, company_id, code, name, type from warehouses order by created_at`;
  console.log("Omborlar:");
  for (const w of all) console.log(`  ${w.code}  ${w.name}  (${w.type})  company=${w.company_id}`);

  const targets = all.filter((w) => w.name === OLD_NAME);
  // Ombor yozuvi bo'lmasa ham, eski joy nomi (masalan, "Tayyor mahsulotlar ombori") matn sifatida almashtiriladi
  if (targets.length === 0) console.log("\nBu nomli ombor yo'q: faqat matnli qiymatlar almashtiriladi.");
  if (new Set(targets.map((w) => w.company_id)).size !== targets.length) {
    throw new Error("Bitta tashkilotda shu nomli bir nechta ombor bor.");
  }

  const cols = await pgClient`
    select c.table_name, c.column_name, c.data_type
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
      and c.data_type in ('character varying', 'text', 'jsonb')`;

  const quoted = JSON.stringify(OLD_NAME);
  const hits: { table: string; column: string; jsonb: boolean; count: number }[] = [];
  for (const c of cols) {
    if (c.table_name === "warehouses" && c.column_name === "name") continue;
    const t = ident(c.table_name);
    const col = ident(c.column_name);
    const jsonb = c.data_type === "jsonb";
    const [{ n }] = jsonb
      ? await pgClient.unsafe(`select count(*)::int as n from ${t} where strpos(${col}::text, $1) > 0`, [quoted])
      : await pgClient.unsafe(`select count(*)::int as n from ${t} where ${col} = $1`, [OLD_NAME]);
    if (n > 0) hits.push({ table: c.table_name, column: c.column_name, jsonb, count: n });
  }

  console.log(`\n"${OLD_NAME}" -> "${NEW_NAME}"`);
  for (const w of targets) console.log(`  kod ${w.code} -> ${newCode(w.code)}`);
  for (const h of hits) console.log(`  ${h.table}.${h.column}${h.jsonb ? " (jsonb)" : ""}: ${h.count}`);

  if (!APPLY) {
    console.log("\nFaqat ko'rsatildi. Yozish uchun --apply qo'shing.");
    return;
  }

  const newQuoted = JSON.stringify(NEW_NAME);
  await pgClient.begin(async (tx) => {
    for (const w of targets) {
      await tx.unsafe(`update warehouses set name = $1, code = $2, type = 'general', updated_at = now() where id = $3`, [
        NEW_NAME,
        newCode(w.code),
        w.id,
      ]);
    }
    for (const h of hits) {
      const t = ident(h.table);
      const col = ident(h.column);
      if (h.jsonb) {
        await tx.unsafe(
          `update ${t} set ${col} = replace(${col}::text, $1, $2)::jsonb where strpos(${col}::text, $1) > 0`,
          [quoted, newQuoted]
        );
      } else {
        await tx.unsafe(`update ${t} set ${col} = $2 where ${col} = $1`, [OLD_NAME, NEW_NAME]);
      }
    }
  });
  console.log("\nYozildi.");
}

main()
  .then(() => pgClient.end())
  .catch(async (e) => {
    console.error(e);
    await pgClient.end();
    process.exit(1);
  });
