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
import { findLocationTextHits, replaceLocationText, unifiedWarehouseCode } from "@/db/dataTasks/unifyWarehouseNames";

const args = process.argv.slice(2).filter((a) => a !== "--apply");
const APPLY = process.argv.includes("--apply");
const [OLD_NAME, NEW_NAME] = args;

async function main() {
  if (!OLD_NAME || !NEW_NAME) {
    console.error('Foydalanish: rename-company-warehouse.ts "<eski nom>" "<yangi nom>" [--apply]');
    process.exit(1);
  }
  const all = await pgClient`select id, company_id, code, name from warehouses order by created_at`;
  console.log("Omborlar:");
  for (const w of all) console.log(`  ${w.code}  ${w.name}  company=${w.company_id}`);

  const targets = all.filter((w) => w.name === OLD_NAME);
  // Ombor yozuvi bo'lmasa ham, eski joy nomi (masalan, "Tayyor mahsulotlar ombori") matn sifatida almashtiriladi
  if (targets.length === 0) console.log("\nBu nomli ombor yo'q: faqat matnli qiymatlar almashtiriladi.");
  if (new Set(targets.map((w) => w.company_id)).size !== targets.length) {
    throw new Error("Bitta tashkilotda shu nomli bir nechta ombor bor.");
  }

  const hits = await findLocationTextHits(pgClient, OLD_NAME);

  console.log(`\n"${OLD_NAME}" -> "${NEW_NAME}"`);
  for (const w of targets) console.log(`  kod ${w.code} -> ${unifiedWarehouseCode(w.code)}`);
  for (const h of hits) console.log(`  ${h.table}.${h.column}${h.jsonb ? " (jsonb)" : ""}: ${h.count}`);

  if (!APPLY) {
    console.log("\nFaqat ko'rsatildi. Yozish uchun --apply qo'shing.");
    return;
  }

  await pgClient.begin(async (tx) => {
    for (const w of targets) {
      await tx`update warehouses set name = ${NEW_NAME}, code = ${unifiedWarehouseCode(w.code)}, updated_at = now() where id = ${w.id}`;
    }
    await replaceLocationText(tx, OLD_NAME, NEW_NAME, hits);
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
