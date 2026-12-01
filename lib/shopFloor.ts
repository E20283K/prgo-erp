/**
 * Sex ombori — sexda turgan, hali buyurtmaga berilmagan xomashyo (paddon, pachka).
 * Ombor → Sex ko'chirish buyurtmaga bog'lanmaydi; buyurtmaga berish va sarf shu qoldiqdan bo'ladi.
 * Qoldiq `warehouse_stock_balances` da shu lokatsiya nomi bilan yuritiladi.
 */
export const SHOP_LOCATION = "Sex";

export const isShopLocation = (name?: string | null) =>
  (name || "").trim().toLowerCase() === SHOP_LOCATION.toLowerCase();
