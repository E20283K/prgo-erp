/**
 * Sanalmagan qog'ozni tarozida tortib varaq soniga o'tkazish.
 * varaq = kg × 1000 / (g/m² × eni_m × bo'yi_m). Namlik va gramaj farqi sabab ±2–3% xato bo'lishi mumkin —
 * paddon yorlig'idagi son bo'lsa, o'sha ustun.
 */

/** "700×1000", "700x1000 mm", "70*100" (sm) → [eni_mm, bo'yi_mm]; o'qib bo'lmasa null. */
export function parseFormatMm(format?: string | null): [number, number] | null {
  const m = (format || "").match(/(\d+(?:[.,]\d+)?)\s*[x×х*]\s*(\d+(?:[.,]\d+)?)/i);
  if (!m) return null;
  let w = Number(m[1].replace(",", "."));
  let h = Number(m[2].replace(",", "."));
  if (!(w > 0) || !(h > 0)) return null;
  // 70×100 kabi yozuv — santimetr
  if (w < 200 && h < 200 && !/mm/i.test(format || "")) {
    w *= 10;
    h *= 10;
  }
  return [w, h];
}

/** Gramaj: katalogdagi qiymat, bo'lmasa nomidan ("150g", "350gsm", "80 g/m²"). */
export function gsmOf(grammage?: number | null, name?: string | null): number {
  if (grammage && grammage > 0) return grammage;
  const m = (name || "").match(/(\d{2,4})\s*(?:gsm|g\/m|g\b|gr\b|г)/i);
  return m ? Number(m[1]) : 0;
}

/** Bir varaq og'irligi, gramm; ma'lumot yetmasa 0. */
export function sheetWeightG(gsm: number, format?: string | null): number {
  const f = parseFormatMm(format);
  if (!f || !(gsm > 0)) return 0;
  return (gsm * f[0] * f[1]) / 1e6;
}

/** Bir katta varaqdan nechta kichik varaq chiqadi (ikkala yo'nalishda, ko'pi olinadi); o'qib bo'lmasa 0. */
export function piecesPerSheet(parentFormat?: string | null, childFormat?: string | null): number {
  const p = parseFormatMm(parentFormat);
  const c = parseFormatMm(childFormat);
  if (!p || !c) return 0;
  const fit = (W: number, H: number, w: number, h: number) => Math.floor(W / w + 1e-9) * Math.floor(H / h + 1e-9);
  return Math.max(fit(p[0], p[1], c[0], c[1]), fit(p[0], p[1], c[1], c[0]));
}

/** "700×1000" → "700x1000" (SKU va taqqoslash uchun); o'qib bo'lmasa "". */
export function normalizeFormat(format?: string | null): string {
  const f = parseFormatMm(format);
  return f ? `${Math.round(f[0])}x${Math.round(f[1])}` : "";
}

/** Tarozidagi kg → varaq soni (butun); hisoblab bo'lmasa null. */
export function sheetsFromKg(kg: number, gsm: number, format?: string | null): number | null {
  const g = sheetWeightG(gsm, format);
  if (!(g > 0) || !(kg > 0)) return null;
  return Math.round((kg * 1000) / g);
}
