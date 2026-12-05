/**
 * A packed box's warehouse state (handed, in_stock, dispatched) is set only by the server:
 * the hand-over, the warehouse receipt and the shipment. A save of the order keeps those
 * states as stored, so a stale tab cannot hand boxes over twice, take one back, or drop it.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Box = Record<string, any>;

const WAREHOUSE_FIELDS = ["status", "handedOverAt", "receivedAt", "shipmentId"] as const;

/** A box the shop still holds and may hand over. */
export function isReadyBox(box: Box | null | undefined): boolean {
  return !!box && (!box.status || box.status === "ready");
}

function withStoredWarehouseState(box: Box, stored: Box | undefined): Box {
  // A box past the shop is the warehouse's: its quantity is in the FG record, so it stays as stored.
  if (stored && !isReadyBox(stored)) return stored;
  const next: Box = { ...box };
  for (const f of WAREHOUSE_FIELDS) delete next[f];
  return { ...next, status: "ready" };
}

/**
 * Merges the packaging the client sends with the one stored: the client edits the boxes still
 * in the shop, the server owns every box past it. Those stay even when the client left them out.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mergeWarehouseBoxStates(incoming: any, existing: any): any {
  const next = incoming || {};
  if (!Array.isArray(next.boxes)) return next;
  const storedBoxes: Box[] = existing && Array.isArray(existing.boxes) ? existing.boxes : [];
  const stored = new Map<string, Box>(storedBoxes.map((b) => [String(b.id), b]));
  const boxes = next.boxes.map((box: Box) => withStoredWarehouseState(box, stored.get(String(box.id))));
  const kept = new Set(boxes.map((b: Box) => String(b.id)));
  for (const b of storedBoxes) {
    if (!kept.has(String(b.id)) && !isReadyBox(b)) boxes.push(b);
  }
  return { ...next, boxes };
}
