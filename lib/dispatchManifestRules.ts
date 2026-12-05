/**
 * Reysga chiqim biriktirish va reysni jo'natish qoidalari.
 * Modal va server bir xil tekshiradi, shuning uchun bu faylda baza importlari yo'q.
 */
const ATTACHABLE_SHIPMENT_STATUSES = ["Draft", "Reserved", "Picking", "Packed"];

/** Chiqimni reysga yangi biriktirishga to'siq (shu reysdagi chiqimlarga qo'llanmaydi) */
export function attachBlockReason(shipment: { status?: string | null; manifestId?: string | null }): string | null {
  if (shipment.manifestId) return "boshqa reysga biriktirilgan";
  if (!ATTACHABLE_SHIPMENT_STATUSES.includes(shipment.status || "Draft")) {
    return "jo'natilgan, yetkazilgan yoki bekor qilingan";
  }
  return null;
}

/** Shu holatlarda biriktirilgan chiqimlar ham o'tkaziladi (qoldiqdan yechiladi) */
export function isPostingManifestStatus(status: string | null | undefined): boolean {
  return status === "Dispatched" || status === "Delivered";
}

/** Reysni jo'natish uchun to'ldirilishi shart bo'lgan, lekin bo'sh maydonlar */
export function missingDispatchFields(manifest: { vehiclePlate?: string | null; driverName?: string | null }): string[] {
  const missing: string[] = [];
  if (!manifest.vehiclePlate?.trim()) missing.push("davlat raqami");
  if (!manifest.driverName?.trim()) missing.push("haydovchi");
  return missing;
}
