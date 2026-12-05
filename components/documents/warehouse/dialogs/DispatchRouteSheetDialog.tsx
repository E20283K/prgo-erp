"use client";

import React, { useCallback } from "react";
import { PdfPreviewDialog } from "@/components/documents/pdf/PdfPreviewDialog";
import type { DispatchManifestSheet } from "../DispatchManifestPDF";

/** `sheet` — "Marshrut varaqasi" bosilgan paytdagi forma nusxasi */
export function DispatchRouteSheetDialog({ sheet, onClose }: { sheet: DispatchManifestSheet | null; onClose: () => void }) {
  const build = useCallback(async () => {
    if (!sheet) throw new Error("Reys ma'lumoti yo'q");
    const [{ pdf }, { DispatchManifestPDF }] = await Promise.all([
      import("@react-pdf/renderer"),
      import("../DispatchManifestPDF"),
    ]);
    const now = new Date();
    const generatedAt = `${now.toLocaleDateString("ru-RU")} ${now.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}`;
    return pdf(<DispatchManifestPDF sheet={sheet} generatedAt={generatedAt} />).toBlob();
  }, [sheet]);

  const docNo = sheet?.manifestNumber || "Qoralama";

  return (
    <PdfPreviewDialog
      open={sheet !== null}
      onOpenChange={(open) => !open && onClose()}
      title="Marshrut varaqasi"
      docNo={docNo}
      fileName={`Marshrut-varaqasi-${docNo}.pdf`}
      build={build}
    />
  );
}
