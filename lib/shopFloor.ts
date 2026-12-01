/**
 * Sex ombori — sexda turgan, hali buyurtmaga berilmagan xomashyo (paddon, pachka).
 * Ombor → Sex ko'chirish buyurtmaga bog'lanmaydi; buyurtmaga berish va sarf shu qoldiqdan bo'ladi.
 * Qoldiq `warehouse_stock_balances` da shu lokatsiya nomi bilan yuritiladi.
 */
export const SHOP_LOCATION = "Sex";

/** Sex inventarizatsiyasida me'yoriy farq (tortish xatosi, namlik): ±2% gacha "me'yor" */
export const SHOP_COUNT_TOLERANCE = 0.02;

/** Farq ulushi (−0.05 = 5% kamomad); dasturdagi qoldiq 0 bo'lsa va farq bor — ±1 */
export function varianceRatio(systemQty: number, actualQty: number): number {
  const diff = actualQty - systemQty;
  if (Math.abs(diff) < 1e-9) return 0;
  if (!(systemQty > 0)) return diff > 0 ? 1 : -1;
  return diff / systemQty;
}

export const isShopLocation = (name?: string | null) =>
  (name || "").trim().toLowerCase() === SHOP_LOCATION.toLowerCase();
