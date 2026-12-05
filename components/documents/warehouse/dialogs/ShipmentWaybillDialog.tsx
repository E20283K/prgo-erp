"use client";

import React, { useCallback } from "react";
import { PdfPreviewDialog } from "@/components/documents/pdf/PdfPreviewDialog";
import type { CompanyRecord, WarehouseShipmentRecord } from "@/store/workspaceStore";

interface ShipmentWaybillDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doc: WarehouseShipmentRecord;
  company: CompanyRecord | null;
  warehouseLabel: string;
  shipmentTypeLabel: string;
}

export function ShipmentWaybillDialog({
  open,
  onOpenChange,
  doc,
  company,
  warehouseLabel,
  shipmentTypeLabel,
}: ShipmentWaybillDialogProps) {
  const build = useCallback(async () => {
    const [{ pdf }, { ShipmentWaybillPDF }] = await Promise.all([
      import("@react-pdf/renderer"),
      import("../ShipmentWaybillPDF"),
    ]);
    const now = new Date();
    const generatedAt = `${now.toLocaleDateString("ru-RU")} ${now.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}`;
    return pdf(
      <ShipmentWaybillPDF
        doc={doc}
        company={company}
        warehouseLabel={warehouseLabel}
        shipmentTypeLabel={shipmentTypeLabel}
        generatedAt={generatedAt}
      />
    ).toBlob();
  }, [doc, company, warehouseLabel, shipmentTypeLabel]);

  return (
    <PdfPreviewDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Yuk xati"
      docNo={doc.id}
      fileName={`Yuk-xati-${doc.id}.pdf`}
      build={build}
    />
  );
}
