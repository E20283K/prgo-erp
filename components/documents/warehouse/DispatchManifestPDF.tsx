import React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { CompanyRecord, WarehouseShipmentRecord } from "@/store/workspaceStore";
import "@/components/documents/pdf/registerPdfFonts";
import { fmtNum } from "@/components/documents/pdf/format";

const BORDER = "#a1a1aa";
const ROW_BORDER = "#d4d4d8";
const MUTED = "#52525b";

const s = StyleSheet.create({
  page: { fontFamily: "Roboto", fontSize: 8.5, color: "#09090b", paddingTop: 28, paddingBottom: 40, paddingHorizontal: 28 },
  headRow: { flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: "#09090b", paddingBottom: 6 },
  companyName: { fontSize: 11, fontWeight: "bold", textTransform: "uppercase" },
  muted: { color: MUTED },
  title: { fontSize: 12, fontWeight: "bold", textAlign: "center", marginTop: 12, marginBottom: 10, textTransform: "uppercase" },
  blocks: { flexDirection: "row", borderWidth: 0.75, borderColor: BORDER, marginBottom: 10 },
  block: { flex: 1, padding: 6 },
  blockDivider: { borderLeftWidth: 0.75, borderLeftColor: BORDER },
  blockHead: { fontSize: 7, fontWeight: "bold", color: MUTED, textTransform: "uppercase", marginBottom: 3 },
  kv: { flexDirection: "row", marginBottom: 1.5 },
  k: { width: 56, color: MUTED },
  v: { flex: 1 },
  table: { borderWidth: 0.75, borderColor: BORDER },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: ROW_BORDER },
  th: { backgroundColor: "#f4f4f5", fontWeight: "bold", fontSize: 7.5, borderBottomWidth: 0.75, borderBottomColor: BORDER },
  td: { paddingVertical: 3, paddingHorizontal: 4, borderRightWidth: 0.5, borderRightColor: ROW_BORDER },
  sub: { fontSize: 7, color: MUTED },
  center: { textAlign: "center" },
  note: { marginTop: 8, fontSize: 8 },
  signs: { flexDirection: "row", marginTop: 28, gap: 32 },
  signCol: { flex: 1 },
  signLabel: { fontWeight: "bold", marginBottom: 16 },
  signLine: { borderBottomWidth: 0.75, borderBottomColor: "#09090b", marginBottom: 2 },
  signHint: { fontSize: 6.5, color: "#71717a" },
  footer: { position: "absolute", bottom: 18, left: 28, right: 28, flexDirection: "row", justifyContent: "space-between", fontSize: 6.5, color: "#71717a" },
});

// Ustun kengliklari (jami 100%)
const COLS = { no: "5%", doc: "13%", to: "28%", items: "40%", sign: "14%" } as const;

const STATUS_LABELS: Record<string, string> = {
  Draft: "Qoralama",
  Loading: "Yuklanmoqda",
  Dispatched: "Yo'lda",
  Delivered: "Yetkazildi",
  Cancelled: "Bekor qilingan",
};

const UNIT_LABELS: Record<string, string> = { pcs: "dona", sheets: "list" };

/** "2026-11-12" → "12.11.2026" */
function fmtDate(d: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : d || "—";
}

function KV({ k, v }: { k: string; v?: string | number | null }) {
  const val = v === undefined || v === null || String(v).trim() === "" ? "—" : String(v);
  return (
    <View style={s.kv}>
      <Text style={s.k}>{k}</Text>
      <Text style={s.v}>{val}</Text>
    </View>
  );
}

export interface DispatchManifestSheet {
  /** Saqlanmagan reysda raqam hali yo'q */
  manifestNumber: string | null;
  date: string;
  status: string;
  company: CompanyRecord | null;
  companyName: string;
  vehicleModel: string;
  vehiclePlate: string;
  driverName: string;
  driverPhone: string;
  destinationRoute: string;
  departureTime: string;
  totalPackages: number;
  totalWeightKg: number;
  notes: string;
  shipments: WarehouseShipmentRecord[];
}

export function DispatchManifestPDF({ sheet, generatedAt }: { sheet: DispatchManifestSheet; generatedAt: string }) {
  const { company, shipments } = sheet;
  const companyName = company?.legalName || company?.name || sheet.companyName;
  const docNo = sheet.manifestNumber || "Qoralama";

  return (
    <Document title={`Marshrut varaqasi ${docNo}`} author={companyName} creator="PrintGoo ERP">
      <Page size="A4" style={s.page}>
        <View style={s.headRow}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={s.companyName}>{companyName || "—"}</Text>
            {company?.address ? <Text style={s.muted}>{company.address}</Text> : null}
            <Text style={s.muted}>
              {[company?.inn ? `STIR: ${company.inn}` : "", company?.phone ? `Tel: ${company.phone}` : ""]
                .filter(Boolean)
                .join("   ")}
            </Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={{ fontWeight: "bold", fontSize: 9.5 }}>№ {docNo}</Text>
            <Text style={s.muted}>Sana: {fmtDate(sheet.date)}</Text>
            <Text style={s.muted}>Holati: {STATUS_LABELS[sheet.status] || sheet.status}</Text>
          </View>
        </View>

        <Text style={s.title}>Yuk tashish marshrut varaqasi</Text>

        <View style={s.blocks}>
          <View style={s.block}>
            <Text style={s.blockHead}>Transport</Text>
            <KV k="Rusum" v={sheet.vehicleModel} />
            <KV k="Raqam" v={sheet.vehiclePlate} />
            <KV k="Haydovchi" v={sheet.driverName} />
            <KV k="Telefon" v={sheet.driverPhone} />
          </View>
          <View style={[s.block, s.blockDivider]}>
            <Text style={s.blockHead}>Reys</Text>
            <KV k="Yo'nalish" v={sheet.destinationRoute} />
            <KV k="Jo'nash" v={sheet.departureTime} />
            <KV k="Qutilar" v={sheet.totalPackages > 0 ? fmtNum(sheet.totalPackages, 0) : ""} />
            <KV k="Vazn, kg" v={sheet.totalWeightKg > 0 ? fmtNum(sheet.totalWeightKg) : ""} />
          </View>
        </View>

        <View style={s.table}>
          <View style={[s.tr, s.th]} fixed>
            <Text style={[s.td, s.center, { width: COLS.no }]}>№</Text>
            <Text style={[s.td, { width: COLS.doc }]}>Chiqim</Text>
            <Text style={[s.td, { width: COLS.to }]}>Qabul qiluvchi</Text>
            <Text style={[s.td, { width: COLS.items }]}>Mahsulotlar</Text>
            <Text style={[s.td, s.center, { width: COLS.sign, borderRightWidth: 0 }]}>Imzo</Text>
          </View>
          {shipments.map((shp, idx) => {
            const contact = [shp.recipientName, shp.recipientPhone].filter(Boolean).join(", ");
            return (
              <View key={shp.dbId || shp.id} style={s.tr} wrap={false}>
                <Text style={[s.td, s.center, { width: COLS.no }]}>{idx + 1}</Text>
                <Text style={[s.td, { width: COLS.doc, fontWeight: "bold" }]}>{shp.id}</Text>
                <View style={[s.td, { width: COLS.to }]}>
                  <Text>{shp.customer || "—"}</Text>
                  {shp.deliveryAddress ? <Text style={s.sub}>{shp.deliveryAddress}</Text> : null}
                  {contact ? <Text style={s.sub}>{contact}</Text> : null}
                </View>
                <View style={[s.td, { width: COLS.items }]}>
                  {shp.items?.length ? (
                    shp.items.map((it, i) => {
                      const unit = it.unit || shp.unit || "dona";
                      return (
                        <Text key={it.id || i}>
                          {it.name || "—"}: {fmtNum(Number(it.shippedQty) || 0)} {UNIT_LABELS[unit] || unit}
                        </Text>
                      );
                    })
                  ) : (
                    <Text>—</Text>
                  )}
                </View>
                <Text style={[s.td, { width: COLS.sign, borderRightWidth: 0 }]}> </Text>
              </View>
            );
          })}
        </View>

        <View style={s.note} wrap={false}>
          <Text>Jami yuk xatlari: {shipments.length}</Text>
          {sheet.notes ? <Text style={{ marginTop: 3 }}>Izoh: {sheet.notes}</Text> : null}
        </View>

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
            <Text style={s.signHint}>Haydovchi: {sheet.driverName || "F.I.Sh."}, imzo</Text>
          </View>
        </View>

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
