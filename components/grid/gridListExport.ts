import { GridCellKind, type GridCell, type GridColumn, type Item } from "@glideapps/glide-data-grid";

/** Jadvalning eksport va chop etish uchun nusxasi: ekrandagi ustunlar va qiymatlar */
export interface GridListTable {
  title: string;
  columns: { title: string; width: number; numeric: boolean }[];
  /** Ekranda ko'rinadigan matn */
  rows: string[][];
  /** CSV uchun: sonlar formatlanmagan holda */
  values: (string | number)[][];
}

export function buildGridTable(
  title: string,
  columns: GridColumn[],
  rowIndexes: number[],
  getContent: (cell: Item) => GridCell
): GridListTable {
  const picked = columns.map((column, index) => ({ column, index })).filter(({ column }) => column.id !== "image");
  const cells = rowIndexes.map((row) => picked.map(({ index }) => getContent([index, row])));

  return {
    title,
    columns: picked.map(({ column }, i) => ({
      title: column.title,
      width: "width" in column ? column.width : 120,
      numeric: cells[0]?.[i]?.kind === GridCellKind.Number,
    })),
    rows: cells.map((line) =>
      line.map((cell) => (cell.kind === GridCellKind.Text || cell.kind === GridCellKind.Number ? cell.displayData : ""))
    ),
    values: cells.map((line) =>
      line.map((cell) => {
        if (cell.kind === GridCellKind.Number) return cell.data ?? "";
        return cell.kind === GridCellKind.Text ? cell.displayData : "";
      })
    ),
  };
}

// Excel (ru/uz mintaqa sozlamasi): ajratuvchi ";", o'nlik belgisi ","
function csvField(value: string | number): string {
  if (typeof value === "number") return String(value).replace(".", ",");
  // "=", "+", "-", "@" bilan boshlangan matn (telefon ham) Excel'da formula sifatida bajarilmasin
  const safe = /^[=+\-@]/.test(value) ? `\t${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function downloadGridCsv(table: GridListTable, fileName: string) {
  const lines = [table.columns.map((c) => c.title), ...table.values].map((line) => line.map(csvField).join(";"));
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
