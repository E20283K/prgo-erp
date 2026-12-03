"use client";

import * as React from "react";
import { Factory, Warehouse } from "lucide-react";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/store/workspaceStore";
import { useShallow } from "zustand/react/shallow";
import { SHOP_LOCATION, isShopLocation } from "@/lib/shopFloor";

export interface CompanyWarehouse {
  id: string;
  code: string;
  name: string;
}

/** Tashkilotning yagona ombori (har bir tashkilotda bitta ombor bo'ladi). */
export function useCompanyWarehouse(): CompanyWarehouse | null {
  const { warehousesList, loadWarehouses } = useWorkspaceStore(
    useShallow((s) => ({ warehousesList: s.warehousesList, loadWarehouses: s.loadWarehouses }))
  );

  React.useEffect(() => {
    if (warehousesList.length === 0) loadWarehouses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const first = warehousesList[0];
  return React.useMemo(
    () => (first ? { id: first.id, code: first.code || "", name: first.name || "" } : null),
    [first]
  );
}

/**
 * Bo'sh ombor maydonini tashkilot ombori bilan to'ldiradi: ombor tanlanmaydi, chunki u bitta.
 * `enabled` false bo'lsa (o'tkazilgan hujjat) hech narsa yozilmaydi.
 */
export function useDefaultWarehouse(
  value: string | null | undefined,
  apply: (warehouse: CompanyWarehouse) => void,
  enabled = true
) {
  const warehouse = useCompanyWarehouse();
  const applyRef = React.useRef(apply);
  React.useEffect(() => {
    applyRef.current = apply;
  });
  React.useEffect(() => {
    if (enabled && warehouse?.name && !(value || "").trim()) applyRef.current(warehouse);
  }, [enabled, warehouse, value]);
  return warehouse;
}

export interface LocationSelectProps {
  value?: string | null;
  onValueChange: (name: string) => void;
  disabled?: boolean;
  className?: string;
}

/** Ombor yoki Sex: hujjat qayerdan / qayerga ekanini tanlash */
export function LocationSelect({ value, onValueChange, disabled = false, className }: LocationSelectProps) {
  const warehouse = useCompanyWarehouse();
  const warehouseName = warehouse?.name || "Ombor";
  const isShop = isShopLocation(value);
  const isWarehouse = !!(value || "").trim() && !isShop;

  const options = [
    { key: "warehouse", label: warehouseName, icon: Warehouse, active: isWarehouse, name: warehouseName },
    { key: "shop", label: SHOP_LOCATION, icon: Factory, active: isShop, name: SHOP_LOCATION },
  ];

  return (
    <div
      role="radiogroup"
      className={cn("grid grid-cols-2 h-7 rounded-md border border-border bg-muted/20 p-0.5 text-xs", className)}
    >
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          role="radio"
          aria-checked={o.active}
          disabled={disabled}
          onClick={() => onValueChange(o.name)}
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-sm px-2 text-muted-foreground transition-colors disabled:cursor-not-allowed disabled:opacity-60",
            o.active ? "bg-card text-foreground font-medium ring-1 ring-border" : "hover:text-foreground"
          )}
        >
          <o.icon className="size-3.5 shrink-0" />
          <span className="truncate">{o.label}</span>
        </button>
      ))}
    </div>
  );
}
