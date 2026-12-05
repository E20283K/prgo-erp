"use client";

import React, { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Download, Loader2, Printer, QrCode, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { TradingSaleRecord, TradingSaleItem } from "./types";
import type { TradingLabelSize } from "./TradingPackageLabelPDF";

interface TradingPackageLabelModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  sale: Partial<TradingSaleRecord>;
  /** Shtrix-kod qiymati; berilmasa hujjat raqami ishlatiladi */
  barcodeValue?: string;
  /** Qadoq vazni; berilmasa stikerda vazn chiqmaydi */
  grossWeightKg?: number;
  /** Qadoqlangan qutilar soni: har bir qutiga alohida shtrix-kodli stiker */
  boxCount?: number;
}

const SIZES: TradingLabelSize[] = ["100x70", "58x40"];

export function TradingPackageLabelModal({
  isOpen,
  onOpenChange,
  sale,
  barcodeValue,
  grossWeightKg,
  boxCount,
}: TradingPackageLabelModalProps) {
  const [labelSize, setLabelSize] = useState<TradingLabelSize>("100x70");
  const [copies, setCopies] = useState(1);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const docNo = sale.docNo || "";
  const code = barcodeValue || docNo;
  const items: TradingSaleItem[] = sale.items || [];
  const itemsKey = JSON.stringify(items.map((it) => [it.name, it.sku, it.quantity, it.unit]));

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    let createdUrl: string | null = null;

    const timer = setTimeout(async () => {
      try {
        if (!code) throw new Error("Hujjat raqami yo'q");
        const [{ pdf }, { TradingPackageLabelPDF }] = await Promise.all([
          import("@react-pdf/renderer"),
          import("./TradingPackageLabelPDF"),
        ]);
        const blob = await pdf(
          <TradingPackageLabelPDF
            size={labelSize}
            copies={copies}
            barcodeValue={code}
            docNo={docNo}
            date={sale.date}
            sellerName={sale.sellerEntityName}
            customer={sale.customer || ""}
            customerTin={sale.customerTin}
            items={(JSON.parse(itemsKey) as Array<[string, string, number, string]>).map(([name, sku, quantity, unit]) => ({
              name,
              sku,
              quantity,
              unit,
            }))}
            grossWeightKg={grossWeightKg}
            boxCount={boxCount}
          />
        ).toBlob();
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setError(null);
        setPdfUrl(createdUrl);
      } catch (err) {
        console.error("Stiker PDF yaratilmadi:", err);
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (createdUrl) URL.revokeObjectURL(createdUrl);
      setPdfUrl(null);
    };
  }, [isOpen, labelSize, copies, code, docNo, sale.date, sale.sellerEntityName, sale.customer, sale.customerTin, itemsKey, grossWeightKg, boxCount]);

  const fileName = `Stiker-${docNo || "box"}-${labelSize}.pdf`;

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
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="w-[96vw] max-w-[640px]! sm:max-w-[640px]! h-[80vh] max-h-[80vh]! flex flex-col overflow-hidden p-0 gap-0 border border-border bg-background"
      >
        <div className="shrink-0 flex items-center justify-between gap-2 h-11 px-3 bg-card border-b border-border">
          <div className="flex items-center gap-2 min-w-0">
            <QrCode className="size-4 text-muted-foreground shrink-0" />
            <DialogTitle className="text-xs font-semibold truncate">Stiker</DialogTitle>
            <span className="text-xs font-mono text-muted-foreground truncate">{docNo}</span>
            {boxCount ? <span className="text-xs text-muted-foreground shrink-0">{boxCount} quti</span> : null}
          </div>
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

        <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2 border-b border-border bg-muted/20">
          <div className="flex items-center gap-3">
            <div className="flex items-center rounded-md border border-border overflow-hidden">
              {SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setLabelSize(sz)}
                  className={cn(
                    "h-7 px-2.5 text-xs font-mono",
                    labelSize === sz ? "bg-foreground text-background" : "bg-background text-muted-foreground hover:text-foreground"
                  )}
                >
                  {sz.replace("x", "×")} mm
                </button>
              ))}
            </div>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              Nusxa
              <Input
                type="number"
                min={1}
                max={200}
                value={copies}
                onChange={(e) => setCopies(Math.max(1, Math.min(200, Math.floor(Number(e.target.value)) || 1)))}
                className="h-7 w-16 text-xs font-mono"
              />
            </label>
          </div>
          <div className="flex items-center gap-1.5">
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
            <iframe ref={iframeRef} src={`${pdfUrl}#view=Fit`} title={fileName} className="w-full h-full border-0" />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
