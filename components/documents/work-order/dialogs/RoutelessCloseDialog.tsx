"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface CloseInfo {
  blockReason: string;
  orderQty: number;
  receivedQty: number;
  /** Day the last boxes were handed over; none → today. */
  suggestedEndDate: string | null;
}

interface RoutelessCloseDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  workOrderNo: string;
  unit: string;
  onClosed: (endDate: string) => void;
}

function localToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** Closes an order that has no route steps: an admin states the day it was finished. */
export function RoutelessCloseDialog({
  isOpen,
  onOpenChange,
  workOrderNo,
  unit,
  onClosed,
}: RoutelessCloseDialogProps) {
  const [info, setInfo] = useState<CloseInfo | null>(null);
  const [endDate, setEndDate] = useState("");
  const [issueMaterials, setIssueMaterials] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const url = `/api/v1/production/work-orders/${encodeURIComponent(workOrderNo)}/close`;

  useEffect(() => {
    if (!isOpen) return;
    // The parent mounts the dialog only while it is open, so state starts fresh each time.
    let alive = true;
    fetch(url, { credentials: "include" })
      .then((r) => r.json())
      .then((res) => {
        if (!alive) return;
        if (!res.success) return setError(res.error || "Ma'lumot olinmadi");
        setInfo(res.data);
        setEndDate(res.data.suggestedEndDate || localToday());
      })
      .catch(() => alive && setError("Ma'lumot olinmadi"));
    return () => {
      alive = false;
    };
  }, [isOpen, url]);

  const today = localToday();
  const blocked = info?.blockReason || "";
  const canSubmit = Boolean(info) && !blocked && /^\d{4}-\d{2}-\d{2}$/.test(endDate) && endDate <= today && !busy;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endDate, issueMaterials }),
      }).then((r) => r.json());
      if (!res.success) {
        setError(res.error || "Yopib bo'lmadi");
        return;
      }
      onClosed(endDate);
      onOpenChange(false);
    } catch {
      setError("Yopib bo'lmadi");
    } finally {
      setBusy(false);
    }
  };

  const fmt = (n: number) => n.toLocaleString();

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[380px] text-xs">
        <DialogHeader>
          <DialogTitle className="text-sm">Marshrutsiz yopish</DialogTitle>
        </DialogHeader>

        {!info && !error && (
          <div className="flex items-center gap-2 py-4 text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" />
            <span>Yuklanmoqda</span>
          </div>
        )}

        {info && (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-md border border-border bg-muted/40 px-2.5 py-2">
              <span className="text-muted-foreground">Buyurtma</span>
              <span className="text-right font-mono">
                {fmt(info.orderQty)} {unit}
              </span>
              <span className="text-muted-foreground">Omborda qabul</span>
              <span className="text-right font-mono">
                {fmt(info.receivedQty)} {unit}
              </span>
            </div>

            {!blocked && (
              <>
                <label className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Tugash sanasi</span>
                  <Input
                    type="date"
                    value={endDate}
                    max={today}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="h-7 w-36 text-xs"
                  />
                </label>
                <label className="flex cursor-pointer select-none items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={issueMaterials}
                    onChange={(e) => setIssueMaterials(e.target.checked)}
                    className="size-3.5 accent-primary"
                  />
                  <span>Xomashyoni ombordan chiqim qilish</span>
                </label>
              </>
            )}
          </div>
        )}

        {(blocked || error) && <div className="text-[11px] text-destructive">{blocked || error}</div>}

        <DialogFooter>
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => onOpenChange(false)}>
            Bekor
          </Button>
          <Button size="sm" className="h-7 gap-1.5 text-xs" disabled={!canSubmit} onClick={() => void submit()}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
            Yopish
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
