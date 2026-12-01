"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Crop, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { WarehouseSelect } from "@/components/common/WarehouseSelect";
import { useWorkspaceStore } from "@/store/workspaceStore";
import { useShallow } from "zustand/react/shallow";
import { SHOP_LOCATION } from "@/lib/shopFloor";
import { normalizeFormat, piecesPerSheet } from "@/lib/paperWeight";

interface CutSheetsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const NEW_CARD = "__new__";
const fmt = (n: number) => n.toLocaleString("ru-RU", { maximumFractionDigits: 4 });

/**
 * Rezka: katta varaqni kichik formatga kesish. Asl karta kamayadi, kichik formatdagi karta oshadi,
 * tannarx kichik varaqlarga taqsimlanadi (server hisoblaydi — bu yerda faqat ko'rinish).
 */
export function CutSheetsDialog({ open, onOpenChange }: CutSheetsDialogProps) {
  const { warehouseStock, loadWarehouseStock, upsertWarehouseMovementAsync } = useWorkspaceStore(
    useShallow((s) => ({
      warehouseStock: s.warehouseStock,
      loadWarehouseStock: s.loadWarehouseStock,
      upsertWarehouseMovementAsync: s.upsertWarehouseMovementAsync,
    }))
  );

  const [location, setLocation] = useState(SHOP_LOCATION);
  const [sku, setSku] = useState("");
  const [qty, setQty] = useState("");
  const [format, setFormat] = useState("");
  const [pieces, setPieces] = useState("");
  const [targetSku, setTargetSku] = useState(NEW_CARD);
  const [operator, setOperator] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open && warehouseStock.length === 0) void loadWarehouseStock();
  }, [open, warehouseStock.length, loadWarehouseStock]);

  const sources = useMemo(
    () =>
      warehouseStock.filter(
        (s) => s.location === location && (s.unit || "sheets") === "sheets" && !s.isOffcut && Number(s.stockLevel) - Number(s.reserved || 0) > 0
      ),
    [warehouseStock, location]
  );
  const parent = sources.find((s) => s.sku === sku);
  const free = parent ? Math.max(0, Number(parent.stockLevel) - Number(parent.reserved || 0)) : 0;
  const toFormat = normalizeFormat(format);
  const fits = parent ? piecesPerSheet(parent.sheetFormat, format) : 0;
  // Bo'sh qoldirilsa — formatdan hisoblangani
  const k = Math.floor(Number(pieces) || fits);
  const n = Math.floor(Number(qty) || 0);
  const out = n * k;
  const unitPrice = parent && k > 0 ? (Number(parent.unitPriceUsd) || 0) / k : 0;

  // Shu formatdagi, shu gramajli mavjud kartalar (birinchi topilgani — SKU bo'yicha bitta)
  const targets = useMemo(() => {
    if (!parent || !toFormat) return [];
    const seen = new Set<string>();
    return warehouseStock.filter(
      (s) =>
        s.sku !== parent.sku &&
        normalizeFormat(s.sheetFormat) === toFormat &&
        (!parent.grammage || !s.grammage || s.grammage === parent.grammage) &&
        !seen.has(s.sku) &&
        (seen.add(s.sku), true)
    );
  }, [warehouseStock, parent, toFormat]);

  // Tanlangan karta format yoki material o'zgarib, ro'yxatdan chiqsa — yangi karta
  const target = targets.some((t) => t.sku === targetSku) ? targetSku : NEW_CARD;

  const problem = !parent
    ? "Material tanlang"
    : !(n > 0)
      ? "Varaq sonini kiriting"
      : n > free
        ? `Bo'sh qoldiq ${fmt(free)}`
        : !toFormat
          ? "Formatni kiriting"
          : fits === 0 && parent.sheetFormat
            ? "Format sig'maydi"
            : !(k >= 1) || (fits > 0 && k > fits)
              ? `Bir varaqdan ko'pi bilan ${fits}`
              : "";

  const reset = () => {
    setSku("");
    setQty("");
    setFormat("");
    setPieces("");
    setTargetSku(NEW_CARD);
  };

  const submit = async () => {
    if (problem || !parent || busy) return;
    setBusy(true);
    const result = await upsertWarehouseMovementAsync({
      movementNumber: "",
      movementType: "Cutting",
      status: "Completed",
      from: location,
      to: location,
      operator: operator.trim(),
      reason: `Rezka: ${parent.sheetFormat || ""} → ${toFormat.replace("x", "×")}`,
      materialSku: parent.sku,
      materialName: parent.name,
      quantity: n,
      receivedQty: n,
      unit: parent.unit || "sheets",
      items: [
        {
          id: `cut-${Date.now()}`,
          sku: parent.sku,
          name: parent.name,
          quantity: n,
          receivedQty: n,
          unit: parent.unit || "sheets",
          targetFormat: toFormat,
          piecesPerSheet: k,
          targetSku: target === NEW_CARD ? "" : target,
        },
      ],
    });
    setBusy(false);
    if (result) {
      reset();
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] p-0 overflow-hidden bg-card border border-border">
        <DialogHeader className="px-4 py-3 border-b border-border">
          <DialogTitle className="text-xs font-semibold flex items-center gap-1.5">
            <Crop className="size-3.5" />
            Rezka
          </DialogTitle>
          <DialogDescription className="sr-only">Varaqni kichik formatga kesish</DialogDescription>
        </DialogHeader>

        <div className="p-4 grid grid-cols-2 gap-3 text-xs">
          <div className="space-y-1 col-span-2">
            <Label className="text-[11px] text-muted-foreground">Joy</Label>
            <WarehouseSelect
              includeShop
              value={location}
              onValueChange={(v) => {
                setLocation(v.warehouseName);
                setSku("");
              }}
              className="h-8 text-xs"
            />
          </div>

          <div className="space-y-1 col-span-2">
            <Label className="text-[11px] text-muted-foreground">Material</Label>
            <Select value={sku} onValueChange={(v) => setSku(String(v || ""))}>
              <SelectTrigger className="h-8 w-full text-xs">
                <SelectValue>{parent ? `${parent.name} · ${parent.sheetFormat || "—"}` : "Tanlang"}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {sources.map((s) => (
                  <SelectItem key={s.sku} value={s.sku} className="text-xs">
                    {s.name} · {s.sheetFormat || "—"} · {fmt(Math.max(0, Number(s.stockLevel) - Number(s.reserved || 0)))}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Varaq soni</Label>
            <Input type="number" min={1} step={1} value={qty} onChange={(e) => setQty(e.target.value)} className="h-8 text-xs font-mono" />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Yangi format</Label>
            <Input value={format} onChange={(e) => setFormat(e.target.value)} placeholder="500×700" className="h-8 text-xs font-mono" />
          </div>

          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Bir varaqdan</Label>
            <Input
              type="number"
              min={1}
              max={fits || undefined}
              step={1}
              value={pieces}
              placeholder={fits > 0 ? String(fits) : ""}
              onChange={(e) => setPieces(e.target.value)}
              className="h-8 text-xs font-mono"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-muted-foreground">Kesuvchi</Label>
            <Input value={operator} onChange={(e) => setOperator(e.target.value)} className="h-8 text-xs" />
          </div>

          <div className="space-y-1 col-span-2">
            <Label className="text-[11px] text-muted-foreground">Natija kartasi</Label>
            <Select value={target} onValueChange={(v) => setTargetSku(String(v || NEW_CARD))}>
              <SelectTrigger className="h-8 w-full text-xs">
                <SelectValue>
                  {target === NEW_CARD
                    ? parent && toFormat
                      ? `Yangi: ${parent.sku}-${toFormat}`
                      : "Yangi karta"
                    : targets.find((t) => t.sku === target)?.name || target}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NEW_CARD} className="text-xs">
                  Yangi karta
                </SelectItem>
                {targets.map((t) => (
                  <SelectItem key={t.sku} value={t.sku} className="text-xs">
                    {t.name} · {t.sku}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="col-span-2 flex items-center justify-between h-8 px-2 rounded border border-border bg-muted/40 tabular-nums">
            <span className="text-muted-foreground">Chiqadi</span>
            <span className="font-medium">
              {out > 0 ? `${fmt(n)} × ${k} = ${fmt(out)} varaq` : "—"}
              {out > 0 && unitPrice > 0 && <span className="text-muted-foreground font-normal"> · ${fmt(unitPrice)}</span>}
            </span>
          </div>
        </div>

        <DialogFooter className="px-4 py-2.5 border-t border-border items-center">
          {problem && <span className="mr-auto text-[11px] text-muted-foreground">{problem}</span>}
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => onOpenChange(false)}>
            Bekor qilish
          </Button>
          <Button type="button" size="sm" className="h-7 text-xs" disabled={!!problem || busy} onClick={submit}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Crop className="size-3.5" />}
            Kesish
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
