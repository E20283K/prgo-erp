import React from "react";
import { Document, Page, Text, View, StyleSheet, Font } from "@react-pdf/renderer";
import type { CompanyRecord, WarehouseShipmentRecord } from "@/store/workspaceStore";

// Lotin, o'zbek va kirill harflarini qamrab oluvchi lokal shrift
Font.register({
  family: "Roboto",
  fonts: [
    { src: "/fonts/Roboto-Regular.ttf", fontWeight: "normal" },
    { src: "/fonts/Roboto-Bold.ttf", fontWeight: "bold" },
  ],
});
// So'zlarni bo'g'inlarga bo'lmaslik
Font.registerHyphenationCallback((word) => [word]);

const BORDER = "#a1a1aa";
const MUTED = "#52525b";

const s = StyleSheet.create({
  page: { fontFamily: "Roboto", fontSize: 8.5, color: "#09090b", paddingTop: 28, paddingBottom: 40, paddingHorizontal: 32 },
  headRow: { flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: "#09090b", paddingBottom: 6 },
  companyName: { fontSize: 11, fontWeight: "bold", textTransform: "uppercase" },
  muted: { color: MUTED },
  title: { fontSize: 12, fontWeight: "bold", textAlign: "center", marginTop: 12, textTransform: "uppercase" },
  subtitle: { textAlign: "center", marginTop: 2, marginBottom: 10, color: MUTED },
  parties: { flexDirection: "row", borderWidth: 0.75, borderColor: BORDER, marginBottom: 10 },
  partyCol: { flex: 1, padding: 6 },
  partyColDivider: { borderLeftWidth: 0.75, borderLeftColor: BORDER },
  partyHead: { fontSize: 7, fontWeight: "bold", color: MUTED, textTransform: "uppercase", marginBottom: 3 },
  kv: { flexDirection: "row", marginBottom: 1.5 },
  k: { width: 58, color: MUTED },
  v: { flex: 1 },
  table: { borderWidth: 0.75, borderColor: BORDER },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#d4d4d8" },
  th: { backgroundColor: "#f4f4f5", fontWeight: "bold", fontSize: 7.5, borderBottomWidth: 0.75, borderBottomColor: BORDER },
  td: { paddingVertical: 3, paddingHorizontal: 4, borderRightWidth: 0.5, borderRightColor: "#d4d4d8" },
  tfoot: { flexDirection: "row", backgroundColor: "#f4f4f5", fontWeight: "bold" },
  right: { textAlign: "right" },
  center: { textAlign: "center" },
  note: { marginTop: 8, fontSize: 8 },
  signs: { flexDirection: "row", marginTop: 26, gap: 24 },
  signCol: { flex: 1 },
  signLabel: { fontWeight: "bold", marginBottom: 14 },
  signLine: { borderBottomWidth: 0.75, borderBottomColor: "#09090b", marginBottom: 2 },
  signHint: { fontSize: 6.5, color: "#71717a" },
  footer: { position: "absolute", bottom: 18, left: 32, right: 32, flexDirection: "row", justifyContent: "space-between", fontSize: 6.5, color: "#71717a" },
});

// Ustun kengliklari (jami 100%)
const COLS = {
  no: "5%",
  name: "37%",
  unit: "8%",
  qty: "11%",
  price: "13%",
  sum: "15%",
  pack: "11%",
} as const;

/** 1234567.5 → "1 234 567,5" (oddiy probel, shriftda albatta bor) */
export function fmtNum(n: number, maxFrac = 2): string {
  if (!Number.isFinite(n)) return "0";
  const neg = n < 0;
  const fixed = Math.abs(n).toFixed(maxFrac).replace(/\.?0+$/, "");
  const [int, frac] = fixed.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${neg ? "-" : ""}${grouped}${frac ? `,${frac}` : ""}`;
}

/** "2026-11-12" → "12.11.2026" */
function fmtDate(d?: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || "");
  return m ? `${m[3]}.${m[2]}.${m[1]}` : d || "—";
}

const TITLES: Record<string, string> = {
  BranchTransfer: "Filiallararo yuk xati",
  Outsourcing: "Subpudrat yuk xati",
  VendorReturn: "Qaytarish yuk xati",
  MaterialSale: "Tovar-transport yuk xati",
  CustomerDelivery: "Tovar-transport yuk xati",
};

const STATUS_LABELS: Record<WarehouseShipmentRecord["status"], string> = {
  Draft: "Qoralama",
  Reserved: "Band qilingan",
  Picking: "Yig'ilmoqda",
  Packed: "Tayyor yuk",
  Dispatched: "Chiqarilgan",
  "In Transit": "Yo'lda",
  Delivered: "Yetkazilgan",
  Cancelled: "Bekor qilingan",
};

function KV({ k, v }: { k: string; v?: string | number | null }) {
  const val = v === undefined || v === null || String(v).trim() === "" || v === "—" ? "—" : String(v);
  return (
    <View style={s.kv}>
      <Text style={s.k}>{k}</Text>
      <Text style={s.v}>{val}</Text>
    </View>
  );
}

export interface ShipmentWaybillPDFProps {
  doc: WarehouseShipmentRecord;
  company: CompanyRecord | null;
  warehouseLabel: string;
  shipmentTypeLabel: string;
  generatedAt: string;
}

export function ShipmentWaybillPDF({ doc, company, warehouseLabel, shipmentTypeLabel, generatedAt }: ShipmentWaybillPDFProps) {
  const items = (doc.items || []).filter((it) => (Number(it.shippedQty) || 0) > 0 || it.name);
  const rowSum = (it: (typeof items)[number]) =>
    Number(it.totalPrice) || (Number(it.shippedQty) || 0) * (Number(it.unitPrice) || 0);
  const totalAmount = items.reduce((a, it) => a + (rowSum(it) || 0), 0);
  const totalPackages = items.reduce((a, it) => a + (Number(it.packageCount) || 0), 0);

  const qtyByUnit = new Map<string, number>();
  for (const it of items) {
    const q = Number(it.shippedQty) || 0;
    if (!q) continue;
    const u = it.unit || doc.unit || "dona";
    qtyByUnit.set(u, (qtyByUnit.get(u) || 0) + q);
  }
  const qtySummary = Array.from(qtyByUnit.entries())
    .map(([u, q]) => `${fmtNum(q)} ${u}`)
    .join(", ");
  const singleUnit = qtyByUnit.size === 1 ? Array.from(qtyByUnit.keys())[0] : null;

  const companyName = company?.legalName || company?.name || doc.companyName || "";
  const docNo = doc.id;
  const transport =
    doc.deliveryMode === "self"
      ? "Mijoz olib ketadi"
      : doc.deliveryMode === "courier"
      ? "Kuryer"
      : doc.deliveryMode === "manifest"
      ? "Reys bo'yicha"
      : "Avtotransport";
  const driver = [doc.driverName, doc.driverPhone && doc.driverPhone !== "—" ? doc.driverPhone : ""]
    .filter((x) => x && x !== "—")
    .join(", ");

  return (
    <Document title={`${TITLES[doc.shipmentType || "CustomerDelivery"]} ${docNo}`} author={companyName} creator="PrintGoo ERP">
      <Page size="A4" style={s.page}>
        {/* Rekvizitlar */}
        <View style={s.headRow}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={s.companyName}>{companyName || "—"}</Text>
            {company?.address ? <Text style={s.muted}>{company.address}</Text> : null}
            <Text style={s.muted}>
              {[
                company?.inn ? `STIR: ${company.inn}` : "",
                company?.phone ? `Tel: ${company.phone}` : "",
              ]
                .filter(Boolean)
                .join("   ")}
            </Text>
            {company?.bankName || company?.bankAccount ? (
              <Text style={s.muted}>
                {[
                  company?.bankAccount ? `H/r: ${company.bankAccount}` : "",
                  company?.bankName || "",
                  company?.mfo ? `MFO: ${company.mfo}` : "",
                ]
                  .filter(Boolean)
                  .join("   ")}
              </Text>
            ) : null}
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={{ fontWeight: "bold", fontSize: 9.5 }}>№ {docNo}</Text>
            <Text style={s.muted}>Sana: {fmtDate(doc.date)}</Text>
            <Text style={s.muted}>Holati: {STATUS_LABELS[doc.status] || doc.status}</Text>
          </View>
        </View>

        <Text style={s.title}>{TITLES[doc.shipmentType || "CustomerDelivery"]}</Text>
        <Text style={s.subtitle}>{shipmentTypeLabel}</Text>

        {/* Tomonlar */}
        <View style={s.parties}>
          <View style={s.partyCol}>
            <Text style={s.partyHead}>{"Jo'natuvchi"}</Text>
            <KV k="Tashkilot" v={companyName} />
            <KV k="Ombor" v={warehouseLabel} />
            <KV k="Asos" v={doc.workOrder} />
            {doc.tradingSaleId ? <KV k="Sotuv" v={doc.tradingSaleId} /> : null}
          </View>
          <View style={[s.partyCol, s.partyColDivider]}>
            <Text style={s.partyHead}>Qabul qiluvchi</Text>
            <KV k="Mijoz" v={doc.customer} />
            {doc.recipientName ? <KV k="Yuk oluvchi" v={doc.recipientName} /> : null}
            {doc.recipientPhone ? <KV k="Telefon" v={doc.recipientPhone} /> : null}
            <KV k="Manzil" v={doc.deliveryAddress} />
          </View>
          <View style={[s.partyCol, s.partyColDivider]}>
            <Text style={s.partyHead}>Transport</Text>
            <KV k="Usul" v={transport} />
            {doc.deliveryMode !== "self" ? <KV k="Tashuvchi" v={doc.carrier} /> : null}
            {doc.deliveryMode !== "self" ? <KV k="Haydovchi" v={driver} /> : null}
            {doc.deliveryMode !== "self" && doc.deliveryMode !== "courier" ? <KV k="Avtomobil" v={doc.vehicleNo} /> : null}
            {doc.trackingNo && doc.trackingNo !== "—" ? <KV k="Trek raqami" v={doc.trackingNo} /> : null}
            <KV k="Ishonchnoma" v={doc.powerOfAttorney} />
          </View>
        </View>

        {/* Jadval */}
        <View style={s.table}>
          <View style={[s.tr, s.th]} fixed>
            <Text style={[s.td, s.center, { width: COLS.no }]}>№</Text>
            <Text style={[s.td, { width: COLS.name }]}>Nomi</Text>
            <Text style={[s.td, s.center, { width: COLS.unit }]}>Birligi</Text>
            <Text style={[s.td, s.right, { width: COLS.qty }]}>Miqdori</Text>
            <Text style={[s.td, s.right, { width: COLS.price }]}>Narxi</Text>
            <Text style={[s.td, s.right, { width: COLS.sum }]}>Summasi</Text>
            <Text style={[s.td, s.center, { width: COLS.pack, borderRightWidth: 0 }]}>Qadoq</Text>
          </View>
          {items.length === 0 ? (
            <View style={s.tr}>
              <Text style={[s.td, s.center, { width: "100%", color: MUTED, borderRightWidth: 0 }]}>{"Qatorlar yo'q"}</Text>
            </View>
          ) : (
            items.map((it, idx) => {
              const price = Number(it.unitPrice) || 0;
              const sum = rowSum(it);
              const pack = Number(it.packageCount) || 0;
              return (
                <View key={it.id || idx} style={s.tr} wrap={false}>
                  <Text style={[s.td, s.center, { width: COLS.no }]}>{idx + 1}</Text>
                  <View style={[s.td, { width: COLS.name }]}>
                    <Text>{it.name || "—"}</Text>
                    {it.sku || it.palletNo ? (
                      <Text style={{ fontSize: 6.5, color: "#71717a" }}>
                        {[it.sku, it.palletNo].filter(Boolean).join(" · ")}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[s.td, s.center, { width: COLS.unit }]}>{it.unit || doc.unit || "dona"}</Text>
                  <Text style={[s.td, s.right, { width: COLS.qty, fontWeight: "bold" }]}>{fmtNum(Number(it.shippedQty) || 0)}</Text>
                  <Text style={[s.td, s.right, { width: COLS.price }]}>{price > 0 ? fmtNum(price) : "—"}</Text>
                  <Text style={[s.td, s.right, { width: COLS.sum }]}>{sum > 0 ? fmtNum(sum) : "—"}</Text>
                  <Text style={[s.td, s.center, { width: COLS.pack, borderRightWidth: 0 }]}>
                    {pack > 0 ? `${pack} ${it.packageType || "quti"}` : "—"}
                  </Text>
                </View>
              );
            })
          )}
          <View style={s.tfoot} wrap={false}>
            <Text style={[s.td, s.right, { width: `${5 + 37 + 8}%` }]}>Jami</Text>
            <Text style={[s.td, s.right, { width: COLS.qty }]}>{singleUnit ? fmtNum(qtyByUnit.get(singleUnit) || 0) : "—"}</Text>
            <Text style={[s.td, { width: COLS.price }]}> </Text>
            <Text style={[s.td, s.right, { width: COLS.sum }]}>{totalAmount > 0 ? fmtNum(totalAmount) : "—"}</Text>
            <Text style={[s.td, s.center, { width: COLS.pack, borderRightWidth: 0 }]}>{totalPackages || "—"}</Text>
          </View>
        </View>

        <View style={s.note} wrap={false}>
          <Text>
            Jami: {items.length} qator{qtySummary ? `, ${qtySummary}` : ""}
            {totalPackages ? `, ${totalPackages} qadoq` : ""}
            {doc.grossWeightKg ? `, brutto ${fmtNum(Number(doc.grossWeightKg))} kg` : ""}
            {doc.volumeM3 ? `, ${fmtNum(Number(doc.volumeM3), 3)} m³` : ""}
            {totalAmount > 0 ? `. Summa: ${fmtNum(totalAmount)} ${company?.baseCurrency || "UZS"}` : ""}
          </Text>
          {doc.notes ? <Text style={{ marginTop: 3 }}>Izoh: {doc.notes}</Text> : null}
        </View>

        {/* Imzolar */}
        <View style={s.signs} wrap={false}>
          <View style={s.signCol}>
            <Text style={s.signLabel}>Topshirdi</Text>
            <View style={s.signLine} />
            <Text style={s.signHint}>Ombor mudiri: F.I.Sh., imzo</Text>
            <Text style={[s.signHint, { marginTop: 10 }]}>{"M.O'."}</Text>
          </View>
          <View style={s.signCol}>
            <Text style={s.signLabel}>Yukni oldi</Text>
            <View style={s.signLine} />
            <Text style={s.signHint}>
              {doc.deliveryMode === "self" ? "Mijoz vakili" : "Haydovchi"}
              {doc.driverName && doc.deliveryMode !== "self" ? `: ${doc.driverName}` : ": F.I.Sh., imzo"}
            </Text>
          </View>
          <View style={s.signCol}>
            <Text style={s.signLabel}>Qabul qildi</Text>
            <View style={s.signLine} />
            <Text style={s.signHint}>Qabul qiluvchi: F.I.Sh., imzo, sana</Text>
            <Text style={[s.signHint, { marginTop: 10 }]}>{"M.O'."}</Text>
          </View>
        </View>

        {company?.director || company?.accountant ? (
          <View style={[s.signs, { marginTop: 18 }]} wrap={false}>
            {company?.director ? (
              <View style={s.signCol}>
                <Text style={s.signLabel}>Rahbar</Text>
                <View style={s.signLine} />
                <Text style={s.signHint}>{company.director}</Text>
              </View>
            ) : null}
            {company?.accountant ? (
              <View style={s.signCol}>
                <Text style={s.signLabel}>Bosh hisobchi</Text>
                <View style={s.signLine} />
                <Text style={s.signHint}>{company.accountant}</Text>
              </View>
            ) : null}
            <View style={s.signCol} />
          </View>
        ) : null}

        <View style={s.footer} fixed>
          <Text>
            {docNo} · {generatedAt}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
