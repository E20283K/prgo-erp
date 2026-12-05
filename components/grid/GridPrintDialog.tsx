"use client";

import React, { useCallback } from "react";
import { PdfPreviewDialog } from "@/components/documents/pdf/PdfPreviewDialog";
import type { GridListTable } from "./gridListExport";

/** `table` — chop etish bosilgan paytdagi jadval nusxasi */
export function GridPrintDialog({ table, onClose }: { table: GridListTable | null; onClose: () => void }) {
  const build = useCallback(async () => {
    if (!table) throw new Error("Jadval ma'lumoti yo'q");
    const [{ pdf }, { GridListPDF }] = await Promise.all([
      import("@react-pdf/renderer"),
      import("@/components/documents/pdf/GridListPDF"),
    ]);
    const now = new Date();
    const generatedAt = `${now.toLocaleDateString("ru-RU")} ${now.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}`;
    return pdf(<GridListPDF table={table} generatedAt={generatedAt} />).toBlob();
  }, [table]);

  return (
    <PdfPreviewDialog
      open={table !== null}
      onOpenChange={(open) => !open && onClose()}
      title={table?.title || ""}
      docNo={table ? `${table.rows.length} qator` : ""}
      fileName={`${table?.title || "Jadval"}.pdf`}
      build={build}
    />
  );
}
