/**
 * Code 128 (B to'plami) kodlovchisi: skaner o'qiydigan haqiqiy shtrix-kod.
 * Natija — modul kengliklari ketma-ketligi (qora, oq, qora, ...), boshi va
 * oxirida 10 modullik bo'sh joy bilan.
 */

// 0..106 belgilarining chiziq/oraliq kengliklari (106 — STOP, 7 element)
const PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

const START_B = 104;
const STOP = 106;
export const CODE128_QUIET_ZONE = 10;

export interface Code128Result {
  /** Shtrix-kodga yozilgan matn (faqat ASCII 32..126) */
  text: string;
  /** Qora chiziqlar: [boshlanish moduli, kenglik] */
  bars: Array<[number, number]>;
  /** Bo'sh joy bilan birga umumiy modullar soni */
  totalModules: number;
}

/** ASCII 32..126 dan tashqari belgilar olib tashlanadi */
export function sanitizeCode128(value: string): string {
  return Array.from(value || "")
    .filter((ch) => {
      const c = ch.charCodeAt(0);
      return c >= 32 && c <= 126;
    })
    .join("");
}

export function encodeCode128(value: string): Code128Result {
  const text = sanitizeCode128(value);
  const codes = [START_B, ...Array.from(text).map((ch) => ch.charCodeAt(0) - 32)];
  const checksum = codes.reduce((sum, code, i) => sum + code * (i === 0 ? 1 : i), 0) % 103;
  codes.push(checksum, STOP);

  const bars: Array<[number, number]> = [];
  let x = CODE128_QUIET_ZONE;
  for (const code of codes) {
    const pattern = PATTERNS[code];
    for (let i = 0; i < pattern.length; i++) {
      const w = Number(pattern[i]);
      if (i % 2 === 0) bars.push([x, w]);
      x += w;
    }
  }
  return { text, bars, totalModules: x + CODE128_QUIET_ZONE };
}
