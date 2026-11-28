"use client";

import React, { useState, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useWorkspaceStore } from "@/store/workspaceStore";
import { useShallow } from "zustand/react/shallow";
import { WarehouseSelect } from "@/components/common/WarehouseSelect";
import { Scissors, Check, PackagePlus, AlertCircle, ArrowRight } from "lucide-react";

interface ReturnOffcutDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const COMMON_OFFCUT_SIZES = ["470×700", "350×700", "500×700", "320×450", "250×700"];

/** "700×1000", "700x1000 mm" → area; 0 when it cannot be read. */
function parseSheetArea(format?: string | null): number {
  const m = (format || "").match(/(\d+(?:[.,]\d+)?)\s*[x×х*]\s*(\d+(?:[.,]\d+)?)/i);
  if (!m) return 0;
  return Number(m[1].replace(",", ".")) * Number(m[2].replace(",", "."));
}

export function ReturnOffcutDialog({ open, onOpenChange }: ReturnOffcutDialogProps) {
  const { warehouseStock, productionQueue, upsertWarehouseMovementAsync } = useWorkspaceStore(
    useShallow((s) => ({ warehouseStock: s.warehouseStock, productionQueue: s.productionQueue, upsertWarehouseMovementAsync: s.upsertWarehouseMovementAsync }))
  );

  // Filter paper substrates that can be cut
  const paperSubstrates = useMemo(() => {
    const seen = new Set<string>(); return warehouseStock.filter(
      (s) => s.category === "Paper & Board" && !s.isOffcut && !seen.has(s.sku) && (seen.add(s.sku), true)
    );
  }, [warehouseStock]);

  const [selectedParentSku, setSelectedParentSku] = useState<string>(
    paperSubstrates[0]?.sku || ""
  );
  const [selectedWorkOrder, setSelectedWorkOrder] = useState<string>(
    productionQueue[0]?.id || "WO-DIRECT"
  );
  const [cutDimensions, setCutDimensions] = useState<string>("");
  const [quantity, setQuantity] = useState<string>("");
  const [location, setLocation] = useState<string>("");
  const [operator, setOperator] = useState<string>("");

  const parentMaterial = useMemo(() => {
    return warehouseStock.find((s) => s.sku === selectedParentSku);
  }, [warehouseStock, selectedParentSku]);

  const [valuationPercent, setValuationPercent] = useState<string>("100");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Preview only: the server computes the posted value the same way
  // (parent price × area ratio × valuation) when the document is completed.
  const estimatedUnitPrice = useMemo(() => {
    const parentPrice = Number(parentMaterial?.unitPriceUsd) || 0;
    const parentArea = parseSheetArea(parentMaterial?.sheetFormat);
    const cutArea = parseSheetArea(cutDimensions);
    const ratio = parentArea > 0 ? (cutArea > 0 ? Math.min(1, cutArea / parentArea) : 0) : 1;
    const valuation = Math.min(100, Math.max(0, parseFloat(valuationPercent) || 0)) / 100;
    return Number((parentPrice * ratio * valuation).toFixed(3));
  }, [parentMaterial, cutDimensions, valuationPercent]);

  const offcutSku = `${selectedParentSku}-OFF`;
  const offcutName = `${parentMaterial?.name || "Material"} (${cutDimensions || "—"}) [Delovoy otxod]`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseInt(quantity, 10);
    if (!qty || qty <= 0 || !parentMaterial || !location.trim() || !cutDimensions.trim() || isSubmitting) return;

    const unit = parentMaterial.unit || "sheets";
    const workOrderId = selectedWorkOrder && selectedWorkOrder !== "WO-DIRECT" ? selectedWorkOrder : "";
    setIsSubmitting(true);
    // Posted as a completed "CuttingReturn" warehouse document: the server receives the offcut
    // into its "-OFF" card, values it, and the amount is credited to the work order cost.
    const result = await upsertWarehouseMovementAsync({
      movementNumber: "",
      movementType: "CuttingReturn",
      status: "Completed",
      from: "Kesish sexi",
      to: location.trim(),
      workOrderId,
      operator: operator.trim(),
      reason: `Delovoy otxod kirimi${workOrderId ? ` — ${workOrderId}` : ""}`,
      materialSku: parentMaterial.sku,
      materialName: parentMaterial.name,
      sheetFormat: cutDimensions.trim(),
      quantity: qty,
      receivedQty: qty,
      unit,
      items: [
        {
          id: `item-${Date.now()}`,
          sku: parentMaterial.sku,
          name: parentMaterial.name,
          sheetFormat: cutDimensions.trim(),
          quantity: qty,
          receivedQty: qty,
          unit,
          valuationPercent: Math.min(100, Math.max(0, parseFloat(valuationPercent) || 0)),
        },
      ],
    });
    setIsSubmitting(false);

    // On failure the store has already shown the server's error; keep the dialog open.
    if (result) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] p-0 overflow-hidden border border-border shadow-xl">
        <form onSubmit={handleSubmit}>
          {/* Header */}
          <DialogHeader className="p-4 bg-muted/40 border-b border-border">
            <div className="flex items-center gap-2">
              <div className="size-8 rounded bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
                <Scissors className="size-4" />
              </div>
              <div>
                <DialogTitle className="text-sm font-semibold tracking-tight">
                  Kesimdan qolgan qog'ozni kirim qilish (Delovoy Otxod)
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Katta formatli qog'ozdan kesilgandan keyingi yaroqli qoldiqlarni omborga kirim qilish
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Form Content */}
          <div className="p-4 space-y-3.5 text-xs">
            {/* Parent substrate selection */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-medium text-foreground">
                  Asosiy kesilgan qog'oz (Parent Substrate):
                </Label>
                {parentMaterial && (
                  <span className="text-[11px] text-muted-foreground">
                    Zaxirada: <b className="text-foreground">{parentMaterial.available.toLocaleString()}</b> {parentMaterial.unit}
                  </span>
                )}
              </div>
              <Select
                value={selectedParentSku}
                onValueChange={(val) => {
                  if (val) setSelectedParentSku(val);
                }}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Qog'oz xomashyosini tanlang..." />
                </SelectTrigger>
                <SelectContent className="text-xs">
                  {paperSubstrates.map((s, idx) => (
                    <SelectItem key={`${s.sku}-${idx}`} value={s.sku} className="text-xs">
                      {s.sku} — {s.name} ({s.sheetFormat || "700×1000"})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Work order and dimensions grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-foreground">
                  Buyurtma (Work Order):
                </Label>
                <Select
                  value={selectedWorkOrder}
                  onValueChange={(val) => {
                    if (val) setSelectedWorkOrder(val);
                  }}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Buyurtmani tanlang..." />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    {productionQueue.map((wo) => (
                      <SelectItem key={wo.id} value={wo.id} className="text-xs">
                        {wo.id} — {wo.product}
                      </SelectItem>
                    ))}
                    <SelectItem value="WO-DIRECT" className="text-xs">
                      Boshqa / Sexning to'g'ridan-to'g'ri kesimi
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-foreground">
                  Qoldiq o'lchami (Format / mm):
                </Label>
                <Input
                  value={cutDimensions}
                  onChange={(e) => setCutDimensions(e.target.value)}
                  placeholder="masalan: 470×700"
                  className="h-8 text-xs font-mono"
                  required
                />
              </div>
            </div>

            {/* Quick Dimension Presets */}
            <div className="flex items-center gap-1.5 pt-0.5">
              <span className="text-[11px] text-muted-foreground">Tezkor formatlar:</span>
              <div className="flex items-center gap-1 flex-wrap">
                {COMMON_OFFCUT_SIZES.map((size) => (
                  <button
                    type="button"
                    key={size}
                    onClick={() => setCutDimensions(size)}
                    className={`px-1.5 py-0.5 text-[10px] rounded font-mono border transition-colors ${
                      cutDimensions === size
                        ? "bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40 font-semibold"
                        : "bg-muted/60 text-muted-foreground hover:text-foreground border-border"
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>

            <Separator className="my-1" />

            {/* Quantity and Location */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-foreground">
                  Kirim miqdori (Qoldiq soni):
                </Label>
                <div className="relative">
                  <Input
                    type="number"
                    min="1"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="h-8 text-xs font-mono pr-12"
                    required
                  />
                  <span className="absolute right-2 top-2 text-[10px] text-muted-foreground font-mono">
                    {parentMaterial?.unit || "varaq"}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-foreground">
                  Ombordagi saqlash joyi *
                </Label>
                <WarehouseSelect
                  value={location}
                  onValueChange={(val) => setLocation(val.warehouseName)}
                  placeholder="Omborni tanlang..."
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-foreground">Qoldiq bahosi, %</Label>
              <Input
                type="number"
                min="0"
                max="100"
                value={valuationPercent}
                onChange={(e) => setValuationPercent(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </div>

            {/* Operator & Price */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-foreground">
                  Mas'ul shaxs (Gilotina ustasi / Operator):
                </Label>
                <Input
                  value={operator}
                  onChange={(e) => setOperator(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-foreground">
                  Hisoblangan tannarx (1 varaq):
                </Label>
                <div className="h-8 px-2.5 rounded border border-border bg-muted/40 flex items-center justify-between font-mono text-xs text-foreground">
                  <span>${estimatedUnitPrice} USD</span>
                  <span className="text-[10px] text-muted-foreground">
                    Jami: ${(estimatedUnitPrice * (parseInt(quantity, 10) || 0)).toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            {/* Live Registration Preview Card */}
            <div className="p-2.5 rounded-md bg-amber-500/10 border border-amber-500/25 space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <PackagePlus className="size-3.5" />
                  Kirim qilinadigan Nomenklatura:
                </span>
                <Badge variant="outline" className="text-[10px] py-0 px-1 border-amber-500/40 text-amber-700 dark:text-amber-300">
                  {offcutSku}
                </Badge>
              </div>
              <p className="text-[11px] text-amber-900/80 dark:text-amber-200/80 font-mono truncate">
                {offcutName}
              </p>
              <p className="text-[10px] text-muted-foreground pt-0.5">
                Ushbu qoldiq avtomatik ravishda <b>"Delovoy Otxodlar"</b> toifasiga o'tkaziladi. Kelgusi buyurtmalarda hisobchilar yangi qog'oz kesmasdan shu o'lchamdan foydalanishlari mumkin.
              </p>
            </div>
          </div>

          {/* Footer */}
          <DialogFooter className="p-3 bg-muted/40 border-t border-border flex items-center justify-between sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 text-xs"
            >
              Bekor qilish
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting || !location.trim() || !parentMaterial}
              className="bg-amber-600 hover:bg-amber-700 text-white h-8 text-xs gap-1.5 shadow-none"
            >
              <Check className="size-3.5" />
              <span>Omborga kirim qilish (Post & Receive)</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
