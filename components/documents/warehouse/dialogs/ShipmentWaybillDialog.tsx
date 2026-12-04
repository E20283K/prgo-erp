"use client";

import React, { useEffect, useRef, useState } from "react";
import { Download, Loader2, Printer, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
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
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Oyna ochilganda hujjatning joriy holatidan PDF yasaladi
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let createdUrl: string | null = null;

    (async () => {
      try {
        const [{ pdf }, { ShipmentWaybillPDF }] = await Promise.all([
          import("@react-pdf/renderer"),
          import("../ShipmentWaybillPDF"),
        ]);
        const now = new Date();
        const generatedAt = `${now.toLocaleDateString("ru-RU")} ${now.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}`;
        const blob = await pdf(
          <ShipmentWaybillPDF
            doc={doc}
            company={company}
            warehouseLabel={warehouseLabel}
            shipmentTypeLabel={shipmentTypeLabel}
            generatedAt={generatedAt}
          />
        ).toBlob();
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setPdfUrl(createdUrl);
      } catch (err) {
        console.error("Yuk xati PDF yaratilmadi:", err);
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    })();

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
      setPdfUrl(null);
      setError(null);
    };
  }, [open, doc, company, warehouseLabel, shipmentTypeLabel]);

  const fileName = `Yuk-xati-${doc.id}.pdf`;

  const handleDownload = () => {
    if (!pdfUrl) return;
    const a = document.createElement("a");
    a.href = pdfUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handlePrint = () => {
    if (!pdfUrl) return;
    try {
      const w = iframeRef.current?.contentWindow;
      if (!w) throw new Error("no frame");
      w.focus();
      w.print();
    } catch {
      window.open(pdfUrl, "_blank", "noopener");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="w-[96vw] max-w-[960px]! sm:max-w-[960px]! h-[92vh] max-h-[92vh]! flex flex-col overflow-hidden p-0 gap-0 border border-border bg-background"
      >
        <div className="shrink-0 flex items-center justify-between gap-2 h-11 px-3 bg-card border-b border-border">
          <div className="flex items-center gap-2 min-w-0">
            <Printer className="size-4 text-muted-foreground shrink-0" />
            <DialogTitle className="text-xs font-semibold truncate">Yuk xati</DialogTitle>
            <span className="text-xs font-mono text-muted-foreground truncate">{doc.id}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              size="sm"
              variant="outline"
              onClick={handleDownload}
              disabled={!pdfUrl}
              className="h-7 px-2.5 text-xs gap-1.5"
            >
              <Download className="size-3.5" />
              <span>Yuklab olish</span>
            </Button>
            <Button
              size="sm"
              onClick={handlePrint}
              disabled={!pdfUrl}
              className="h-7 px-3 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white shadow-none"
            >
              <Printer className="size-3.5" />
              <span>Chop etish</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-7 w-7 p-0 text-muted-foreground"
              aria-label="Yopish"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-muted/40">
          {error ? (
            <div className="h-full flex flex-col items-center justify-center gap-1 text-xs">
              <span className="font-medium text-destructive">PDF yaratilmadi</span>
              <span className="text-muted-foreground font-mono max-w-md text-center">{error}</span>
            </div>
          ) : !pdfUrl ? (
            <div className="h-full flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              <span>Tayyorlanmoqda</span>
            </div>
          ) : (
            <iframe ref={iframeRef} src={pdfUrl} title={fileName} className="w-full h-full border-0" />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
