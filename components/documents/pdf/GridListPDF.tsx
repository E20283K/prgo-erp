import React from "react";
import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { GridListTable } from "@/components/grid/gridListExport";
import "@/components/documents/pdf/registerPdfFonts";

const s = StyleSheet.create({
  page: { fontFamily: "Roboto", fontSize: 7, color: "#09090b", paddingTop: 24, paddingBottom: 34, paddingHorizontal: 22 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 8 },
  title: { fontSize: 11, fontWeight: "bold", textTransform: "uppercase" },
  muted: { color: "#52525b" },
  table: { borderTopWidth: 0.75, borderLeftWidth: 0.75, borderColor: "#a1a1aa" },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#d4d4d8" },
  th: { backgroundColor: "#f4f4f5", fontWeight: "bold", borderBottomWidth: 0.75, borderBottomColor: "#a1a1aa" },
  td: { paddingVertical: 2.5, paddingHorizontal: 3, borderRightWidth: 0.5, borderRightColor: "#d4d4d8" },
  footer: { position: "absolute", bottom: 16, left: 22, right: 22, flexDirection: "row", justifyContent: "space-between", fontSize: 6.5, color: "#71717a" },
});

/** Jadval ro'yxati (reyslar, chiqimlar, qoldiq va hokazo) — albom yo'nalishidagi A4 */
export function GridListPDF({ table, generatedAt }: { table: GridListTable; generatedAt: string }) {
  const total = table.columns.reduce((sum, c) => sum + c.width, 0) || 1;
  const cellStyle = (index: number) => {
    const column = table.columns[index];
    return [s.td, { width: `${(column.width / total) * 100}%`, textAlign: column.numeric ? ("right" as const) : ("left" as const) }];
  };

  return (
    <Document title={table.title} creator="PrintGoo ERP">
      <Page size="A4" orientation="landscape" style={s.page}>
        <View style={s.head}>
          <Text style={s.title}>{table.title}</Text>
          <Text style={s.muted}>
            {generatedAt} · {table.rows.length} qator
          </Text>
        </View>

        <View style={s.table}>
          <View style={[s.tr, s.th]} fixed>
            {table.columns.map((c, i) => (
              <Text key={i} style={cellStyle(i)}>
                {c.title}
              </Text>
            ))}
          </View>
          {table.rows.map((line, r) => (
            <View key={r} style={s.tr} wrap={false}>
              {line.map((value, i) => (
                <Text key={i} style={cellStyle(i)}>
                  {value || " "}
                </Text>
              ))}
            </View>
          ))}
        </View>

        <View style={s.footer} fixed>
          <Text>PrintGoo ERP</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
