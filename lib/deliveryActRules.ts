// Schet-faktura tekshiruvlari: ekran va server bir xil qoidadan foydalanadi.

export interface DeliveryActLineInput {
  name?: string | null;
  quantity?: number | string | null;
}

/** Message for the first line without a name or a positive quantity, null when every line is complete. */
export function deliveryActLineProblem(items: DeliveryActLineInput[]): string | null {
  const index = items.findIndex((it) => !String(it.name || "").trim() || !(Number(it.quantity) > 0));
  return index === -1 ? null : `${index + 1}-qatorda mahsulot nomi va miqdorini kiriting.`;
}

/** Why the act cannot be saved (or posted), null when it can. Nothing is filled in on the user's behalf. */
export function deliveryActProblem(
  act: { customer?: string | null; totalAmount?: number; items?: DeliveryActLineInput[] },
  posting: boolean
): string | null {
  if (!String(act.customer || "").trim()) return "Kontragentni kiriting.";
  if (!act.items || act.items.length === 0) return "Kamida bitta qator kiriting.";
  const lineProblem = deliveryActLineProblem(act.items);
  if (lineProblem) return lineProblem;
  if (posting && !(Number(act.totalAmount) > 0)) return "Faktura summasi 0 dan katta bo'lishi kerak.";
  return null;
}
