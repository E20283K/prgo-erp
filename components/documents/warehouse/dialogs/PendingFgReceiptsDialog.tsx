"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PackageCheck, Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/store/workspaceStore";
import { useShallow } from "zustand/react/shallow";

interface PendingFgReceiptsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Marks goods waiting at the hand-over point; a received batch goes to a real shelf. */
const STAGING_SHELF = "FG-Staging";
const DEFAULT_SHELF = "FG-01";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PendingItem = any;

function defaultShelf(item: PendingItem): string {
  const s = String(item.locationShelf || "").trim();
  return s && s !== STAGING_SHELF ? s : DEFAULT_SHELF;
}

export function PendingFgReceiptsDialog({
  open,
  onOpenChange,
}: PendingFgReceiptsDialogProps) {
  const {
    pendingFinishedGoodsReceipts = [],
    isPendingFgLoading,
    confirmFinishedGoodReceiptAsync,
    addNotification,
  } = useWorkspaceStore(
    useShallow((s) => ({
      pendingFinishedGoodsReceipts: s.pendingFinishedGoodsReceipts,
      isPendingFgLoading: s.isPendingFgLoading,
      confirmFinishedGoodReceiptAsync: s.confirmFinishedGoodReceiptAsync,
      addNotification: s.addNotification,
    }))
  );

  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [shelfInputs, setShelfInputs] = useState<Record<string, string>>({});
  // Kept as typed, so an emptied field reads as empty and not as 0.
  const [qtyInputs, setQtyInputs] = useState<Record<string, string>>({});

  const pendingList: PendingItem[] = pendingFinishedGoodsReceipts || [];

  const qtyError = (item: PendingItem, raw: string): string | null => {
    const pending = Number(item.quantity) || 0;
    if (raw.trim() === "") return "Miqdor kiritilmagan";
    const qty = Number(raw);
    if (!Number.isFinite(qty) || qty <= 0) return "Miqdor 0 dan katta bo'lishi kerak";
    if (qty > pending + 1e-9) return `Topshirilgan ${pending.toLocaleString()} dan ko'p`;
    return null;
  };

  const handleConfirm = async (item: PendingItem) => {
    const raw = qtyInputs[item.id] ?? String(item.quantity ?? "");
    const err = qtyError(item, raw);
    if (err) {
      addNotification({ title: "Qabul qilib bo'lmadi", description: err, severity: "error" });
      return;
    }
    const shelf = (shelfInputs[item.id] ?? defaultShelf(item)).trim() || DEFAULT_SHELF;
    setConfirmingId(item.id);
    try {
      const result = await confirmFinishedGoodReceiptAsync(item.id, Number(raw), shelf);
      if (!result.success) {
        addNotification({ title: "Qabul qilib bo'lmadi", description: result.error, severity: "error" });
        return;
      }
      const qty = Number(raw);
      const pending = Number(item.quantity) || 0;
      addNotification({
        title: "Omborga qabul qilindi",
        description:
          qty < pending
            ? `${item.workOrderId || item.sku}: ${qty.toLocaleString()} qabul, ${(pending - qty).toLocaleString()} kamomad`
            : `${item.workOrderId || item.sku}: ${qty.toLocaleString()} ${item.unit || "dona"}, ${shelf}`,
        severity: qty < pending ? "warning" : "success",
      });
      const drop = <T,>(prev: Record<string, T>) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      };
      setQtyInputs(drop);
      setShelfInputs(drop);
    } finally {
      setConfirmingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl p-0 gap-0 border-border bg-card">
        <DialogHeader className="pl-4 pr-10 py-2.5 border-b border-border flex flex-row items-center gap-2">
          <PackageCheck className="size-4 text-muted-foreground" />
          <DialogTitle className="text-sm font-semibold text-foreground">Kutilayotgan qabullar</DialogTitle>
          <Badge variant="outline" className="ml-1 h-5 px-1.5 text-[11px] font-mono">
            {pendingList.length}
          </Badge>
        </DialogHeader>

        <div className="p-3 max-h-[60vh] overflow-y-auto">
          {isPendingFgLoading && pendingList.length === 0 ? (
            <div className="py-10 flex items-center justify-center text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
            </div>
          ) : pendingList.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">Qabul kutilmaydi</div>
          ) : (
            <div className="border border-border rounded-md overflow-hidden">
              <Table>
                <TableHeader className="bg-muted/40">
                  <TableRow className="h-7 border-b border-border">
                    <TableHead className="text-[11px] font-semibold text-muted-foreground h-7 px-2.5">Buyurtma</TableHead>
                    <TableHead className="text-[11px] font-semibold text-muted-foreground h-7 px-2.5">Mijoz</TableHead>
                    <TableHead className="text-[11px] font-semibold text-muted-foreground h-7 px-2.5">Mahsulot</TableHead>
                    <TableHead className="text-[11px] font-semibold text-muted-foreground h-7 px-2.5 text-right">Topshirilgan</TableHead>
                    <TableHead className="text-[11px] font-semibold text-muted-foreground h-7 px-2.5 text-right">Qabul</TableHead>
                    <TableHead className="text-[11px] font-semibold text-muted-foreground h-7 px-2.5 w-24">Javon</TableHead>
                    <TableHead className="h-7 px-2.5 w-24" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pendingList.map((item) => {
                    const isConfirming = confirmingId === item.id;
                    const shelf = shelfInputs[item.id] ?? defaultShelf(item);
                    const raw = qtyInputs[item.id] ?? String(item.quantity ?? "");
                    const err = qtyError(item, raw);
                    const unit = item.unit || "dona";

                    return (
                      <TableRow key={item.id} className="h-8 border-b border-border hover:bg-muted/30">
                        <TableCell className="px-2.5 py-1 font-mono text-xs font-semibold text-primary">
                          {item.workOrderId || item.orderNo || item.sku}
                        </TableCell>
                        <TableCell className="px-2.5 py-1 text-xs truncate max-w-[150px]">
                          {item.customerName || "—"}
                        </TableCell>
                        <TableCell className="px-2.5 py-1 text-xs truncate max-w-[220px]">
                          <div className="truncate">{item.productName}</div>
                          {item.notes && (
                            <div className="text-[11px] text-muted-foreground truncate">{item.notes}</div>
                          )}
                        </TableCell>
                        <TableCell className="px-2.5 py-1 text-xs text-right font-mono whitespace-nowrap">
                          {(Number(item.quantity) || 0).toLocaleString()}{" "}
                          <span className="text-[11px] text-muted-foreground">{unit}</span>
                        </TableCell>
                        <TableCell className="px-2.5 py-1 text-right">
                          <Input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            value={raw}
                            title={err || undefined}
                            aria-invalid={!!err}
                            onChange={(e) => setQtyInputs((prev) => ({ ...prev, [item.id]: e.target.value }))}
                            className={cn(
                              "h-7 w-24 text-right px-1.5 text-xs font-mono inline-block",
                              err && "border-destructive focus-visible:ring-destructive/30"
                            )}
                          />
                        </TableCell>
                        <TableCell className="px-2.5 py-1">
                          <Input
                            type="text"
                            placeholder={DEFAULT_SHELF}
                            value={shelf}
                            onChange={(e) => setShelfInputs((prev) => ({ ...prev, [item.id]: e.target.value }))}
                            className="h-7 w-20 text-xs px-1.5 font-mono"
                          />
                        </TableCell>
                        <TableCell className="px-2.5 py-1 text-right">
                          <Button
                            size="sm"
                            disabled={isConfirming || !!err}
                            title={err || undefined}
                            onClick={() => handleConfirm(item)}
                            className="h-7 px-2 text-xs gap-1"
                          >
                            {isConfirming ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                            <span>Qabul</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        <DialogFooter className="mx-0 mb-0 px-3 py-2 border-t border-border flex items-center justify-end">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-7 text-xs px-3">
            Yopish
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
