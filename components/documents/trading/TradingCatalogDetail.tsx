"use client";

import React, { useState, useMemo, useCallback } from "react";
import dynamic from "next/dynamic";
import {
  GridCell,
  GridCellKind,
  GridColumn,
  Item,
  GridSelection,
  CompactSelection,
  GridColumnIcon,
} from "@glideapps/glide-data-grid";
import "@glideapps/glide-data-grid/dist/index.css";
import { DocumentTab, useWorkspaceStore } from "@/store/workspaceStore";
import { useShallow } from "zustand/react/shallow";
import { DocumentHeader } from "@/components/documents/common/DocumentShell";
import { GLIDE_LIGHT_THEME, GLIDE_DARK_THEME } from "@/components/grid/DataGrid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tag,
  Save,
  Check,
  Warehouse,
  History,
  Truck,
  Camera,
  ZoomIn,
  Trash2,
} from "lucide-react";
import { MaterialImageModal } from "@/components/documents/MaterialImageModal";
import { MaterialImageUploadDialog } from "@/components/documents/MaterialImageUploadDialog";
import { TradingCatalogItemRecord, TradingCatalogImageRecord, TRADING_UNITS } from "./types";

const DataEditor = dynamic(
  () => import("@glideapps/glide-data-grid").then((mod) => mod.DataEditor),
  { ssr: false }
);

interface StockMovementRow {
  id: string;
  date: string;
  type: "Kirim (Import)" | "Chiqim (Sotuv)" | "Rezerv";
  docNo: string;
  partner: string;
  qty: number;
  balanceAfter: number;
  priceFormatted: string;
}

export function TradingCatalogDetail({ tab }: { tab: DocumentTab }) {
  const {
    setTabUnsaved,
    closeTab,
    addNotification,
    openTab,
    theme,
    tradingSales,
    tradingImports,
    loadTradingData,
    upsertTradingCatalogItemAsync,
  } = useWorkspaceStore(
    useShallow((s) => ({ setTabUnsaved: s.setTabUnsaved, closeTab: s.closeTab, addNotification: s.addNotification, openTab: s.openTab, theme: s.theme, tradingSales: s.tradingSales, tradingImports: s.tradingImports, loadTradingData: s.loadTradingData, upsertTradingCatalogItemAsync: s.upsertTradingCatalogItemAsync }))
  );
  const isDark = theme === "dark";
  const rawData: Partial<TradingCatalogItemRecord> = tab.documentData || {};

  React.useEffect(() => {
    if (!tradingSales || tradingSales.length === 0) {
      loadTradingData("sales");
    }
    if (!tradingImports || tradingImports.length === 0) {
      loadTradingData("imports");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Image & Dialog States
  const [imageUrl, setImageUrl] = useState<string>(rawData.imageUrl || "");
  const [images, setImages] = useState<TradingCatalogImageRecord[]>(rawData.images || []);
  const [isImageModalOpen, setIsImageModalOpen] = useState<boolean>(false);
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState<boolean>(false);
  const directFileInputRef = React.useRef<HTMLInputElement | null>(null);

  const handleDirectFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("sku", rawData.sku || sku || "accessory");

      const res = await fetch("/api/v1/trading/catalog/upload", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (json.success && json.url) {
        setImageUrl(json.url);
        setTabUnsaved(tab.id, true);
        addNotification({
          title: "Rasm yuklandi",
          description: `${file.name} serverga saqlandi.`,
          severity: "success",
        });
        return;
      }
    } catch (_) {
      // Fallback to FileReader
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      if (dataUrl) {
        setImageUrl(dataUrl);
        setTabUnsaved(tab.id, true);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setImageUrl("");
    setTabUnsaved(tab.id, true);
  };

  // Form State
  const [sku] = useState<string>(rawData.sku || "");
  const [name, setName] = useState<string>(rawData.name || "");
  const [category, setCategory] = useState<
    "Tugmalar" | "Fermuarlar" | "Jakkard" | "Iplar" | "Yorliqlar" | "Furnitura"
  >(rawData.category || "Tugmalar");
  const [unit, setUnit] = useState<string>(rawData.unit || "dona");

  // Pricing
  const [priceUZS, setPriceUZS] = useState<number>(rawData.priceUZS || 0);
  const [wholesalePriceUZS, setWholesalePriceUZS] = useState<number>(
    rawData.wholesalePriceUZS || 0
  );
  const [retailPriceUZS, setRetailPriceUZS] = useState<number>(
    rawData.retailPriceUZS || 0
  );
  const [exchangeRate, setExchangeRate] = useState<number>(12850);

  // Stock
  const [stockQty, setStockQty] = useState<number>(rawData.stockQty || 0);
  const [minStockLevel, setMinStockLevel] = useState<number>(rawData.minStockLevel || 0);
  const [origin, setOrigin] = useState<string>(rawData.origin || "Guangzhou, Xitoy");

  // Technical Specs
  const [material, setMaterial] = useState<string>(rawData.material || "");
  const [colorCode, setColorCode] = useState<string>(rawData.colorCode || "");
  const [dimensions, setDimensions] = useState<string>(rawData.dimensions || "");
  const [supplier, setSupplier] = useState<string>(rawData.supplier || "");
  const [notes, setNotes] = useState<string>(rawData.notes || "");

  const priceUSD = exchangeRate > 0 ? priceUZS / exchangeRate : 0;

  // Real-world warehouse stock movements derived from actual Sales & Imports
  const stockMovements: StockMovementRow[] = useMemo(() => {
    if (!sku) return [];
    const list: StockMovementRow[] = [];

    // 1. Gather all sales with this sku
    (tradingSales || []).forEach((sale) => {
      (sale.items || []).forEach((it) => {
        if (it.sku && it.sku.toLowerCase() === sku.toLowerCase()) {
          list.push({
            id: `mov-sale-${sale.id}-${it.id}`,
            date: sale.date,
            type: "Chiqim (Sotuv)",
            docNo: sale.docNo,
            partner: sale.customer,
            qty: -Number(it.quantity),
            balanceAfter: 0,
            priceFormatted:
              sale.currency === "UZS"
                ? `${(it.unitPriceUZS || it.unitPrice || 0).toLocaleString()} UZS`
                : `$${(it.unitPriceUSD || 0).toFixed(3)}`,
          });
        }
      });
    });

    // 2. Gather all imports with this sku
    (tradingImports || []).forEach((imp) => {
      (imp.items || []).forEach((it) => {
        if (it.sku && it.sku.toLowerCase() === sku.toLowerCase()) {
          list.push({
            id: `mov-imp-${imp.id}-${it.id}`,
            date: imp.date,
            type: "Kirim (Import)",
            docNo: imp.batchNo,
            partner: imp.supplier,
            qty: Number(it.quantity),
            balanceAfter: 0,
            priceFormatted: `$${(it.fobPriceUSD || 0).toFixed(3)} FOB`,
          });
        }
      });
    });

    // Sort by date descending
    list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    // Calculate balanceAfter backwards or forwards based on current stockQty
    let runningBal = Number(stockQty) || 0;
    for (let i = 0; i < list.length; i++) {
      list[i].balanceAfter = runningBal;
      runningBal = Math.max(0, runningBal - list[i].qty);
    }

    return list;
  }, [tradingSales, tradingImports, sku, stockQty]);

  const [gridSelection, setGridSelection] = useState<GridSelection>({
    columns: CompactSelection.empty(),
    rows: CompactSelection.empty(),
  });

  const movementColumns = useMemo<GridColumn[]>(
    () => [
      { id: "date", title: "Sana", width: 110, icon: GridColumnIcon.HeaderDate },
      { id: "type", title: "Operatsiya Turi", width: 150, icon: GridColumnIcon.HeaderSingleValue },
      { id: "docNo", title: "Hujjat №", width: 140, icon: GridColumnIcon.HeaderReference },
      { id: "partner", title: "Kontragent (Xaridor / Zavod)", width: 260, icon: GridColumnIcon.HeaderString },
      { id: "qty", title: "Miqdor", width: 120, icon: GridColumnIcon.HeaderNumber },
      { id: "balanceAfter", title: "Qoldiq Zaxira", width: 130, icon: GridColumnIcon.HeaderNumber },
      { id: "priceFormatted", title: "Narx", width: 120, icon: GridColumnIcon.HeaderNumber },
    ],
    []
  );

  const getCellContent = useCallback(
    (cell: Item): GridCell => {
      const [colIndex, rowIndex] = cell;
      const mov = stockMovements[rowIndex];
      const col = movementColumns[colIndex];
      if (!mov || !col) return { kind: GridCellKind.Loading, allowOverlay: false };

      if (col.id === "date" || col.id === "docNo" || col.id === "partner" || col.id === "priceFormatted") {
        const val = String((mov as any)[col.id] || "");
        return {
          kind: GridCellKind.Text,
          data: val,
          displayData: val,
          allowOverlay: false,
          readonly: true,
          themeOverride: col.id === "docNo" ? { baseFontStyle: "bold 11px monospace" } : undefined,
        };
      }

      if (col.id === "type") {
        const isKirim = mov.type.includes("Kirim");
        return {
          kind: GridCellKind.Text,
          data: mov.type,
          displayData: mov.type,
          allowOverlay: false,
          readonly: true,
          themeOverride: {
            textDark: isKirim ? (isDark ? "#4ade80" : "#15803d") : (isDark ? "#38bdf8" : "#0284c7"),
            baseFontStyle: "600 11px sans-serif",
          },
        };
      }

      if (col.id === "qty") {
        const isNeg = mov.qty < 0;
        return {
          kind: GridCellKind.Number,
          data: mov.qty,
          displayData: `${mov.qty > 0 ? "+" : ""}${mov.qty.toLocaleString()}`,
          allowOverlay: false,
          readonly: true,
          contentAlign: "right",
          themeOverride: {
            textDark: isNeg ? (isDark ? "#fb7185" : "#e11d48") : (isDark ? "#4ade80" : "#15803d"),
            baseFontStyle: "bold 11px monospace",
          },
        };
      }

      if (col.id === "balanceAfter") {
        return {
          kind: GridCellKind.Number,
          data: mov.balanceAfter,
          displayData: `${mov.balanceAfter.toLocaleString()} ${unit}`,
          allowOverlay: false,
          readonly: true,
          contentAlign: "right",
          themeOverride: {
            baseFontStyle: "600 11px monospace",
          },
        };
      }

      return { kind: GridCellKind.Text, data: "", displayData: "", allowOverlay: false };
    },
    [movementColumns, stockMovements, unit, isDark]
  );

  const handleCellActivated = useCallback(
    (cell: Item) => {
      const [, rowIndex] = cell;
      const row = stockMovements[rowIndex];
      if (!row) return;

      if (row.type.includes("Sotuv")) {
        openTab({
          id: row.docNo,
          title: `${row.docNo}`,
          type: "trading-sale",
          module: "trading",
          documentData: { id: row.docNo, docNo: row.docNo, customer: row.partner },
        });
      } else if (row.type.includes("Import")) {
        openTab({
          id: row.docNo,
          title: `${row.docNo}`,
          type: "trading-import",
          module: "trading",
          documentData: { id: row.docNo, batchNo: row.docNo },
        });
      }
    },
    [stockMovements, openTab]
  );

  const handleSave = async (): Promise<boolean> => {
    if (!sku.trim() || !name.trim()) {
      addNotification({
        title: "Xatolik",
        description: "Artikul (SKU) va tovar nomini kiritish majburiy.",
        severity: "error",
      });
      return false;
    }

    const payload: Partial<TradingCatalogItemRecord> = {
      id: rawData.id && !rawData.id.startsWith("draft-") && !rawData.id.startsWith("TRD-ACC-") ? rawData.id : undefined,
      sku,
      name,
      category,
      unit,
      priceUZS,
      priceUSD,
      wholesalePriceUZS,
      retailPriceUZS,
      stockQty,
      minStockLevel,
      origin,
      material,
      colorCode,
      dimensions,
      supplier,
      imageUrl: imageUrl || undefined,
      images,
      notes,
    };
    const saved = await upsertTradingCatalogItemAsync(payload);
    if (!saved) {
      addNotification({
        title: "Xatolik yuz berdi",
        description: "Mahsulotni bazaga saqlashda xatolik yuz berdi.",
        severity: "error",
      });
      return false;
    }

    setTabUnsaved(tab.id, false);
    addNotification({
      title: "Mahsulot saqlandi",
      description: `${sku}: ${name} narxlari va parametrlari bazaga muvaffaqiyatli saqlandi.`,
      severity: "success",
      link: { module: "warehouse", subModule: "trading-catalog" },
    });
    return true;
  };

  const handleCreateShipment = () => {
    const draftId = `draft-shp-${Date.now()}`;
    openTab({
      id: draftId,
      title: `Yangi ombor chiqimi (${sku})`,
      type: "warehouse-shipment",
      module: "warehouse",
      isUnsaved: true,
      documentData: {
        id: draftId,
        shipmentNumber: "",
        date: new Date().toISOString().split("T")[0],
        status: "Draft",
        items: [
          {
            id: `item-${Date.now()}`,
            sku: sku,
            name: name,
            category: category,
            unit: unit,
            shippedQty: 1000,
            orderQty: 1000,
            unitPrice: priceUZS,
            totalPrice: 1000 * priceUZS,
            accountCode: "2910",
            tradingCatalogId: sku,
            notes: "2910 Aksessuarlar katalogidan yuklangan",
          },
        ],
      },
    });
  };

  return (
    <div className="w-full h-full bg-background flex flex-col overflow-hidden text-xs">
      {/* 1C Standard Document Header */}
      <DocumentHeader
        icon={Tag}
        title={`${sku}: ${name}`}
        docNo={sku}
        status={stockQty > minStockLevel ? "Active" : "Warning"}
        actions={
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={handleCreateShipment}
              className="h-7 px-2.5 text-xs gap-1.5 font-medium cursor-pointer"
            >
              <Truck className="w-3.5 h-3.5 text-primary" />
              <span className="hidden sm:inline">Chiqimga chiqarish</span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={handleSave}
              className="h-7 px-2.5 text-xs gap-1.5 font-medium cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Saqlash</span>
            </Button>

            <Button
              size="sm"
              onClick={async () => {
                const ok = await handleSave();
                if (ok) closeTab(tab.id);
              }}
              className="h-7 px-3 bg-primary hover:bg-primary/90 text-primary-foreground text-xs gap-1.5 font-medium shadow-none cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Saqlash va yopish</span>
            </Button>
          </>
        }
      />

      {/* SINGLE UNIFIED PAGE BODY */}
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {/* ALL TOP FORM FIELDS, PRICING & SPECS (NO SUB-TABS) */}
        <div className="p-3 border-b border-border bg-card shrink-0 space-y-2.5 overflow-y-auto max-h-[42vh]">
          {/* TOP SECTION: PHOTO CARD ON LEFT + METRICS ON RIGHT */}
          <div className="flex flex-col sm:flex-row gap-3 items-start">
            {/* PRODUCT PHOTO CONTAINER */}
            <div className="w-full sm:w-36 shrink-0 flex flex-col gap-1.5">
              <input
                ref={directFileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleDirectFileUpload}
              />
              <div
                className="w-full h-32 rounded border border-border bg-muted/20 overflow-hidden flex flex-col items-center justify-center relative group cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => {
                  if (imageUrl) {
                    setIsImageModalOpen(true);
                  } else {
                    setIsUploadDialogOpen(true);
                  }
                }}
                title={imageUrl ? "Rasmni to'liq ko'rish (Zoom)" : "Rasm yuklash"}
              >
                {imageUrl ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imageUrl}
                      alt={name || "Aksessuar"}
                      className="size-full object-contain p-1 select-none"
                    />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5">
                      <Button
                        size="icon"
                        variant="secondary"
                        className="h-6 w-6"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsImageModalOpen(true);
                        }}
                        title="Kattalashtirish"
                      >
                        <ZoomIn className="size-3" />
                      </Button>
                      <Button
                        size="icon"
                        variant="secondary"
                        className="h-6 w-6"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsUploadDialogOpen(true);
                        }}
                        title="Almashtirish"
                      >
                        <Camera className="size-3" />
                      </Button>
                      <Button
                        size="icon"
                        variant="destructive"
                        className="h-6 w-6"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveImage();
                        }}
                        title="O'chirish"
                      >
                        <Trash2 className="size-3" />
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center text-center p-2 text-muted-foreground gap-1">
                    <Camera className="size-5 text-muted-foreground/60" />
                    <span className="text-[10px] font-medium leading-tight">Rasm yuklash</span>
                  </div>
                )}
              </div>

              {/* Photo Action Buttons */}
              <div className="flex items-center gap-1 w-full">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setIsUploadDialogOpen(true)}
                  className="h-6 px-1.5 text-[10px] flex-1 gap-1"
                >
                  <Camera className="size-3 text-muted-foreground" />
                  <span>{imageUrl ? "Almashtirish" : "Yuklash"}</span>
                </Button>
                {imageUrl && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleRemoveImage}
                    className="h-6 px-1.5 text-[10px] text-muted-foreground hover:text-destructive"
                    title="Rasmni o'chirish"
                  >
                    <Trash2 className="size-3" />
                  </Button>
                )}
              </div>
            </div>

            {/* TOP METRIC CARDS */}
            <div className="flex-1 grid grid-cols-2 lg:grid-cols-4 gap-2 w-full">
              <div className="p-2 rounded border border-border bg-muted/20 space-y-0.5">
                <span className="text-[10px] text-muted-foreground uppercase font-semibold">Standart Narx:</span>
                <div className="text-sm font-mono font-bold text-primary">{priceUZS.toLocaleString()} UZS</div>
                <span className="text-[10px] text-muted-foreground font-mono">~${priceUSD.toFixed(3)} USD</span>
              </div>

              <div className="p-2 rounded border border-border bg-muted/20 space-y-0.5">
                <span className="text-[10px] text-muted-foreground uppercase font-semibold">Ulgurji Narx (50k+):</span>
                <div className="text-sm font-mono font-bold text-emerald-600 dark:text-emerald-400">{wholesalePriceUZS.toLocaleString()} UZS</div>
                <span className="text-[10px] text-muted-foreground font-mono">Muntazam fabrikalarga</span>
              </div>

              <div className="p-2 rounded border border-border bg-muted/20 space-y-0.5">
                <span className="text-[10px] text-muted-foreground uppercase font-semibold">Joriy Zaxira:</span>
                <div className="text-sm font-mono font-bold text-emerald-600 dark:text-emerald-400">{stockQty.toLocaleString()} {unit}</div>
                <span className="text-[10px] text-muted-foreground">Toshkent Omborida</span>
              </div>

              <div className="p-2 rounded border border-border bg-muted/20 space-y-0.5">
                <span className="text-[10px] text-muted-foreground uppercase font-semibold">Minimal Chegara:</span>
                <div className="text-sm font-mono font-bold text-foreground">{minStockLevel.toLocaleString()} {unit}</div>
                <span className="text-[10px] text-muted-foreground">Xavfsiz qoldiq</span>
              </div>
            </div>
          </div>

          {/* EDITABLE PARAMETERS ROW 1 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            <div>
              <Label className="text-[10px] text-muted-foreground uppercase font-semibold">Mahsulot Nomi:</Label>
              <Input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setTabUnsaved(tab.id, true);
                }}
                className="h-7 text-xs mt-0.5"
              />
            </div>

            <div className="flex gap-1.5">
              <div className="flex-1">
                <Label className="text-[10px] text-muted-foreground uppercase font-semibold">Kategoriya:</Label>
                <Select
                  value={category}
                  onValueChange={(val: any) => {
                    setCategory(val);
                    setTabUnsaved(tab.id, true);
                  }}
                >
                  <SelectTrigger className="h-7 text-xs mt-0.5">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    <SelectItem value="Tugmalar">Tugmalar</SelectItem>
                    <SelectItem value="Fermuarlar">Fermuarlar</SelectItem>
                    <SelectItem value="Jakkard">Jakkard</SelectItem>
                    <SelectItem value="Iplar">Iplar</SelectItem>
                    <SelectItem value="Yorliqlar">Yorliqlar</SelectItem>
                    <SelectItem value="Furnitura">Furnitura</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="w-24">
                <Label className="text-[10px] text-muted-foreground uppercase font-semibold">Birlik:</Label>
                <Select
                  value={unit}
                  onValueChange={(val) => {
                    setUnit(val || "dona");
                    setTabUnsaved(tab.id, true);
                  }}
                >
                  <SelectTrigger className="h-7 text-xs mt-0.5">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    {TRADING_UNITS.map((u) => (
                      <SelectItem key={u.value} value={u.value}>
                        {u.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="text-[10px] text-muted-foreground uppercase font-semibold">B2B Standart Narx (UZS):</Label>
              <MoneyInput
                thousandSeparator=" "
                decimalScale={0}
                value={priceUZS}
                onValueChange={(values) => {
                  setPriceUZS(values.floatValue ?? 0);
                  setTabUnsaved(tab.id, true);
                }}
                className="h-7 text-xs font-mono text-right mt-0.5"
              />
            </div>

            <div>
              <Label className="text-[10px] text-muted-foreground uppercase font-semibold">Ulgurji Narx (UZS):</Label>
              <MoneyInput
                thousandSeparator=" "
                decimalScale={0}
                value={wholesalePriceUZS}
                onValueChange={(values) => {
                  setWholesalePriceUZS(values.floatValue ?? 0);
                  setTabUnsaved(tab.id, true);
                }}
                className="h-7 text-xs font-mono text-right mt-0.5"
              />
            </div>
          </div>

          {/* EDITABLE PARAMETERS ROW 2 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            <div>
              <Label className="text-[10px] text-muted-foreground uppercase font-semibold">Material / Xomashyo:</Label>
              <Input
                value={material}
                onChange={(e) => {
                  setMaterial(e.target.value);
                  setTabUnsaved(tab.id, true);
                }}
                className="h-7 text-xs mt-0.5"
              />
            </div>

            <div>
              <Label className="text-[10px] text-muted-foreground uppercase font-semibold">Rang / Qoplama Kodi:</Label>
              <Input
                value={colorCode}
                onChange={(e) => {
                  setColorCode(e.target.value);
                  setTabUnsaved(tab.id, true);
                }}
                className="h-7 text-xs font-mono mt-0.5"
              />
            </div>

            <div>
              <Label className="text-[10px] text-muted-foreground uppercase font-semibold">O&apos;lchamlari:</Label>
              <Input
                value={dimensions}
                onChange={(e) => {
                  setDimensions(e.target.value);
                  setTabUnsaved(tab.id, true);
                }}
                className="h-7 text-xs mt-0.5"
              />
            </div>

            <div>
              <Label className="text-[10px] text-muted-foreground uppercase font-semibold">Ishlab Chiqaruvchi Manba:</Label>
              <Input
                value={origin}
                onChange={(e) => {
                  setOrigin(e.target.value);
                  setTabUnsaved(tab.id, true);
                }}
                className="h-7 text-xs mt-0.5"
              />
            </div>
          </div>
        </div>

        {/* BOTTOM REAL DATA: GLIDE DATA GRID MOVEMENTS LIST */}
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* TOOLBAR */}
          <div className="px-3 h-8 border-b border-border bg-card shrink-0 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-3.5 h-3.5 text-primary" />
              <span className="font-semibold text-xs text-foreground">
                Kirim-Chiqim Partiyalar Tarixi (Katalog Kartochkasi)
              </span>
              <Badge variant="secondary" className="font-mono text-[10px] h-4.5 px-1.5">
                {stockMovements.length} ta operatsiya
              </Badge>
            </div>
            <div className="text-[11px] text-muted-foreground font-mono">
              Ikkita marta bosing (F12) — Asos hujjatni ochish
            </div>
          </div>

          {/* GLIDE CANVAS */}
          <div className="flex-1 min-h-0 relative">
            <div className="absolute inset-0">
              <DataEditor
                columns={movementColumns}
                rows={stockMovements.length}
                getCellContent={getCellContent}
                onCellActivated={handleCellActivated}
                gridSelection={gridSelection}
                onGridSelectionChange={setGridSelection}
                rowMarkers="both"
                freezeColumns={1}
                smoothScrollX
                smoothScrollY
                theme={isDark ? GLIDE_DARK_THEME : GLIDE_LIGHT_THEME}
                width="100%"
                height="100%"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Image Preview & Upload Modals */}
      <MaterialImageModal
        isOpen={isImageModalOpen && Boolean(imageUrl)}
        onClose={() => setIsImageModalOpen(false)}
        data={
          imageUrl
            ? {
                imageUrl,
                title: name || sku,
                sku,
                category,
                spec: dimensions || material,
                stock: stockQty,
                unit,
                location: origin,
                supplier,
                status: stockQty > minStockLevel ? "Active" : "Low Stock",
              }
            : null
        }
      />

      <MaterialImageUploadDialog
        isOpen={isUploadDialogOpen}
        onClose={() => setIsUploadDialogOpen(false)}
        materialName={name || "Aksessuar"}
        materialSku={sku}
        currentImageUrl={imageUrl}
        onSave={(newUrl) => {
          setImageUrl(newUrl);
          setTabUnsaved(tab.id, true);
        }}
      />
    </div>
  );
}
