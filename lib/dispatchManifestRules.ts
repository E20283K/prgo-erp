/**
 * Reysga chiqim biriktirish va reys holati qoidalari.
 * Modal va server bir xil tekshiradi, shuning uchun bu faylda baza importlari yo'q.
 */
const ATTACHABLE_SHIPMENT_STATUSES = ["Draft", "Reserved", "Picking", "Packed"];

export type ManifestStatus = "Draft" | "Loading" | "Dispatched" | "Delivered" | "Cancelled";

export const MANIFEST_STATUS_LABELS: Record<ManifestStatus, string> = {
  Draft: "Qoralama",
  Loading: "Yuklanmoqda",
  Dispatched: "Yo'lda",
  Delivered: "Yetkazildi",
  Cancelled: "Bekor qilingan",
};

export const SHIPMENT_STATUS_LABELS: Record<string, string> = {
  Draft: "Qoralama",
  Reserved: "Band",
  Picking: "Terilmoqda",
  Packed: "Tayyor",
  Dispatched: "Jo'natilgan",
  "In Transit": "Yo'lda",
  Delivered: "Yetkazilgan",
  Cancelled: "Bekor",
};

/** Chiqimni reysga yangi biriktirishga to'siq (shu reysdagi chiqimlarga qo'llanmaydi) */
export function attachBlockReason(shipment: { status?: string | null; manifestId?: string | null }): string | null {
  if (shipment.manifestId) return "boshqa reysga biriktirilgan";
  if (!ATTACHABLE_SHIPMENT_STATUSES.includes(shipment.status || "Draft")) {
    return "jo'natilgan, yetkazilgan yoki bekor qilingan";
  }
  return null;
}

/** Qoldiqdan yechilgan chiqim: reysdan olib tashlab bo'lmaydi */
export function isPostedShipmentStatus(status: string | null | undefined): boolean {
  return status === "Dispatched" || status === "In Transit" || status === "Delivered";
}

/** Shu holatlarda biriktirilgan chiqimlar ham o'tkaziladi (qoldiqdan yechiladi) */
export function isPostingManifestStatus(status: string | null | undefined): boolean {
  return status === "Dispatched" || status === "Delivered";
}

/** Yetkazilgan va bekor qilingan reys yakuniy: o'zgartirilmaydi */
export function isLockedManifestStatus(status: string | null | undefined): boolean {
  return status === "Delivered" || status === "Cancelled";
}

/**
 * Reys holatini o'zgartirishga to'siq.
 * `current` — bazadagi holat (yangi reysda null), `hasPosted` — reysda qoldiqdan yechilgan chiqim bor.
 */
export function manifestChangeBlockReason(current: string | null, next: string, hasPosted: boolean): string | null {
  if (current === "Delivered") return "Yetkazilgan reys o'zgartirilmaydi.";
  if (current === "Cancelled") return "Bekor qilingan reys o'zgartirilmaydi.";
  if (next === "Cancelled") {
    if (!current) return "Yangi reys bekor qilingan holatda yaratilmaydi.";
    if (hasPosted) return "Reysda jo'natilgan chiqim bor. Avval chiqimni storno qiling.";
  }
  if (current === "Dispatched" && hasPosted && !isPostingManifestStatus(next)) {
    return "Jo'natilgan reysni ortga qaytarib bo'lmaydi. Avval chiqimlarni storno qiling.";
  }
  return null;
}

/** Holat ro'yxatida tanlash mumkin bo'lgan qiymatlar; bekor qilish alohida tugma orqali */
export function selectableManifestStatuses(current: string | null, hasPosted: boolean): ManifestStatus[] {
  if (current && isLockedManifestStatus(current)) return [current as ManifestStatus];
  return (["Draft", "Loading", "Dispatched", "Delivered"] as const).filter(
    (next) => !manifestChangeBlockReason(current, next, hasPosted)
  );
}

/** Reysni jo'natish uchun to'ldirilishi shart bo'lgan, lekin bo'sh maydonlar */
export function missingDispatchFields(manifest: { vehiclePlate?: string | null; driverName?: string | null }): string[] {
  const missing: string[] = [];
  if (!manifest.vehiclePlate?.trim()) missing.push("davlat raqami");
  if (!manifest.driverName?.trim()) missing.push("haydovchi");
  return missing;
}
