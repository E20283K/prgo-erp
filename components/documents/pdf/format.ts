/** 1234567.5 → "1 234 567,5" (oddiy probel, shriftda albatta bor) */
export function fmtNum(n: number, maxFrac = 2): string {
  if (!Number.isFinite(n)) return "0";
  const neg = n < 0;
  const raw = Math.abs(n).toFixed(maxFrac);
  const fixed = raw.includes(".") ? raw.replace(/\.?0+$/, "") : raw;
  const [int, frac] = fixed.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${neg ? "-" : ""}${grouped}${frac ? `,${frac}` : ""}`;
}
