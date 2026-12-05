import React from "react";
import { Document, Page, Text, View, Svg, Rect, StyleSheet } from "@react-pdf/renderer";
import { encodeCode128 } from "@/lib/barcode/code128";
import { fmtNum } from "@/components/documents/pdf/format";
import "@/components/documents/pdf/registerPdfFonts";

export type TradingLabelSize = "100x70" | "58x40";

const MM = 72 / 25.4;

export const LABEL_SIZES: Record<TradingLabelSize, { w: number; h: number }> = {
  "100x70": { w: 100 * MM, h: 70 * MM },
  "58x40": { w: 58 * MM, h: 40 * MM },
};

export interface TradingLabelItem {
  name: string;
  sku?: string;
  quantity: number;
  unit: string;
}

export interface TradingPackageLabelPDFProps {
  size: TradingLabelSize;
  copies: number;
  /** Shtrix-kodga yoziladigan qiymat (skaner shu bo'yicha qidiradi) */
  barcodeValue: string;
  docNo: string;
  date?: string;
  sellerName?: string;
  customer: string;
  customerTin?: string;
  items: TradingLabelItem[];
  grossWeightKg?: number;
  /** Qadoqlangan qutilar soni: har bir quti o'z shtrix-kodi bilan alohida stiker oladi */
  boxCount?: number;
}

/** N-quti shtrix-kodi: TRD-26-0001-B01 */
export function packageBoxBarcode(base: string, boxNo: number): string {
  return `${base}-B${String(boxNo).padStart(2, "0")}`;
}

function fmtDate(d?: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || "");
  return m ? `${m[3]}.${m[2]}.${m[1]}` : d || "";
}

function Barcode({ value, width, height }: { value: string; width: number; height: number }) {
  const { bars, totalModules } = encodeCode128(value);
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${totalModules} 100`} preserveAspectRatio="none">
      {bars.map(([x, w], i) => (
        <Rect key={i} x={x} y={0} width={w} height={100} fill="#000000" />
      ))}
    </Svg>
  );
}

export function TradingPackageLabelPDF(props: TradingPackageLabelPDFProps) {
  const { size, copies, barcodeValue, docNo, date, sellerName, customer, customerTin, items, grossWeightKg, boxCount } = props;
  const small = size === "58x40";
  const { w, h } = LABEL_SIZES[size];
  const pad = small ? 4 : 8;
  const maxItems = small ? 1 : 4;

  const byUnit = new Map<string, number>();
  for (const it of items) {
    const q = Number(it.quantity) || 0;
    if (!q) continue;
    byUnit.set(it.unit || "dona", (byUnit.get(it.unit || "dona") || 0) + q);
  }
  const totals = Array.from(byUnit.entries()).map(([u, q]) => `${fmtNum(q)} ${u}`);

  const s = StyleSheet.create({
    page: { fontFamily: "Roboto", color: "#000000", padding: pad, flexDirection: "column" },
    head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", borderBottomWidth: 0.75, borderBottomColor: "#000000", paddingBottom: small ? 2 : 3 },
    seller: { fontSize: small ? 6 : 7.5, fontWeight: "bold", textTransform: "uppercase", maxWidth: w * 0.62 },
    meta: { fontSize: small ? 5.5 : 6.5, textAlign: "right" },
    label: { fontSize: small ? 5 : 6, color: "#3f3f46", textTransform: "uppercase", marginTop: small ? 1.5 : 4 },
    customer: { fontSize: small ? 8 : 11, fontWeight: "bold" },
    tin: { fontSize: small ? 5.5 : 6.5 },
    items: { borderTopWidth: 0.5, borderTopColor: "#71717a", borderStyle: "dashed", marginTop: small ? 1.5 : 4, paddingTop: small ? 1 : 3 },
    itemRow: { flexDirection: "row", justifyContent: "space-between", fontSize: small ? 5.5 : 7, marginBottom: 0.5 },
    itemName: { flex: 1, paddingRight: 4 },
    more: { fontSize: small ? 5 : 6, color: "#52525b" },
    bottom: { marginTop: "auto", flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
    code: { fontSize: small ? 6 : 7.5, fontWeight: "bold", letterSpacing: 1, textAlign: "center", marginTop: 1 },
    totalLabel: { fontSize: small ? 5 : 6, color: "#3f3f46", textAlign: "right" },
    total: { fontSize: small ? 7 : 9, fontWeight: "bold", textAlign: "right" },
    weight: { fontSize: small ? 5.5 : 7, textAlign: "right" },
  });

  // Kichik stikerda shtrix-kod butun kenglikni egallaydi: chiziqlar termoprinterda o'qiladigan qalinlikda qoladi
  const barcodeW = small ? w - pad * 2 : w * 0.58;
  const barcodeH = small ? 19 : 34;
  const totalsLine = [...totals, grossWeightKg && grossWeightKg > 0 ? `${fmtNum(grossWeightKg)} kg` : ""]
    .filter(Boolean)
    .join(" · ");
  const copiesPerLabel = Math.max(1, Math.min(200, Math.floor(copies) || 1));
  const boxes = boxCount && boxCount > 0 ? Math.min(99, Math.floor(boxCount)) : 0;
  const labels: Array<{ code: string; mark: string }> = [];
  if (boxes > 0) {
    for (let b = 1; b <= boxes; b++) {
      for (let c = 0; c < copiesPerLabel; c++) labels.push({ code: packageBoxBarcode(barcodeValue, b), mark: `Quti ${b}/${boxes}` });
    }
  } else {
    for (let c = 0; c < copiesPerLabel; c++) {
      labels.push({ code: barcodeValue, mark: copiesPerLabel > 1 ? `${c + 1} / ${copiesPerLabel}` : "" });
    }
  }

  return (
    <Document title={`Stiker ${docNo}`} creator="PrintGoo ERP">
      {labels.map(({ code, mark }, idx) => (
        <Page key={idx} size={[w, h]} style={s.page}>
          {/* Stiker o'lchami qat'iy: mazmun sig'masa ortiqchasi kesiladi, yangi sahifa ochilmaydi */}
          <View style={{ height: h - pad * 2, overflow: "hidden", flexDirection: "column" }} wrap={false}>
          <View style={s.head}>
            <Text style={s.seller}>{sellerName || "—"}</Text>
            <View>
              <Text style={s.meta}>{docNo}</Text>
              {date ? <Text style={s.meta}>{fmtDate(date)}</Text> : null}
              {mark ? <Text style={[s.meta, { fontWeight: "bold" }]}>{mark}</Text> : null}
            </View>
          </View>

          <Text style={s.label}>Xaridor</Text>
          <Text style={[s.customer, { maxLines: 1, textOverflow: "ellipsis" }]}>{customer || "—"}</Text>
          {customerTin && !small ? <Text style={s.tin}>STIR: {customerTin}</Text> : null}

          {items.length > 0 ? (
            <View style={s.items}>
              {items.slice(0, maxItems).map((it, i) => (
                <View key={i} style={s.itemRow}>
                  <Text style={[s.itemName, { maxLines: 1, textOverflow: "ellipsis" }]}>{it.name}</Text>
                  <Text style={{ fontWeight: "bold" }}>
                    {fmtNum(Number(it.quantity) || 0)} {it.unit}
                  </Text>
                </View>
              ))}
              {items.length > maxItems ? <Text style={s.more}>+ yana {items.length - maxItems} ta pozitsiya</Text> : null}
            </View>
          ) : null}

          {small ? (
            <View style={{ marginTop: "auto" }}>
              <Text style={[s.weight, { textAlign: "left", fontWeight: "bold", marginBottom: 1.5 }]}>
                Jami: {totalsLine || "—"}
              </Text>
              <Barcode value={code} width={barcodeW} height={barcodeH} />
              <Text style={s.code}>{encodeCode128(code).text}</Text>
            </View>
          ) : (
            <View style={s.bottom}>
              <View style={{ width: barcodeW }}>
                <Barcode value={code} width={barcodeW} height={barcodeH} />
                <Text style={s.code}>{encodeCode128(code).text}</Text>
              </View>
              <View>
                <Text style={s.totalLabel}>Jami</Text>
                {totals.length === 0 ? <Text style={s.total}>—</Text> : totals.map((t) => <Text key={t} style={s.total}>{t}</Text>)}
                {grossWeightKg && grossWeightKg > 0 ? <Text style={s.weight}>{fmtNum(grossWeightKg)} kg</Text> : null}
              </View>
            </View>
          )}
          </View>
        </Page>
      ))}
    </Document>
  );
}
