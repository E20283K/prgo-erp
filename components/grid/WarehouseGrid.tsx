"use client";

import React, { useCallback, useState, useEffect, useMemo } from "react";
import { useRegistryState } from "@/hooks/use-registry-state";
import type { MaterialDeficitRow } from "@/lib/deficits";
import { 
  GridCell, 
  GridCellKind, 
  GridColumn, 
  Item, 
  GridSelection, 
  CompactSelection, 
  GridColumnIcon,
} from "@glideapps/glide-data-grid";
import { GridEditor } from "@/components/grid/GridEditor";
import "@glideapps/glide-data-grid/dist/index.css";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFindShortcut } from "@/hooks/use-find-shortcut";
import { Separator } from "@/components/ui/separator";
import { 
  Plus, 
  Download, 
  Printer, 
  Search, 
  Check,
  Lock,
  FileText,
  Save,
  X,
  Scissors,
  Crop,
  Camera,
  ArrowDownToLine,
  Truck,
  Boxes,
  Building2,
  DollarSign, ChevronDown, Loader2, Upload,
} from "lucide-react";

import { useWorkspaceStore, generateNextMaterialSku } from "@/store/workspaceStore";
import { useShallow } from "zustand/react/shallow";
import { ReturnOffcutDialog } from "./ReturnOffcutDialog";
import { CutSheetsDialog } from "./CutSheetsDialog";
import { PendingFgReceiptsDialog } from "@/components/documents/warehouse/dialogs/PendingFgReceiptsDialog";
import { DispatchManifestDialog } from "@/components/documents/warehouse/dialogs/DispatchManifestDialog";
import { FgOpeningBalanceDialog } from "@/components/documents/warehouse/dialogs/FgOpeningBalanceDialog";
import { StockImportDialog } from "@/components/documents/warehouse/dialogs/StockImportDialog";
import { FgImportDialog } from "@/components/documents/warehouse/dialogs/FgImportDialog";
import { PackageCheck } from "lucide-react";
import { CarrierDialog, type CarrierProfile } from "@/components/documents/warehouse/dialogs/CarrierDialog";
import { useTranslations } from "next-intl";
import { GLIDE_LIGHT_THEME, GLIDE_DARK_THEME } from "./DataGrid";
import { MaterialImageModal, type MaterialImagePreviewData } from "@/components/documents/MaterialImageModal";
import { MaterialImageUploadDialog } from "@/components/documents/MaterialImageUploadDialog";
import { useGridImageHover } from "./GridImageHoverPreview";
import { buildGridTable, downloadGridCsv, type GridListTable } from "./gridListExport";
import { GridPrintDialog } from "./GridPrintDialog";
import { ContextMenu, ContextMenuTrigger } from "@/components/ui/context-menu";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { 
  Sheet, 
  SheetContent, 
  SheetHeader, 
  SheetTitle, 
  SheetDescription 
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { FieldCombobox, type ComboboxOption } from "@/components/ui/field-combobox";
import { SHOP_LOCATION } from "@/lib/shopFloor";

// ─── Standard Units & Classifiers ───────────────────────────────────────────

const DEFAULT_UNITS: ComboboxOption[] = [
  { value: "sheets", label: "sheets (varaq)" },
  { value: "kg", label: "kg (kilogramm)" },
  { value: "pcs", label: "pcs (dona)" },
  { value: "rolls", label: "rolls (rulon)" },
  { value: "drums", label: "drums (bochka)" },
  { value: "liters", label: "liters (litr)" },
  { value: "bottles", label: "bottles (flakon)" },
  { value: "spools", label: "spools (bobina)" },
  { value: "m²", label: "m² (kvadrat metr)" },
];

// ─── Component ───────────────────────────────────────────────────────────────

/** Reysga yuklashga tayyor: qadoqlangan va hali reysga biriktirilmagan chiqim */
const isReadyToLoad = (s: { status?: string; manifestId?: string | null }) =>
  s.status === "Packed" && !s.manifestId;

/** Hujjat holatlarining o'zbekcha nomlari (filtr va jadval uchun); qiymat o'zi filtrda saqlanadi */
const STATUS_LABELS: Record<string, string> = {
  Draft: "Qoralama",
  Reserved: "Band",
  Picking: "Terilmoqda",
  Packed: "Qadoqlangan",
  Loading: "Yuklanmoqda",
  Dispatched: "Jo'natilgan",
  "In Transit": "Yo'lda",
  Delivered: "Yetkazilgan",
  Cancelled: "Bekor",
  Pending: "Kutilmoqda",
  Completed: "Yakunlangan",
  Inspecting: "Nazoratda",
  Quarantine: "Karantin",
  Accepted: "Qabul qilingan",
  Matched: "Mos",
  Surplus: "Ortiqcha",
  Shortage: "Kamomad",
  "In Stock": "Zaxirada",
  "Low Stock": "Kam qolgan",
  Critical: "Kritik",
  "Out of Stock": "Tugagan",
  Shipped: "Jo'natilgan",
  Scrapped: "Yaroqsiz",
  Deficit: "Defitsit",
};
const statusLabel = (s: unknown) => STATUS_LABELS[String(s)] || String(s ?? "");

/** Eksport va chop etishdagi jadval sarlavhasi */
const EXPORT_TITLES: Record<string, string> = {
  "finished-goods": "Tayyor mahsulot",
  "stock-balance": "Material qoldig'i",
  "movements": "Material harakati",
  "inventory": "Inventarizatsiya",
  "receipts": "Kirimlar",
  "shipments": "Chiqimlar",
  "manifests": "Reyslar",
  "production-issue": "Sexga berish",
  "write-offs": "Hisobdan chiqarish",
  "requirements": "Material ehtiyoji",
  "carriers": "Tashuvchilar",
};

interface WarehouseGridProps {
  type: string; // "stock-balance" | "requirements" | "movements" | "inventory" | "receipts" | "shipments" | "finished-goods"
}

export function WarehouseGrid({ type }: WarehouseGridProps) {
  const tCommon = useTranslations("Common");
  const {
    updateGridStats,
    theme,
    warehouseShipments,
    warehouseStock,
    warehouseMovements,
    warehouseReceipts,
    warehousesList,
    carriersList,
    loadCarriers,
    upsertCarrierAsync,
    finishedGoods,
    inventoryCounts,
    crmCustomers,
    loadCrmCustomers,
    loadWarehouseStock,
    loadWarehouseMovements,
    loadWarehouseReceipts,
    loadWarehouseShipments,
    loadWarehouses,
    loadFinishedGoods,
    loadInventoryCounts,
    upsertWarehouseStockAsync,
    upsertWarehouseMovementAsync,
    upsertWarehouseReceiptAsync,
    upsertWarehouseShipmentAsync,
    upsertFinishedGoodAsync,
    upsertInventoryCountAsync,
    upsertWarehouseStock,
    addWarehouseShipment,
    updateWarehouseShipmentStatus,
    deliveryActs,
    openTab,
    pendingFinishedGoodsReceipts,
    loadPendingFinishedGoods,
    dispatchManifests,
    loadDispatchManifests,
    activeCompanyId,
  } = useWorkspaceStore(
    useShallow((s) => ({ updateGridStats: s.updateGridStats, theme: s.theme, warehouseShipments: s.warehouseShipments, warehouseStock: s.warehouseStock, warehouseMovements: s.warehouseMovements, warehouseReceipts: s.warehouseReceipts, warehousesList: s.warehousesList, carriersList: s.carriersList, loadCarriers: s.loadCarriers, upsertCarrierAsync: s.upsertCarrierAsync, finishedGoods: s.finishedGoods, inventoryCounts: s.inventoryCounts, crmCustomers: s.crmCustomers, loadCrmCustomers: s.loadCrmCustomers, loadWarehouseStock: s.loadWarehouseStock, loadWarehouseMovements: s.loadWarehouseMovements, loadWarehouseReceipts: s.loadWarehouseReceipts, loadWarehouseShipments: s.loadWarehouseShipments, loadWarehouses: s.loadWarehouses, loadFinishedGoods: s.loadFinishedGoods, loadInventoryCounts: s.loadInventoryCounts, upsertWarehouseStockAsync: s.upsertWarehouseStockAsync, upsertWarehouseMovementAsync: s.upsertWarehouseMovementAsync, upsertWarehouseReceiptAsync: s.upsertWarehouseReceiptAsync, upsertWarehouseShipmentAsync: s.upsertWarehouseShipmentAsync, upsertFinishedGoodAsync: s.upsertFinishedGoodAsync, upsertInventoryCountAsync: s.upsertInventoryCountAsync, upsertWarehouseStock: s.upsertWarehouseStock, addWarehouseShipment: s.addWarehouseShipment, updateWarehouseShipmentStatus: s.updateWarehouseShipmentStatus, deliveryActs: s.deliveryActs, openTab: s.openTab, pendingFinishedGoodsReceipts: s.pendingFinishedGoodsReceipts, loadPendingFinishedGoods: s.loadPendingFinishedGoods, dispatchManifests: s.dispatchManifests, loadDispatchManifests: s.loadDispatchManifests, activeCompanyId: s.activeCompanyId }))
  );
  const isDark = theme === "dark";

  const [rowsData, setRowsData] = useState<any[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<any | null>(null);
  const [isConfirmAlertOpen, setIsConfirmAlertOpen] = useState(false);
  const [isOffcutDialogOpen, setIsOffcutDialogOpen] = useState(false);
  const [isCutDialogOpen, setIsCutDialogOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useRegistryState<string>("categoryFilter", "ALL");
  const [sheetMode, setSheetMode] = useState<'view' | 'create'>('view');
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [previewMaterial, setPreviewMaterial] = useState<MaterialImagePreviewData | null>(null);
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState<boolean>(false);
  const [uploadTargetRecord, setUploadTargetRecord] = useState<any | null>(null);
  const [isCarrierDialogOpen, setIsCarrierDialogOpen] = useState(false);
  const [isPendingFgDialogOpen, setIsPendingFgDialogOpen] = useState(false);
  const [isFgOpeningDialogOpen, setIsFgOpeningDialogOpen] = useState(false);
  const [isStockImportOpen, setIsStockImportOpen] = useState(false);
  const [isFgImportOpen, setIsFgImportOpen] = useState(false);
  const [isDispatchManifestDialogOpen, setIsDispatchManifestDialogOpen] = useState(false);
  const [shipmentViewTab, setShipmentViewTab] = useRegistryState<"ALL" | "READY">("shipmentViewTab", "ALL");
  const [activeManifestRecord, setActiveManifestRecord] = useState<any | null>(null);
  const [manifestInitialShipmentIds, setManifestInitialShipmentIds] = useState<string[] | undefined>(undefined);
  const [carrierModalData, setCarrierModalData] = useState<Partial<CarrierProfile> | undefined>(undefined);

  const comboboxFields: Record<string, ComboboxOption[]> = useMemo(() => {
    // Joy: tashkilot ombori yoki Sex
    const locOptions: ComboboxOption[] = [
      ...warehousesList.slice(0, 1).map((w: any) => ({ value: w.name, label: w.name })),
      { value: SHOP_LOCATION, label: SHOP_LOCATION },
    ];
    const custOptions: ComboboxOption[] = crmCustomers.map((c: any) => ({
      value: c.name,
      label: c.name,
    }));
    const matOptions: ComboboxOption[] = warehouseStock.map((s: any) => ({
      value: s.name,
      label: `${s.name} (${s.sku})`,
    }));

    return {
      material: matOptions,
      from: locOptions,
      to: locOptions,
      location: locOptions,
      customer: custOptions,
      unit: DEFAULT_UNITS,
    };
  }, [warehousesList, crmCustomers, warehouseStock]);

  // Blank templates for each record type
  const blankTemplates: Record<string, Record<string, string>> = {
    'movements': {
      date: new Date().toISOString().split('T')[0],
      material: '',
      quantity: '',
      receivedQty: '0',
      unit: 'sheets',
      from: '',
      to: '',
      reason: '',
      operator: '',
      status: 'Pending',
    },
    'receipts': {
      date: new Date().toISOString().split('T')[0],
      supplier: '',
      material: '',
      quantity: '',
      unit: 'sheets',
      location: '',
      poNumber: '',
      receivedBy: '',
      status: 'Received',
    },
    'shipments': {
      date: new Date().toISOString().split('T')[0],
      customer: '',
      deliveryActId: 'SF-8001',
      workOrder: '',
      product: '',
      quantity: '',
      unit: 'pcs',
      from: '',
      carrier: '',
      trackingNo: '',
      status: 'Packed',
    },
    'inventory': {
      date: new Date().toISOString().split('T')[0],
      location: '',
      material: '',
      systemQty: '',
      actualQty: '',
      variance: '0',
      unit: 'sheets',
      countedBy: '',
      status: 'Matched',
    },
    'stock-balance': {
      sku: '',
      name: '',
      category: 'Paper & Board',
      location: 'Rack A-01 (Main Paper Hall)',
      stockLevel: '',
      reserved: '0',
      available: '',
      unit: 'sheets',
      lastReceived: new Date().toISOString().split('T')[0],
      status: 'In Stock',
      imageUrl: '',
    },
  };

  const handleCreateNew = () => {
    if (type === "production-issue") {
      const draftId = `draft-iss-${Date.now()}`;
      openTab({
        id: draftId,
        title: "Sexga berish (Qoralama)",
        type: "warehouse-production-issue",
        module: "warehouse",
        isUnsaved: false,
        documentData: {
          id: draftId,
          date: new Date().toISOString().split("T")[0],
          operationType: "ProductionIssue",
          status: "Pending",
          items: [],
        },
      });
      return;
    }
    if (type === "write-offs") {
      const draftId = `draft-woff-${Date.now()}`;
      openTab({
        id: draftId,
        title: "Hisobdan chiqarish (Brak)",
        type: "warehouse-write-off",
        module: "warehouse",
        isUnsaved: false,
        documentData: {
          id: draftId,
          date: new Date().toISOString().split("T")[0],
          reasonCategory: "SetupWaste",
          status: "Pending",
          items: [],
        },
      });
      return;
    }
    if (type === "inventory") {
      const draftId = `draft-ic-${Date.now()}`;
      openTab({
        id: draftId,
        title: "Inventarizatsiya (Qoralama)",
        type: "warehouse-inventory",
        module: "warehouse",
        isUnsaved: false,
        documentData: {
          id: draftId,
          date: new Date().toISOString().split("T")[0],
          status: "Draft",
          items: [],
        },
      });
      return;
    }
    if (type === "receipts") {
      const draftId = `draft-rcv-${Date.now()}`;
      openTab({
        id: draftId,
        title: "Yangi kirim hujjati",
        type: "warehouse-receipt",
        module: "warehouse",
        isUnsaved: false,
        documentData: {
          id: draftId,
          receiptNumber: "",
          date: new Date().toISOString().split("T")[0],
          supplier: "",
          status: "Draft",
          items: [],
        },
      });
      return;
    }
    if (type === "carriers") {
      setCarrierModalData({
        name: "",
        type: "fleet",
        vehicleModel: "",
        vehicleNo: "",
        driverName: "",
        driverPhone: "",
      });
      setIsCarrierDialogOpen(true);
      return;
    }
    if (type === "manifests") {
      setActiveManifestRecord(null);
      setManifestInitialShipmentIds(undefined);
      setIsDispatchManifestDialogOpen(true);
      return;
    }
    if (type === "shipments") {
      const draftId = `draft-shp-${Date.now()}`;
      openTab({
        id: draftId,
        title: "Yangi ombor chiqimi",
        type: "warehouse-shipment",
        module: "warehouse",
        isUnsaved: false,
        documentData: {
          id: draftId,
          shipmentNumber: "",
          date: new Date().toISOString().split("T")[0],
          status: "Draft",
          companyId: activeCompanyId !== "ALL" ? activeCompanyId : undefined,
        },
      });
      return;
    }
    if (type === "finished-goods") {
      const draftId = `draft-shp-${Date.now()}`;
      openTab({
        id: draftId,
        title: "Zaxiradan Chiqim (Qoralama)",
        type: "warehouse-shipment",
        module: "warehouse",
        isUnsaved: false,
        documentData: {
          id: draftId,
          shipmentNumber: "",
          date: new Date().toISOString().split("T")[0],
          status: "Draft",
          notes: "Tayyor mahsulot (mijoz zaxirasi) omboridan chiqim",
        },
      });
      return;
    }
    if (type === "stock-balance") {
      const newSku = generateNextMaterialSku(warehouseStock);
      openTab({
        id: `stock-${newSku}`,
        title: `${newSku}: Yangi Xomashyo`,
        type: "warehouse-stock",
        module: "warehouse",
        isUnsaved: false,
        documentData: {
          sku: newSku,
          name: "",
          category: "Paper & Board",
          unit: "sheets",
          sheetFormat: "",
          grammage: undefined,
          stockLevel: 0,
          reserved: 0,
          available: 0,
          reorder: 0,
          unitPriceUsd: 0,
          location: warehousesList[0]?.name || "",
          status: "In Stock",
          imageUrl: undefined,
        },
      });
      return;
    }
    if (type === "movements") {
      const draftId = `draft-mov-${Date.now()}`;
      openTab({
        id: draftId,
        title: "Yangi ichki ko'chirish",
        type: "warehouse-movement",
        module: "warehouse",
        isUnsaved: false,
        documentData: {
          id: draftId,
          date: new Date().toISOString().split("T")[0],
          status: "Pending",
          items: [],
        },
      });
      return;
    }
    const template = blankTemplates[type] ?? {};
    setFormData(template);
    setSelectedRecord(null);
    setSheetMode('create');
  };

  const handleSave = async () => {
    // Hujjat raqamini faqat server beradi: yangi yozuv "draft-…" belgisi bilan yuboriladi
    const newRow = { id: `draft-${type}-${Date.now()}`, ...formData };

    if (type === 'shipments') {
      await upsertWarehouseShipmentAsync(newRow);
    } else if (type === 'stock-balance') {
      await upsertWarehouseStockAsync(newRow);
    } else if (type === 'receipts') {
      await upsertWarehouseReceiptAsync(newRow);
    } else if (type === 'movements') {
      await upsertWarehouseMovementAsync(newRow);
    } else if (type === 'inventory') {
      await upsertInventoryCountAsync(newRow);
    } else if (type === 'finished-goods') {
      await upsertFinishedGoodAsync(newRow);
    }

    setSheetMode('view');
    setFormData({});
    setSelectedRecord(newRow);
  };

  const handleOpenSheet = (record: any) => {
    if (type === "production-issue") {
      openTab({
        id: record.id,
        title: `${record.id}: ${record.movementType === "ProductionIssue" ? "Sexga berish" : "Sexdan qaytarish"}`,
        type: "warehouse-production-issue",
        module: "warehouse",
        documentData: record,
      });
      return;
    }
    if (type === "write-offs") {
      openTab({
        id: record.id,
        title: `${record.id}: Hisobdan chiqarish`,
        type: "warehouse-write-off",
        module: "warehouse",
        documentData: record,
      });
      return;
    }
    if (type === "inventory") {
      openTab({
        id: record.id,
        title: `${record.id}: Inventarizatsiya`,
        type: "warehouse-inventory",
        module: "warehouse",
        documentData: record,
      });
      return;
    }
    if (type === "requirements") {
      openTab({
        id: record.workOrderId,
        title: `${record.workOrderId}: Buyurtma`,
        type: "work-order",
        module: "production",
      });
      return;
    }
    if (type === "receipts") {
      openTab({
        id: record.id,
        title: `${record.id}: ${record.supplier || "Ombor Kirimi"}`,
        type: "warehouse-receipt",
        module: "warehouse",
        documentData: record,
      });
      return;
    }
    if (type === "carriers") {
      setCarrierModalData(record);
      setIsCarrierDialogOpen(true);
      return;
    }
    if (type === "movements") {
      openTab({
        id: record.id,
        title: `${record.id}: ${record.from || "Ombor"} → ${record.to || "Ombor"}`,
        type: "warehouse-movement",
        module: "warehouse",
        documentData: record,
      });
      return;
    }
    if (type === "shipments" || type === "manifests") {
      if (type === "manifests" || String(record.id || "").startsWith("MNF-")) {
        setActiveManifestRecord(record);
        setManifestInitialShipmentIds(undefined);
        setIsDispatchManifestDialogOpen(true);
        return;
      }
      const isDraftId = String(record.id || "").startsWith("draft-");
      openTab({
        id: record.id,
        title: isDraftId
          ? (record.customer ? `Yangi chiqim: ${record.customer}` : "Yangi ombor chiqimi")
          : `${record.id}: ${record.customer || "Ombor Chiqimi"}`,
        type: "warehouse-shipment",
        module: "warehouse",
        documentData: record,
      });
      return;
    }
    if (type === "stock-balance") {
      openTab({
        id: `stock-${record.sku}`,
        title: `${record.sku}: ${record.name}`,
        type: "warehouse-stock",
        module: "warehouse",
        documentData: record,
      });
      return;
    }
    if (type === "finished-goods") {
      const custName = (record.customerName || record.customer || "").trim().toLowerCase();
      const matchedCust = crmCustomers.find(
        (c) =>
          c.id === record.customerId ||
          c.name.trim().toLowerCase() === custName ||
          c.name.toLowerCase().includes(custName) ||
          custName.includes(c.name.toLowerCase())
      );
      if (matchedCust) {
        openTab({
          id: matchedCust.id,
          title: `${matchedCust.id}: ${matchedCust.name}`,
          type: "customer",
          module: "crm",
          activeLevel3Tab: "orders",
          documentData: matchedCust,
        });
        return;
      }
      if (record.workOrderId) {
        openTab({
          id: record.workOrderId,
          title: `${record.workOrderId}: ${record.productName || record.product}`,
          type: "work-order",
          module: "production",
          activeLevel3Tab: "overview",
          documentData: {
            docNo: record.workOrderId,
            customer: record.customerName || record.customer,
            product: record.productName || record.product,
          },
        });
        return;
      }
    }
    setSheetMode('view');
    setSelectedRecord(record);
  };

  const handleCreateReceiptFromRequirements = () => {
    const selectedIndices = selection.rows.toArray();
    const targetRows = selectedIndices.length > 0 
      ? selectedIndices.map((idx) => rowsData[idx]).filter(Boolean)
      : rowsData.filter((r) => r.deficitQty > 0);

    if (targetRows.length === 0) return;

    // Raqamni saqlashda server beradi (RCV-YY-XXXX)
    const newId = `draft-rcv-${Date.now()}`;
    openTab({
      id: newId,
      title: "Yangi kirim: Defitsit",
      type: "warehouse-receipt",
      module: "warehouse",
      isUnsaved: false,
      documentData: {
        id: newId,
        date: new Date().toISOString().split("T")[0],
        supplier: "",
        status: "Draft",
        items: targetRows.map((r, idx) => ({
          id: `line-${Date.now()}-${idx}`,
          workOrderId: r.workOrderId,
          sku: r.materialSku || "",
          name: r.materialName,
          category: r.category || "Paper & Board",
          sheetFormat: r.sheetFormat || "",
          grammage: r.grammage || 0,
          quantity: r.deficitQty || r.requiredQty || 0,
          unit: r.unit || "sheets",
          unitPriceUsd: 0,
        })),
      },
    });
  };


  const columns = useMemo(() => {
    let cols: GridColumn[] = [];
    if (type === 'production-issue') {
      cols = [
        { id: 'id', title: 'Hujjat №', width: 110, icon: GridColumnIcon.HeaderReference },
        { id: 'date', title: 'Sana', width: 105, icon: GridColumnIcon.HeaderDate },
        { id: 'movementType', title: 'Amal turi', width: 150, icon: GridColumnIcon.HeaderLookup },
        { id: 'material', title: 'Xomashyo nomi', width: 260, icon: GridColumnIcon.HeaderString },
        { id: 'quantity', title: 'Miqdor', width: 100, icon: GridColumnIcon.HeaderNumber },
        { id: 'unit', title: 'Birlik', width: 75, icon: GridColumnIcon.HeaderString },
        { id: 'from', title: 'Qayerdan', width: 120, icon: GridColumnIcon.HeaderString },
        { id: 'to', title: 'Qayerga', width: 120, icon: GridColumnIcon.HeaderString },
        { id: 'reason', title: 'Buyurtma / Izoh', width: 240, icon: GridColumnIcon.HeaderTextTemplate },
        { id: 'operator', title: 'Mas\'ul shaxs', width: 140, icon: GridColumnIcon.HeaderString },
        { id: 'status', title: 'Holati', width: 110, icon: GridColumnIcon.HeaderSingleValue },
      ];
      return cols;
    }
    if (type === 'write-offs') {
      cols = [
        { id: 'id', title: 'Akt №', width: 110, icon: GridColumnIcon.HeaderReference },
        { id: 'date', title: 'Sana', width: 105, icon: GridColumnIcon.HeaderDate },
        { id: 'reasonCategory', title: 'Brak toifasi', width: 160, icon: GridColumnIcon.HeaderLookup },
        { id: 'material', title: 'Hisobdan chiqarilgan material', width: 270, icon: GridColumnIcon.HeaderString },
        { id: 'quantity', title: 'Brak miqdori', width: 110, icon: GridColumnIcon.HeaderNumber },
        { id: 'unit', title: 'Birlik', width: 75, icon: GridColumnIcon.HeaderString },
        { id: 'reason', title: 'Nuqson sababi', width: 240, icon: GridColumnIcon.HeaderTextTemplate },
        { id: 'operator', title: 'Komissiya / Mas\'ul', width: 140, icon: GridColumnIcon.HeaderString },
        { id: 'status', title: 'Holati', width: 110, icon: GridColumnIcon.HeaderSingleValue },
      ];
      return cols;
    }
    if (type === 'finished-goods') {
      cols = [
        { id: 'image', title: tCommon('image'), width: 56, icon: GridColumnIcon.HeaderImage },
        { id: 'id', title: 'Partiya / WO №', width: 125, icon: GridColumnIcon.HeaderReference },
        { id: 'customerName', title: 'Buyurtmachi (Mijoz)', width: 220, icon: GridColumnIcon.HeaderString },
        { id: 'productName', title: 'Tayyor Mahsulot Nomi', width: 280, icon: GridColumnIcon.HeaderString },
        { id: 'completionDate', title: 'Ishlab chiqarildi', width: 115, icon: GridColumnIcon.HeaderDate },
        { id: 'orderedQty', title: 'Buyurtma (Tiraj)', width: 110, icon: GridColumnIcon.HeaderNumber },
        { id: 'producedQty', title: 'Chiqarildi (Fakt)', width: 115, icon: GridColumnIcon.HeaderNumber },
        { id: 'shippedQty', title: 'Yuklandi (SF)', width: 105, icon: GridColumnIcon.HeaderNumber },
        { id: 'stockQty', title: 'Ombordagi Zaxira', width: 135, icon: GridColumnIcon.HeaderNumber },
        { id: 'unit', title: 'Birlik', width: 75, icon: GridColumnIcon.HeaderString },
        { id: 'totalStockValue', title: 'Zaxira Qiymati ($)', width: 125, icon: GridColumnIcon.HeaderNumber },
        { id: 'location', title: 'Saqlash joyi', width: 240, icon: GridColumnIcon.HeaderString },
        { id: 'daysInStock', title: 'Muddat', width: 85, icon: GridColumnIcon.HeaderNumber },
        { id: 'status', title: 'Holati', width: 130, icon: GridColumnIcon.HeaderSingleValue },
      ];
    } else if (type === 'stock-balance') {
      cols = [
        { id: 'image', title: tCommon('image'), width: 56, icon: GridColumnIcon.HeaderImage },
        { id: 'sku', title: 'SKU', width: 110, icon: GridColumnIcon.HeaderReference },
        { id: 'name', title: 'Material Name', width: 290, icon: GridColumnIcon.HeaderString },
        { id: 'category', title: 'Category', width: 155, icon: GridColumnIcon.HeaderLookup },
        { id: 'sheetFormat', title: 'Format / Dimensions', width: 130, icon: GridColumnIcon.HeaderString },
        { id: 'location', title: 'Joy', width: 120, icon: GridColumnIcon.HeaderString },
        { id: 'ownerClientName', title: 'Egasi', width: 160, icon: GridColumnIcon.HeaderString },
        { id: 'stockLevel', title: 'Total Stock', width: 110, icon: GridColumnIcon.HeaderNumber },
        { id: 'reserved', title: 'Reserved (WO)', width: 115, icon: GridColumnIcon.HeaderNumber },
        { id: 'available', title: 'Available', width: 110, icon: GridColumnIcon.HeaderNumber },
        { id: 'unit', title: 'Unit', width: 80, icon: GridColumnIcon.HeaderString },
        { id: 'lastReceived', title: 'Last Received', width: 120, icon: GridColumnIcon.HeaderDate },
        { id: 'status', title: 'Stock Status', width: 110, icon: GridColumnIcon.HeaderSingleValue },
      ];
    } else if (type === 'movements') {
      cols = [
        { id: 'id', title: 'Move ID', width: 110, icon: GridColumnIcon.HeaderReference },
        { id: 'date', title: 'Date', width: 110, icon: GridColumnIcon.HeaderDate },
        { id: 'material', title: 'Material', width: 280, icon: GridColumnIcon.HeaderString },
        { id: 'movementType', title: 'Operation Type', width: 150, icon: GridColumnIcon.HeaderLookup },
        { id: 'quantity', title: 'Sent Qty', width: 85, icon: GridColumnIcon.HeaderNumber },
        { id: 'receivedQty', title: 'Rcvd Qty', width: 85, icon: GridColumnIcon.HeaderNumber },
        { id: 'unit', title: 'Unit', width: 80, icon: GridColumnIcon.HeaderString },
        { id: 'from', title: 'Qayerdan', width: 120, icon: GridColumnIcon.HeaderString },
        { id: 'to', title: 'Qayerga', width: 120, icon: GridColumnIcon.HeaderString },
        { id: 'reason', title: 'Reason / Work Order', width: 300, icon: GridColumnIcon.HeaderTextTemplate },
        { id: 'operator', title: 'Operator', width: 140, icon: GridColumnIcon.HeaderString },
        { id: 'status', title: 'Status', width: 110, icon: GridColumnIcon.HeaderSingleValue },
      ];
    } else if (type === 'inventory') {
      cols = [
        { id: 'id', title: 'Count ID', width: 130, icon: GridColumnIcon.HeaderReference },
        { id: 'date', title: 'Date', width: 110, icon: GridColumnIcon.HeaderDate },
        { id: 'location', title: 'Joy', width: 120, icon: GridColumnIcon.HeaderString },
        { id: 'material', title: 'Material', width: 220, icon: GridColumnIcon.HeaderString },
        { id: 'systemQty', title: 'System Qty', width: 110, icon: GridColumnIcon.HeaderNumber },
        { id: 'actualQty', title: 'Actual Qty', width: 110, icon: GridColumnIcon.HeaderNumber },
        { id: 'variance', title: 'Variance', width: 100, icon: GridColumnIcon.HeaderNumber },
        { id: 'unit', title: 'Unit', width: 80, icon: GridColumnIcon.HeaderString },
        { id: 'countedBy', title: 'Counted By', width: 140, icon: GridColumnIcon.HeaderString },
        { id: 'status', title: 'Result', width: 110, icon: GridColumnIcon.HeaderSingleValue },
      ];
    } else if (type === 'requirements') {
      cols = [
        { id: 'workOrderId', title: 'Buyurtma № (WO)', width: 135, icon: GridColumnIcon.HeaderReference },
        { id: 'customer', title: 'Mijoz', width: 180, icon: GridColumnIcon.HeaderString },
        { id: 'product', title: 'Mahsulot', width: 220, icon: GridColumnIcon.HeaderString },
        { id: 'materialName', title: 'Talab Qilingan Xomashyo', width: 260, icon: GridColumnIcon.HeaderString },
        { id: 'requiredQty', title: 'Reja Miqdori', width: 115, icon: GridColumnIcon.HeaderNumber },
        { id: 'availableQty', title: 'Omborda Bor', width: 110, icon: GridColumnIcon.HeaderNumber },
        { id: 'deficitQty', title: 'Yetishmayotgan (Defitsit)', width: 145, icon: GridColumnIcon.HeaderNumber },
        { id: 'unit', title: 'Birlik', width: 75, icon: GridColumnIcon.HeaderString },
        { id: 'deadline', title: 'Muddati (Deadline)', width: 115, icon: GridColumnIcon.HeaderDate },
        { id: 'status', title: 'Holati', width: 115, icon: GridColumnIcon.HeaderSingleValue },
      ];
    } else if (type === 'receipts') {
      cols = [
        { id: 'id', title: 'Receipt ID', width: 110, icon: GridColumnIcon.HeaderReference },
        { id: 'date', title: 'Date', width: 110, icon: GridColumnIcon.HeaderDate },
        { id: 'supplier', title: 'Supplier', width: 200, icon: GridColumnIcon.HeaderString },
        { id: 'material', title: 'Material', width: 280, icon: GridColumnIcon.HeaderString },
        { id: 'quantity', title: 'Qty', width: 90, icon: GridColumnIcon.HeaderNumber },
        { id: 'unit', title: 'Unit', width: 80, icon: GridColumnIcon.HeaderString },
        { id: 'poNumber', title: 'PO Number', width: 140, icon: GridColumnIcon.HeaderReference },
        { id: 'receivedBy', title: 'Received By', width: 140, icon: GridColumnIcon.HeaderString },
        { id: 'status', title: 'Status', width: 110, icon: GridColumnIcon.HeaderSingleValue },
      ];
    } else if (type === 'shipments' || type === 'manifests') {
      if (type === 'manifests') {
        cols = [
          { id: 'id', title: 'Reys №', width: 130, icon: GridColumnIcon.HeaderReference },
          { id: 'companyName', title: 'Tashkilot', width: 190, icon: GridColumnIcon.HeaderString },
          { id: 'date', title: 'Sana', width: 105, icon: GridColumnIcon.HeaderDate },
          { id: 'vehiclePlate', title: 'Davlat raqami', width: 125, icon: GridColumnIcon.HeaderString },
          { id: 'vehicleModel', title: 'Mashina rusumi', width: 175, icon: GridColumnIcon.HeaderString },
          { id: 'driverName', title: 'Haydovchi', width: 180, icon: GridColumnIcon.HeaderString },
          { id: 'driverPhone', title: 'Telefon', width: 145, icon: GridColumnIcon.HeaderPhone },
          { id: 'destinationRoute', title: 'Yo\'nalish', width: 240, icon: GridColumnIcon.HeaderString },
          { id: 'totalShipmentsCount', title: 'Yuk xatlari', width: 105, icon: GridColumnIcon.HeaderNumber },
          { id: 'totalPackages', title: 'Qutilar', width: 95, icon: GridColumnIcon.HeaderNumber },
          { id: 'totalWeightKg', title: 'Vazn (kg)', width: 100, icon: GridColumnIcon.HeaderNumber },
          { id: 'departureTime', title: 'Jo\'nash', width: 95, icon: GridColumnIcon.HeaderString },
          { id: 'status', title: 'Holati', width: 120, icon: GridColumnIcon.HeaderSingleValue },
        ];
      } else {
        cols = [
          { id: 'id', title: 'Chiqim №', width: 115, icon: GridColumnIcon.HeaderReference },
          { id: 'companyName', title: 'Tashkilot', width: 190, icon: GridColumnIcon.HeaderString },
          { id: 'date', title: 'Sana', width: 100, icon: GridColumnIcon.HeaderDate },
          { id: 'shipmentType', title: 'Chiqim turi', width: 140, icon: GridColumnIcon.HeaderLookup },
          { id: 'deliveryActId', title: 'Schet-faktura', width: 125, icon: GridColumnIcon.HeaderReference },
          { id: 'customer', title: 'Qabul qiluvchi', width: 200, icon: GridColumnIcon.HeaderString },
          { id: 'workOrder', title: 'Buyurtma', width: 130, icon: GridColumnIcon.HeaderReference },
          { id: 'product', title: 'Mahsulot / Yuk', width: 220, icon: GridColumnIcon.HeaderString },
          { id: 'quantity', title: 'Miqdor', width: 95, icon: GridColumnIcon.HeaderNumber },
          { id: 'manifestNumber', title: 'Reys', width: 120, icon: GridColumnIcon.HeaderReference },
          { id: 'carrier', title: 'Tashuvchi', width: 165, icon: GridColumnIcon.HeaderString },
          { id: 'status', title: 'Holati', width: 110, icon: GridColumnIcon.HeaderSingleValue },
        ];
      }
    } else if (type === 'carriers') {
      cols = [
        { id: 'name', title: 'Tashuvchi / Kompaniya', width: 220, icon: GridColumnIcon.HeaderString },
        { id: 'type', title: 'Turi', width: 130, icon: GridColumnIcon.HeaderLookup },
        { id: 'vehicleModel', title: 'Mashina Rusumi', width: 180, icon: GridColumnIcon.HeaderString },
        { id: 'vehicleNo', title: 'Davlat Raqami', width: 130, icon: GridColumnIcon.HeaderString },
        { id: 'driverName', title: 'Haydovchi F.I.Sh.', width: 200, icon: GridColumnIcon.HeaderString },
        { id: 'driverPhone', title: 'Haydovchi Telefoni', width: 160, icon: GridColumnIcon.HeaderPhone },
        { id: 'notes', title: 'Izoh', width: 200, icon: GridColumnIcon.HeaderTextTemplate },
      ];
    }
    return cols;
  }, [type, shipmentViewTab]);

  // Ehtiyoj serverda hisoblanadi: to'liq buyurtmalar ro'yxati (voqealar, fayllar) brauzerga yuklanmaydi
  const [materialDeficits, setMaterialDeficits] = useState<MaterialDeficitRow[]>([]);
  const [isDeficitsLoading, setIsDeficitsLoading] = useState(false);
  useEffect(() => {
    if (type !== 'requirements') return;
    let cancelled = false;
    setIsDeficitsLoading(true);
    fetch("/api/v1/warehouse/requirements?company=PRINTGOO")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.success && Array.isArray(json.data)) setMaterialDeficits(json.data);
      })
      .catch((e) => console.error("Failed to load material requirements:", e))
      .finally(() => {
        if (!cancelled) setIsDeficitsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [type, activeCompanyId]);

  // 1. Data Fetching Effect: ONLY runs when 'type' changes or on mount (NEVER loops)
  useEffect(() => {
    loadWarehouses();
    if (type === 'finished-goods') {
      loadFinishedGoods();
      loadPendingFinishedGoods();
    } else if (type === 'shipments' || type === 'manifests') {
      loadWarehouseShipments();
      loadDispatchManifests();
      loadCarriers();
      if (loadCrmCustomers) loadCrmCustomers();
    } else if (type === 'stock-balance') {
      loadWarehouseStock();
    } else if (type === 'movements' || type === 'production-issue' || type === 'write-offs') {
      loadWarehouseMovements();
    } else if (type === 'receipts') {
      loadWarehouseReceipts();
    } else if (type === 'inventory') {
      loadInventoryCounts();
    } else if (type === 'carriers') {
      loadCarriers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, activeCompanyId]);

  // 2. Data Synchronization Effect: ONLY copies store data into rowsData without calling any fetch
  useEffect(() => {
    if (type === 'requirements') {
      setRowsData(materialDeficits);
    } else if (type === 'finished-goods') {
      setRowsData(finishedGoods);
    } else if (type === 'shipments' || type === 'manifests') {
      if (type === 'manifests') {
        setRowsData(dispatchManifests || []);
      } else if (shipmentViewTab === 'READY') {
        setRowsData((warehouseShipments || []).filter(isReadyToLoad));
      } else {
        setRowsData(warehouseShipments || []);
      }
    } else if (type === 'stock-balance') {
      setRowsData(warehouseStock);
    } else if (type === 'movements') {
      setRowsData(
        warehouseMovements.filter(
          (m) =>
            m.movementType === 'Transfer' ||
            m.movementType === 'Cutting' ||
            (!m.movementType && !m.id?.startsWith('ISS-') && !m.id?.startsWith('RET-') && !m.id?.startsWith('WOF-'))
        )
      );
    } else if (type === 'production-issue') {
      setRowsData(
        warehouseMovements.filter(
          (m) =>
            m.movementType === 'ProductionIssue' ||
            m.movementType === 'ProductionReturn' ||
            m.movementType === 'CuttingReturn' ||
            m.id?.startsWith('ISS-') ||
            m.id?.startsWith('RET-')
        )
      );
    } else if (type === 'write-offs') {
      setRowsData(
        warehouseMovements.filter(
          (m) => m.movementType === 'WriteOff' || m.id?.startsWith('WOF-')
        )
      );
    } else if (type === 'receipts') {
      setRowsData(warehouseReceipts);
    } else if (type === 'inventory') {
      setRowsData(inventoryCounts);
    } else if (type === 'carriers') {
      setRowsData(carriersList);
    }
  }, [
    type,
    materialDeficits,
    finishedGoods,
    warehouseShipments,
    warehouseStock,
    warehouseMovements,
    warehouseReceipts,
    inventoryCounts,
    warehousesList,
    carriersList,
    dispatchManifests,
    shipmentViewTab,
  ]);

  const [searchFilter, setSearchFilter] = useRegistryState("searchFilter", "");
  const searchInputRef = useFindShortcut();
  const [statusFilter, setStatusFilter] = useRegistryState<string>("statusFilter", "ALL");
  const [selection, setSelection] = useState<GridSelection>({
    columns: CompactSelection.empty(),
    rows: CompactSelection.empty(),
  });

  const filteredRows = useMemo(() => {
    return rowsData.filter((r) => {
      const searchStr = Object.values(r).join(" ").toLowerCase();
      const matchesSearch = !searchFilter || searchStr.includes(searchFilter.toLowerCase());
      const matchesStatus = statusFilter === "ALL" || r.status === statusFilter;
      let matchesCategory = true;
      if (type === 'stock-balance' && categoryFilter !== "ALL") {
        if (categoryFilter === "Offcuts") {
          matchesCategory = Boolean(r.isOffcut || r.category === "Offcuts & Scraps");
        } else {
          matchesCategory = r.category === categoryFilter;
        }
      } else if (type === 'movements' && categoryFilter !== "ALL") {
        if (categoryFilter === "Offcuts") {
          matchesCategory = Boolean(r.isOffcut || r.movementType === "CuttingReturn");
        } else if (categoryFilter === "ProductionIssue") {
          matchesCategory = r.movementType === "ProductionIssue";
        } else if (categoryFilter === "WriteOff") {
          matchesCategory = r.movementType === "WriteOff";
        } else if (categoryFilter === "Transfers") {
          matchesCategory = r.movementType === "Transfer" || !r.movementType;
        }
      } else if (type === 'shipments' && categoryFilter !== "ALL") {
        if (categoryFilter === "CustomerDelivery") {
          matchesCategory = !r.shipmentType || r.shipmentType === "CustomerDelivery";
        } else {
          matchesCategory = r.shipmentType === categoryFilter;
        }
      }
      return matchesSearch && matchesStatus && matchesCategory;
    });
  }, [rowsData, searchFilter, statusFilter, categoryFilter, type, shipmentViewTab]);

  useEffect(() => {
    const selectedRowsCount = selection.rows.length;
    let coords = "R1:C1";
    if (selection.current?.cell) {
      const [col, row] = selection.current.cell;
      const colTitle = columns[col]?.title;
      coords = colTitle ? `R${row + 1}:C${col + 1} (${colTitle})` : `R${row + 1}:C${col + 1}`;
    }
    updateGridStats(selectedRowsCount, filteredRows.length, coords);
  }, [selection, filteredRows.length, columns, updateGridStats]);


  const imageHover = useGridImageHover(columns, filteredRows);

  // Double-click on row / cell opens document sheet or image preview
  const handleCellActivated = useCallback((cell: Item) => {
    const [col, row] = cell;
    const rowData = filteredRows[row];
    const column = columns[col];
    if (rowData) {
      if (column?.id === "image") {
        if (rowData.imageUrl) {
          setPreviewMaterial({
            imageUrl: rowData.imageUrl,
            title: rowData.name || rowData.productName || rowData.sku,
            sku: rowData.sku,
            category: rowData.category,
            spec: rowData.sheetFormat ? `${rowData.sheetFormat} mm` : rowData.cutDimensions,
            stock: rowData.available !== undefined ? rowData.available.toLocaleString() : rowData.stockLevel,
            unit: rowData.unit,
            location: rowData.location,
            supplier: rowData.supplier,
            status: rowData.status,
          });
        } else {
          setUploadTargetRecord(rowData);
          setIsUploadDialogOpen(true);
        }
        return;
      }
      // Chiqimlar ro'yxatida "Reys" katagi — biriktirilgan reysni ochadi
      if (type === "shipments" && column?.id === "manifestNumber" && rowData.manifestId) {
        const manifest = (dispatchManifests || []).find(
          (m: any) => m.dbId === rowData.manifestId || m.id === rowData.manifestId || m.manifestNumber === rowData.manifestNumber
        );
        if (manifest) {
          setActiveManifestRecord(manifest);
          setManifestInitialShipmentIds(undefined);
          setIsDispatchManifestDialogOpen(true);
          return;
        }
      }
      handleOpenSheet(rowData);
    }
  }, [filteredRows, columns, type, dispatchManifests]);

  const handleConfirm = () => {
    if (!selectedRecord) return;
    const targetStatus = type === 'shipments' ? 'Delivered' : 'Completed';

    if (type === 'shipments') {
      updateWarehouseShipmentStatus(selectedRecord.id, 'Delivered');
    } else {
      setRowsData(prev => prev.map(r => {
        if (r.id === selectedRecord.id) {
          return {
            ...r,
            status: targetStatus,
            receivedQty: r.quantity !== undefined ? r.quantity : r.receivedQty,
          };
        }
        return r;
      }));
    }
    
    setSelectedRecord((prev: any) => prev ? { ...prev, status: targetStatus, receivedQty: prev.quantity !== undefined ? prev.quantity : prev.receivedQty } : null);
    setIsConfirmAlertOpen(false);
  };

  const getContent = useCallback((cell: Item): GridCell => {
    const [col, row] = cell;
    const rowData = filteredRows[row];
    if (!rowData) {
      return { kind: GridCellKind.Text, data: "", displayData: "", allowOverlay: false };
    }

    const column = columns[col];
    const val = rowData[column.id as keyof typeof rowData];

    // Image column for stock-balance
    if (column.id === "image") {
      if (rowData.imageUrl) {
        return {
          kind: GridCellKind.Image,
          data: [rowData.imageUrl],
          displayData: [rowData.imageUrl],
          allowOverlay: true,
        };
      }
      return {
        kind: GridCellKind.Text,
        data: "",
        displayData: "",
        allowOverlay: false,
      };
    }

    // Status column — color-coded
    if (column.id === "status") {
      const positives = ["In Stock", "Completed", "Received", "Accepted", "Delivered", "Matched", "Active", "Ready for Dispatch", "Partially Shipped", "Covered"];
      const negatives = ["Critical", "Out of Stock", "Shortage", "Quarantine", "Inactive", "Deficit", "Cancelled"];
      const warnings = ["Low Stock", "In Transit", "Pending", "Inspecting", "Packed", "Dispatched", "Surplus", "Reserved"];

      let color = isDark ? "#facc15" : "#a16207"; // default warning
      if (positives.includes(String(val))) color = isDark ? "#4ade80" : "#15803d";
      else if (negatives.includes(String(val))) color = isDark ? "#f87171" : "#b91c1c";

      return {
        kind: GridCellKind.Text,
        data: String(val),
        displayData: statusLabel(val),
        allowOverlay: false,
        themeOverride: { textDark: color, baseFontStyle: "600 12px sans-serif" },
      };
    }

    // Variance column — color-coded
    if (column.id === "variance" && typeof val === "number") {
      const color = val > 0
        ? (isDark ? "#4ade80" : "#15803d")
        : val < 0
          ? (isDark ? "#f87171" : "#b91c1c")
          : (isDark ? "#a1a1aa" : "#71717a");
      return {
        kind: GridCellKind.Number,
        data: val,
        displayData: val > 0 ? `+${val}` : String(val),
        allowOverlay: false,
        contentAlign: "right",
        themeOverride: { textDark: color, baseFontStyle: "600 12px monospace" },
      };
    }

    // Capacity column — color-coded
    if (column.id === "capacity" && typeof val === "string") {
      const pct = parseInt(val);
      const color = pct > 80
        ? (isDark ? "#f87171" : "#b91c1c")
        : pct > 60
          ? (isDark ? "#facc15" : "#a16207")
          : (isDark ? "#4ade80" : "#15803d");
      return {
        kind: GridCellKind.Text,
        data: val,
        displayData: val,
        allowOverlay: false,
        contentAlign: "right",
        themeOverride: { textDark: color, baseFontStyle: "600 12px sans-serif" },
      };
    }

    // Shipment Type column
    if (column.id === "shipmentType") {
      const sType = rowData.shipmentType || "CustomerDelivery";
      const configs: Record<string, { label: string; dark: string; light: string }> = {
        CustomerDelivery: { label: "Mijozga", dark: "#60a5fa", light: "#1d4ed8" },
        BranchTransfer: { label: "Filialga", dark: "#38bdf8", light: "#0284c7" },
        Outsourcing: { label: "Subpudrat", dark: "#c084fc", light: "#7e22ce" },
        VendorReturn: { label: "Qaytarish", dark: "#f87171", light: "#dc2626" },
        MaterialSale: { label: "Sotuv", dark: "#fbbf24", light: "#d97706" },
      };
      const info = configs[sType] || { label: String(sType), dark: "#94a3b8", light: "#475569" };
      return {
        kind: GridCellKind.Text,
        data: info.label,
        displayData: info.label,
        allowOverlay: false,
        themeOverride: {
          textDark: isDark ? info.dark : info.light,
          baseFontStyle: "600 12px sans-serif",
        },
      };
    }

    // Movement Type column
    if (column.id === "movementType") {
      const mType = rowData.movementType;
      let label = "Tokchalararo";
      let dark = "#a78bfa";
      let light = "#6d28d9";
      if (mType === "CuttingReturn" || rowData.isOffcut) {
        label = "Delovoy Otxod";
        dark = "#fbbf24";
        light = "#b45309";
      } else if (mType === "ProductionIssue") {
        label = "Buyurtmaga sarf";
        dark = "#38bdf8";
        light = "#0369a1";
      } else if (mType === "ProductionReturn") {
        label = "Qaytish";
        dark = "#34d399";
        light = "#047857";
      } else if (mType === "Transfer") {
        label = "Ko'chirish";
      } else if (mType === "Cutting") {
        label = "Rezka";
        dark = "#2dd4bf";
        light = "#0f766e";
      } else if (mType === "WriteOff") {
        label = "Spisaniye (Brak)";
        dark = "#f87171";
        light = "#dc2626";
      }
      return {
        kind: GridCellKind.Text,
        data: label,
        displayData: label,
        allowOverlay: false,
        themeOverride: {
          textDark: isDark ? dark : light,
          baseFontStyle: "600 12px sans-serif",
        },
      };
    }

    // Mijoz materiali: egasi ko'rinadi, egasiz karta — bo'sh
    if (column.id === "ownerClientName") {
      const owner = String(rowData.ownerClientName || "");
      return {
        kind: GridCellKind.Text,
        data: owner,
        displayData: owner,
        allowOverlay: false,
        themeOverride: owner ? { textDark: isDark ? "#c4b5fd" : "#6d28d9" } : undefined,
      };
    }

    // Material Name column - highlight offcuts
    if (column.id === "name" && rowData.isOffcut) {
      const offcutLabel = `${val}`;
      return {
        kind: GridCellKind.Text,
        data: String(val),
        displayData: offcutLabel,
        allowOverlay: true,
        themeOverride: { textDark: isDark ? "#fbbf24" : "#b45309", baseFontStyle: "600 12px sans-serif" },
      };
    }

    // Sheet Format column
    if (column.id === "sheetFormat") {
      const fmt = String(val || rowData.cutDimensions || "-");
      return {
        kind: GridCellKind.Text,
        data: fmt,
        displayData: fmt,
        allowOverlay: true,
        themeOverride: rowData.isOffcut
          ? { textDark: isDark ? "#fbbf24" : "#b45309", baseFontStyle: "600 12px monospace" }
          : { baseFontStyle: "12px monospace" },
      };
    }

    if (column.id === "stockQty") {
      const num = Number(val || 0);
      return {
        kind: GridCellKind.Number,
        data: num,
        displayData: `${num.toLocaleString()} ${rowData.unit || "dona"}`,
        allowOverlay: false,
        contentAlign: "right",
        themeOverride: num > 0 ? {
          textDark: isDark ? "#4ade80" : "#15803d",
          baseFontStyle: "bold 12px monospace",
        } : undefined,
      };
    }

    // Requirements & Deficit columns
    if (column.id === "deficitQty") {
      const num = Number(val || 0);
      return {
        kind: GridCellKind.Number,
        data: num,
        displayData: num > 0 ? `-${num.toLocaleString()} ${rowData.unit || ""}` : "0",
        allowOverlay: false,
        contentAlign: "right",
        themeOverride: {
          textDark: num > 0 ? (isDark ? "#f87171" : "#dc2626") : (isDark ? "#4ade80" : "#15803d"),
          baseFontStyle: "bold 12px monospace",
        },
      };
    }

    if (column.id === "requiredQty" || column.id === "availableQty") {
      const num = Number(val || 0);
      return {
        kind: GridCellKind.Number,
        data: num,
        displayData: `${num.toLocaleString()} ${rowData.unit || ""}`,
        allowOverlay: false,
        contentAlign: "right",
      };
    }

    if (column.id === "totalStockValue") {
      const num = Number(val || 0);
      return {
        kind: GridCellKind.Number,
        data: num,
        displayData: `$${num.toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
        allowOverlay: false,
        contentAlign: "right",
        themeOverride: {
          textDark: isDark ? "#93c5fd" : "#1d4ed8",
          baseFontStyle: "600 12px monospace",
        },
      };
    }

    if (column.id === "daysInStock") {
      const num = Number(val || 0);
      return {
        kind: GridCellKind.Number,
        data: num,
        displayData: `${num} kun`,
        allowOverlay: false,
        contentAlign: "right",
      };
    }

    if (column.id && ["orderedQty", "producedQty", "shippedQty"].includes(column.id)) {
      const num = Number(val || 0);
      return {
        kind: GridCellKind.Number,
        data: num,
        displayData: num.toLocaleString(),
        allowOverlay: false,
        contentAlign: "right",
      };
    }

    const safeData = val ?? "";
    const safeDisplay = typeof val === "number" ? val.toLocaleString() : (val != null ? String(val) : "");
    return {
      kind: typeof val === "number" ? GridCellKind.Number : GridCellKind.Text,
      data: safeData,
      displayData: safeDisplay,
      allowOverlay: true,
      contentAlign: typeof val === "number" ? "right" : "left",
    };
  }, [filteredRows, columns, isDark]);

  const [printTable, setPrintTable] = useState<GridListTable | null>(null);

  /** Belgilangan qatorlar, belgilanmagan bo'lsa filtrdan o'tgan barcha qatorlar */
  const currentTable = () => {
    const selected = selection.rows.toArray().filter((i) => i < filteredRows.length);
    return buildGridTable(
      EXPORT_TITLES[type] || type,
      columns,
      selected.length > 0 ? selected : filteredRows.map((_, i) => i),
      getContent
    );
  };

  const handleExportCsv = () => {
    const table = currentTable();
    downloadGridCsv(table, `${table.title} ${new Date().toLocaleDateString("sv-SE")}.csv`);
  };

  const finishedGoodsStats = useMemo(() => {
    const totalStockQty = finishedGoods.reduce((sum, g) => sum + (Number(g.stockQty) || 0), 0);
    const totalShippedQty = finishedGoods.reduce((sum, g) => sum + (Number(g.shippedQty) || 0), 0);
    const totalProducedQty = finishedGoods.reduce((sum, g) => sum + (Number(g.producedQty) || 0), 0);
    const totalStockValue = finishedGoods.reduce(
      (sum, g) =>
        sum +
        (Number(g.totalStockValue) ||
          (Number(g.stockQty) || 0) * (Number(g.costPricePerUnit) || 0)),
      0
    );
    const customersWithStock = new Set(
      finishedGoods
        .filter((g) => (Number(g.stockQty) || 0) > 0)
        .map((g) => g.customerName)
    );
    const totalProducts = new Set(finishedGoods.map((g) => g.productName)).size;
    const activeBatches = finishedGoods.filter((g) => (Number(g.stockQty) || 0) > 0).length;

    return {
      totalStockQty,
      totalShippedQty,
      totalProducedQty,
      totalStockValue,
      customerCount: customersWithStock.size,
      totalProducts,
      activeBatches,
    };
  }, [finishedGoods]);

  const availableStatuses = useMemo(() => {
    const statuses = new Set<string>();
    rowsData.forEach(r => {
      if (r.status) statuses.add(r.status);
    });
    return Array.from(statuses);
  }, [rowsData]);

  const movementCounts = useMemo(() => {
    let offcuts = 0;
    let productionIssue = 0;
    let writeOff = 0;
    let transfers = 0;

    for (const m of warehouseMovements) {
      if (m.isOffcut || m.movementType === "CuttingReturn") {
        offcuts++;
      } else if (m.movementType === "ProductionIssue") {
        productionIssue++;
      } else if (m.movementType === "WriteOff") {
        writeOff++;
      } else if (m.movementType === "Transfer" || !m.movementType) {
        transfers++;
      }
    }

    return { offcuts, productionIssue, writeOff, transfers };
  }, [warehouseMovements]);

  const otherMovementFilters = useMemo(
    () => [
      {
        key: "ProductionIssue",
        label: "Buyurtmaga sarf",
        count: movementCounts.productionIssue,
      },
      {
        key: "WriteOff",
        label: "Spisaniye",
        count: movementCounts.writeOff,
      },
      {
        key: "Transfers",
        label: "Tokchalararo",
        count: movementCounts.transfers,
      },
    ],
    [movementCounts]
  );

  const activeOtherMovement = useMemo(() => {
    return otherMovementFilters.find((item) => item.key === categoryFilter);
  }, [otherMovementFilters, categoryFilter]);

  const shipmentCounts = useMemo(() => {
    let customerDelivery = 0;
    let branchTransfer = 0;
    let outsourcing = 0;
    let vendorReturn = 0;
    let materialSale = 0;

    for (const s of warehouseShipments) {
      if (!s.shipmentType || s.shipmentType === "CustomerDelivery") {
        customerDelivery++;
      } else if (s.shipmentType === "BranchTransfer") {
        branchTransfer++;
      } else if (s.shipmentType === "Outsourcing") {
        outsourcing++;
      } else if (s.shipmentType === "VendorReturn") {
        vendorReturn++;
      } else if (s.shipmentType === "MaterialSale") {
        materialSale++;
      }
    }

    return { customerDelivery, branchTransfer, outsourcing, vendorReturn, materialSale };
  }, [warehouseShipments]);

  const otherShipmentFilters = useMemo(
    () => [
      {
        key: "BranchTransfer",
        label: "Filiallarga",
        count: shipmentCounts.branchTransfer,
      },
      {
        key: "Outsourcing",
        label: "Subpudrat",
        count: shipmentCounts.outsourcing,
      },
      {
        key: "VendorReturn",
        label: "Qaytarish",
        count: shipmentCounts.vendorReturn,
      },
      {
        key: "MaterialSale",
        label: "Xomashyo sotuvi",
        count: shipmentCounts.materialSale,
      },
    ],
    [shipmentCounts]
  );

  const activeOtherShipment = useMemo(() => {
    return otherShipmentFilters.find((item) => item.key === categoryFilter);
  }, [otherShipmentFilters, categoryFilter]);

  const typeLabels: Record<string, string> = {
    "finished-goods": "finished goods (mijoz zaxirasi)",
    "stock-balance": "stock",
    "movements": "movements",
    "inventory": "inventory counts",
    "receipts": "receipts",
    "shipments": "shipments",
    "manifests": "reyslar va manifestlar",
    "production-issue": "sexga berish",
    "write-offs": "hisobdan chiqarish",
  };

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className="w-full h-full bg-card flex flex-col select-none overflow-hidden">
          {/* Toolbar */}
          <div className="h-10 border-b border-border bg-card px-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-1.5 shrink-0">
              {type === 'stock-balance' && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setIsStockImportOpen(true)}
                  className="h-7 px-2.5 text-xs font-medium gap-1.5 rounded shadow-none cursor-pointer"
                >
                  <Upload className="size-3.5" />
                  <span>Import</span>
                </Button>
              )}

              {type === 'finished-goods' && (
                <Button
                  size="sm"
                  onClick={() => setIsFgOpeningDialogOpen(true)}
                  className="h-7 px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs gap-1 shadow-none rounded cursor-pointer"
                >
                  <Plus className="size-3.5" />
                  <span>Boshlang&apos;ich qoldiq</span>
                </Button>
              )}

              {type === 'finished-goods' && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setIsFgImportOpen(true)}
                  className="h-7 px-2.5 text-xs font-medium gap-1.5 rounded shadow-none cursor-pointer"
                >
                  <Upload className="size-3.5" />
                  <span>Import</span>
                </Button>
              )}

              {type === 'finished-goods' && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setIsPendingFgDialogOpen(true)}
                  className="h-7 px-2.5 text-xs font-medium gap-1.5"
                >
                  <PackageCheck className="size-3.5" />
                  <span>Kutilayotgan qabullar</span>
                  {(pendingFinishedGoodsReceipts?.length ?? 0) > 0 && (
                    <Badge variant="secondary" className="h-4 px-1 text-[10px] font-mono">
                      {pendingFinishedGoodsReceipts?.length}
                    </Badge>
                  )}
                </Button>
              )}

              {type === 'shipments' && (
                <>
                  {/* Ko'rinish: Barcha chiqimlar | Yuklashga tayyor (reyslar — Logistika → Reyslar registrida) */}
                  <div className="flex items-center bg-muted p-0.5 rounded text-[11px] font-medium shrink-0 mr-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShipmentViewTab("ALL");
                        setSelection({ columns: CompactSelection.empty(), rows: CompactSelection.empty() });
                      }}
                      className={`h-6 px-2.5 rounded transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                        shipmentViewTab === "ALL"
                          ? "bg-background text-foreground font-semibold shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span>Barcha chiqimlar</span>
                      <span className="px-1 rounded-full text-[9px] bg-muted-foreground/15 font-mono leading-none flex items-center justify-center">
                        {(warehouseShipments || []).length}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShipmentViewTab("READY");
                        setSelection({ columns: CompactSelection.empty(), rows: CompactSelection.empty() });
                      }}
                      className={`h-6 px-2.5 rounded transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                        shipmentViewTab === "READY"
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold shadow-xs border border-amber-500/30"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span>Yuklashga tayyor</span>
                      <span className="px-1 rounded-full text-[9px] bg-amber-500/20 text-amber-800 dark:text-amber-200 font-mono leading-none flex items-center justify-center">
                        {(warehouseShipments || []).filter(isReadyToLoad).length}
                      </span>
                    </button>
                  </div>

                  {selection.rows.toArray().length > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setActiveManifestRecord(null);
                        const selIds = selection.rows
                          .toArray()
                          .map((idx) => filteredRows[idx]?.dbId || filteredRows[idx]?.id)
                          .filter(Boolean);
                        setManifestInitialShipmentIds(selIds);
                        setIsDispatchManifestDialogOpen(true);
                      }}
                      className="h-7 px-2 text-xs font-medium gap-1.5 rounded border-blue-500/30 text-blue-600 bg-blue-50/40 hover:bg-blue-50 dark:bg-blue-950/30 cursor-pointer"
                    >
                      <Truck className="size-3 text-blue-600" />
                      <span>Reysga biriktirish ({selection.rows.toArray().length})</span>
                    </Button>
                  )}
                </>
              )}

              {type === 'manifests' && (
                <Button 
                  size="sm" 
                  onClick={handleCreateNew}
                  className="h-7 px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs gap-1 shadow-none rounded cursor-pointer"
                >
                  <Plus className="size-3.5" />
                  <span>Yangi reys</span>
                </Button>
              )}

              {type !== 'requirements' && type !== 'finished-goods' && type !== 'manifests' && (
                <Button 
                  size="sm" 
                  onClick={handleCreateNew}
                  className="h-7 px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs gap-1 shadow-none rounded cursor-pointer"
                >
                  <Plus className="size-3.5" />
                  <span>{type === 'shipments' ? "Yangi chiqim" : "Create New"}</span>
                </Button>
              )}

              {type === 'finished-goods' && selection.rows.toArray().length > 0 && (
                <Button
                  size="sm"
                  onClick={() => {
                    const selIdx = selection.rows.toArray()[0];
                    const record = filteredRows[selIdx];
                    if (!record) return;
                    // Raqamni saqlashda server beradi (SHP-YY-XXXX)
                    const newId = `draft-shp-${Date.now()}`;
                    openTab({
                      id: newId,
                      title: "Yangi chiqim: Zaxiradan",
                      type: "warehouse-shipment",
                      module: "warehouse",
                      isUnsaved: false,
                      documentData: {
                        id: newId,
                        date: new Date().toISOString().split("T")[0],
                        status: "Draft",
                        customerName: record.customerName || record.customer,
                        workOrderId: record.workOrderId,
                        notes: `Mijoz zaxirasidan chiqim: ${record.productName}`,
                        items: [
                          {
                            id: `item-${Date.now()}`,
                            sku: record.sku || `PRD-${record.id}`,
                            name: record.productName,
                            quantity: record.stockQty,
                            unit: record.unit || "pcs",
                            unitPrice: record.costPricePerUnit || 0,
                            totalPrice: record.totalStockValue || 0,
                          }
                        ]
                      },
                    });
                  }}
                  className="h-7 px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs gap-1.5 shadow-none rounded cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>Zaxiradan chiqim qilish</span>
                </Button>
              )}

              {(type === 'movements' || type === 'stock-balance') && (
                <Button
                  onClick={() => setIsCutDialogOpen(true)}
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-xs font-medium gap-1.5 rounded shadow-none"
                >
                  <Crop className="w-3.5 h-3.5" />
                  <span>Rezka</span>
                </Button>
              )}

              {type === 'movements' && (
                <Button
                  onClick={() => setIsOffcutDialogOpen(true)}
                  size="sm"
                  className="h-7 px-2.5 text-xs font-medium gap-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white shadow-none"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  <span>Qoldiqni kirim qilish</span>
                </Button>
              )}

              {type === 'requirements' && (
                <Button
                  onClick={handleCreateReceiptFromRequirements}
                  size="sm"
                  title={
                    selection.rows.toArray().length > 0
                      ? `${selection.rows.toArray().length} ta tanlangan xomashyo bo'yicha kirim hujjati yaratish`
                      : "Barcha defitsitlar bo'yicha kirim hujjati yaratish"
                  }
                  className="h-7 px-2.5 text-xs font-medium gap-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white shadow-none cursor-pointer"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                  <span>
                    {selection.rows.toArray().length > 0
                      ? `Kirim qilish (${selection.rows.toArray().length})`
                      : "Kirim qilish"}
                  </span>
                </Button>
              )}

              <Separator orientation="vertical" className="h-4 mx-1" />

              {/* Stock Balance Category Filters */}
              {type === 'stock-balance' && (
                <div className="flex items-center bg-muted p-0.5 rounded text-[11px] font-medium">
                  <button
                    onClick={() => setCategoryFilter("ALL")}
                    className={`px-2 py-0.5 rounded transition-colors ${categoryFilter === "ALL" ? "bg-background text-foreground font-semibold shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    Barcha toifalar
                  </button>
                  <button
                    onClick={() => setCategoryFilter("Offcuts")}
                    className={`px-2 py-0.5 rounded transition-colors flex items-center gap-1 ${categoryFilter === "Offcuts" ? "bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold shadow-xs border border-amber-500/30" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    <Scissors className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                    <span>Delovoy Otxodlar</span>
                    <span className="ml-0.5 px-1 rounded-full text-[9px] bg-amber-500/25 text-amber-800 dark:text-amber-200">
                      {warehouseStock.filter((s) => s.isOffcut).length}
                    </span>
                  </button>
                  <button
                    onClick={() => setCategoryFilter("Paper & Board")}
                    className={`px-2 py-0.5 rounded transition-colors ${categoryFilter === "Paper & Board" ? "bg-background text-foreground font-semibold shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    Asosiy Qog'ozlar
                  </button>
                </div>
              )}

              {/* Movements Type Filters */}
              {type === 'movements' && (
                <div className="flex items-center bg-muted p-0.5 rounded text-[11px] font-medium">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("ALL")}
                    className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                      categoryFilter === "ALL" 
                        ? "bg-background text-foreground font-semibold shadow-xs" 
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Barchasi
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("Offcuts")}
                    className={`px-2 py-0.5 rounded transition-colors flex items-center gap-1 cursor-pointer ${
                      categoryFilter === "Offcuts" 
                        ? "bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold shadow-xs border border-amber-500/30" 
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Scissors className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                    <span>Delovoy Otxod</span>
                    <span className="ml-0.5 px-1 rounded-full text-[9px] bg-amber-500/25 text-amber-800 dark:text-amber-200">
                      {movementCounts.offcuts}
                    </span>
                  </button>

                  <DropdownMenu>
                    <DropdownMenuTrigger
                      className={`px-2 py-0.5 rounded transition-colors flex items-center gap-1 cursor-pointer outline-none ${
                        activeOtherMovement
                          ? "bg-background text-foreground font-semibold shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                      title="Boshqa turlar"
                    >
                      <span>{activeOtherMovement ? activeOtherMovement.label : "Boshqa"}</span>
                      {activeOtherMovement && (
                        <span className="ml-0.5 px-1 rounded-full text-[9px] bg-muted-foreground/15 font-mono">
                          {activeOtherMovement.count}
                        </span>
                      )}
                      <ChevronDown className="w-3 h-3 opacity-60 ml-0.5" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="min-w-36 p-1 text-xs">
                      {otherMovementFilters.map(({ key, label, count }) => (
                        <DropdownMenuItem
                          key={key}
                          onClick={() => setCategoryFilter(categoryFilter === key ? "ALL" : key)}
                          className={`flex items-center justify-between px-2 py-1.5 cursor-pointer text-xs rounded ${
                            categoryFilter === key ? "bg-accent font-semibold text-accent-foreground" : ""
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span>{label}</span>
                            <span className="px-1 rounded-full text-[9px] bg-muted text-muted-foreground font-mono">
                              {count}
                            </span>
                          </div>
                          {categoryFilter === key && <Check className="w-3.5 h-3.5 text-primary ml-2" />}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}

              {/* Shipments Type Filters */}
              {type === 'shipments' && (
                <div className="flex items-center bg-muted p-0.5 rounded text-[11px] font-medium">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("ALL")}
                    className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                      categoryFilter === "ALL"
                        ? "bg-background text-foreground font-semibold shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Barchasi
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("CustomerDelivery")}
                    className={`px-2 py-0.5 rounded transition-colors flex items-center gap-1 cursor-pointer ${
                      categoryFilter === "CustomerDelivery"
                        ? "bg-background text-foreground font-semibold shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <span>Mijozlarga</span>
                    <span className="ml-0.5 px-1 rounded-full text-[9px] bg-muted-foreground/15 font-mono">
                      {shipmentCounts.customerDelivery}
                    </span>
                  </button>

                  <DropdownMenu>
                    <DropdownMenuTrigger
                      className={`px-2 py-0.5 rounded transition-colors flex items-center gap-1 cursor-pointer outline-none ${
                        activeOtherShipment
                          ? "bg-background text-foreground font-semibold shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                      title="Boshqa chiqim turlari"
                    >
                      <span>{activeOtherShipment ? activeOtherShipment.label : "Boshqa"}</span>
                      {activeOtherShipment && (
                        <span className="ml-0.5 px-1 rounded-full text-[9px] bg-muted-foreground/15 font-mono">
                          {activeOtherShipment.count}
                        </span>
                      )}
                      <ChevronDown className="w-3 h-3 opacity-60 ml-0.5" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="min-w-36 p-1 text-xs">
                      {otherShipmentFilters.map(({ key, label, count }) => (
                        <DropdownMenuItem
                          key={key}
                          onClick={() => setCategoryFilter(categoryFilter === key ? "ALL" : key)}
                          className={`flex items-center justify-between px-2 py-1.5 cursor-pointer text-xs rounded ${
                            categoryFilter === key ? "bg-accent font-semibold text-accent-foreground" : ""
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span>{label}</span>
                            <span className="px-1 rounded-full text-[9px] bg-muted text-muted-foreground font-mono">
                              {count}
                            </span>
                          </div>
                          {categoryFilter === key && <Check className="w-3.5 h-3.5 text-primary ml-2" />}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}

              {type !== 'requirements' && availableStatuses.length > 1 && (
                <div className="flex items-center bg-muted p-0.5 rounded text-[11px] font-medium">
                  <button
                    onClick={() => setStatusFilter("ALL")}
                    className={`px-2 py-0.5 rounded transition-colors ${statusFilter === "ALL" ? "bg-background text-foreground font-semibold shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    Barcha holat
                  </button>
                  {availableStatuses.map((status) => (
                    <button
                      key={status}
                      onClick={() => setStatusFilter(status)}
                      className={`px-2 py-0.5 rounded transition-colors ${statusFilter === status ? "bg-background text-foreground font-semibold shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      {statusLabel(status)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="relative w-52">
                <Search className="absolute left-2 top-1.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  ref={searchInputRef}
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder={
                    type === "manifests"
                      ? "Reyslarni qidirish..."
                      : type === "shipments"
                      ? "Chiqimlarni qidirish..."
                      : `Search ${typeLabels[type] || type}...`
                  }
                  className="pl-7 h-7 text-xs bg-background border-input rounded"
                />
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleExportCsv}
                disabled={filteredRows.length === 0}
                title="CSV"
                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
              >
                <Download className="w-3.5 h-3.5 mr-1" />
                <span>{tCommon("export")}</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPrintTable(currentTable())}
                disabled={filteredRows.length === 0}
                title="Chop etish"
                aria-label="Chop etish"
                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
              >
                <Printer className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          {/* Finished Goods Standalone KPI Cards (Alohida Kartalar) */}
          {type === 'finished-goods' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 px-3 py-2.5 border-b border-border bg-muted/20 shrink-0">
              {/* Card 1: Mas'ul Saqlovdagi Zaxira */}
              <div className="bg-card border border-border rounded-lg p-2.5 flex items-center justify-between shadow-2xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5 truncate">
                    <span>Mas&apos;ul Saqlovdagi Zaxira</span>
                  </div>
                  <div className="font-mono text-base font-bold text-emerald-600 dark:text-emerald-400">
                    {finishedGoodsStats.totalStockQty.toLocaleString()}{" "}
                    <span className="text-xs font-normal text-muted-foreground font-sans">dona</span>
                  </div>
                  <div className="text-[10px] text-muted-foreground truncate">
                    Jami chiqarildi: {finishedGoodsStats.totalProducedQty.toLocaleString()} dona
                  </div>
                </div>
                <div className="w-8 h-8 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Boxes className="w-4 h-4" />
                </div>
              </div>

              {/* Card 2: Jo'natilgan / Yuklangan Mahsulot */}
              <div className="bg-card border border-border rounded-lg p-2.5 flex items-center justify-between shadow-2xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5 truncate">
                    <span>Yuklandi (Chiqim qilingan)</span>
                  </div>
                  <div className="font-mono text-base font-bold text-blue-600 dark:text-blue-400">
                    {finishedGoodsStats.totalShippedQty.toLocaleString()}{" "}
                    <span className="text-xs font-normal text-muted-foreground font-sans">dona</span>
                  </div>
                  <div className="text-[10px] text-muted-foreground truncate">
                    Hisob-faktura (SF) asosida yetkazildi
                  </div>
                </div>
                <div className="w-8 h-8 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Truck className="w-4 h-4" />
                </div>
              </div>

              {/* Card 3: Zaxirali Mijozlar */}
              <div className="bg-card border border-border rounded-lg p-2.5 flex items-center justify-between shadow-2xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5 truncate">
                    <span>Zaxirali Mijozlar</span>
                  </div>
                  <div className="font-mono text-base font-bold text-foreground">
                    {finishedGoodsStats.customerCount}{" "}
                    <span className="text-xs font-normal text-muted-foreground font-sans">ta mijoz</span>
                  </div>
                  <div className="text-[10px] text-muted-foreground truncate">
                    {finishedGoodsStats.totalProducts} turdagi tayyor mahsulot
                  </div>
                </div>
                <div className="w-8 h-8 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
              </div>

              {/* Card 4: Zaxira Balansi Qiymati */}
              <div className="bg-card border border-border rounded-lg p-2.5 flex items-center justify-between shadow-2xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5 truncate">
                    <span>Zaxira Balansi Qiymati</span>
                  </div>
                  <div className="font-mono text-base font-bold text-emerald-600 dark:text-emerald-400">
                    ${finishedGoodsStats.totalStockValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-[10px] text-muted-foreground truncate">
                    {finishedGoodsStats.activeBatches} ta faol partiya balansi
                  </div>
                </div>
                <div className="w-8 h-8 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <DollarSign className="w-4 h-4" />
                </div>
              </div>
            </div>
          )}

          {/* Grid */}
          <div className="flex-1 w-full h-full relative" id="warehouse-grid-root" {...imageHover.containerProps}>
            {type === 'requirements' && filteredRows.length === 0 && isDeficitsLoading && (
              <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-background/60 text-xs text-muted-foreground pointer-events-none">
                <Loader2 className="size-3.5 animate-spin" />
                Yuklanmoqda
              </div>
            )}
            <GridEditor
              getCellContent={getContent}
              onCellActivated={handleCellActivated}
              columns={columns}
              rows={filteredRows.length}
              rowMarkers="both"
              freezeColumns={type === 'stock-balance' ? 2 : 1}
              smoothScrollX={true}
              smoothScrollY={true}
              width="100%"
              height="100%"
              gridSelection={selection}
              onGridSelectionChange={setSelection}
              onItemHovered={imageHover.onItemHovered}
              headerHeight={28}
              rowHeight={32}
              theme={isDark ? GLIDE_DARK_THEME : GLIDE_LIGHT_THEME}
            />
            {imageHover.preview}
          </div>
        </div>
      </ContextMenuTrigger>

      {/* Slide-out Panel — View & Create modes */}
      <Sheet
        open={sheetMode === 'create' || !!selectedRecord}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedRecord(null);
            setSheetMode('view');
            setFormData({});
          }
        }}
      >
        <SheetContent className="sm:max-w-[440px] p-0 flex flex-col h-full bg-card">

          {/* ── CREATE MODE ─────────────────────────────────── */}
          {sheetMode === 'create' && (
            <>
              <div className="p-5 border-b border-border flex flex-col gap-3.5 pt-4 pr-12">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <SheetTitle className="text-base font-semibold">
                      New {typeLabels[type] ? typeLabels[type].replace(/s$/, '') : 'Record'}
                    </SheetTitle>
                    <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                      Fill in the details and click Save to add to the list
                    </SheetDescription>
                  </div>
                  <Badge variant="secondary" className="shrink-0 whitespace-nowrap">Draft</Badge>
                </div>
                <div className="flex items-center gap-2 w-full">
                  <Button size="sm" onClick={handleSave} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white gap-1.5 shadow-none">
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Record</span>
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => { setSheetMode('view'); setFormData({}); }} className="flex-1 gap-1.5">
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </Button>
                </div>
              </div>
              <div className="flex-1 p-5 overflow-y-auto flex flex-col gap-4">
                {Object.entries(formData).map(([key, val]) => {
                  if (key === 'status') return null;
                  if (key === 'imageUrl') {
                    const currentImg = val;
                    return (
                      <div key={key} className="flex flex-col gap-1.5">
                        <Label className="text-xs font-semibold text-muted-foreground">
                          Haqiqiy fotosurat
                        </Label>
                        <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-muted/20">
                          <div className="size-14 rounded-md border border-border bg-background overflow-hidden p-1 shrink-0 flex items-center justify-center">
                            {currentImg ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img src={currentImg} alt="Preview" className="size-full object-contain" />
                            ) : (
                              <Camera className="size-6 text-muted-foreground/40" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0 flex flex-col gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setUploadTargetRecord(null);
                                setIsUploadDialogOpen(true);
                              }}
                              className="h-7 text-xs gap-1.5 w-full justify-center"
                            >
                              <Camera className="size-3.5 text-muted-foreground" />
                              <span>{currentImg ? "Rasmni almashtirish" : "Haqiqiy rasm yuklash"}</span>
                            </Button>
                            <span className="text-[10px] text-muted-foreground truncate">
                              {currentImg ? "Haqiqiy rasm biriktirilgan" : "Rasm yuklanmagan"}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }
                  const comboOptions = comboboxFields[key];
                  const label = key.replace(/([A-Z])/g, ' $1').trim();
                  return (
                    <div key={key} className="flex flex-col gap-1.5">
                      <Label className="text-xs font-semibold text-muted-foreground capitalize">
                        {label}
                      </Label>
                      {comboOptions ? (
                        <FieldCombobox
                          value={val}
                          onChange={(v) => setFormData(prev => ({ ...prev, [key]: v }))}
                          options={comboOptions}
                          placeholder={`Select ${label.toLowerCase()}...`}
                          searchPlaceholder={`Search ${label.toLowerCase()}...`}
                        />
                      ) : (
                        <Input
                          value={val}
                          onChange={(e) => setFormData(prev => ({ ...prev, [key]: e.target.value }))}
                          className="h-9 text-sm bg-background border-input"
                          placeholder={`Enter ${label.toLowerCase()}...`}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* ── VIEW MODE ───────────────────────────────────── */}
          {sheetMode === 'view' && selectedRecord && (() => {
            const isPending = selectedRecord.status === 'Pending' || selectedRecord.status === 'In Transit' || selectedRecord.status === 'Inspecting' || selectedRecord.status === 'Received' || selectedRecord.status === 'Packed' || selectedRecord.status === 'Dispatched';
            const isLocked = selectedRecord.status === 'Completed' || selectedRecord.status === 'Accepted' || selectedRecord.status === 'Delivered';
            return (
              <>
                <div className="p-5 border-b border-border flex flex-col gap-3.5 pt-4 pr-12">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <SheetTitle className="text-base font-semibold truncate">
                        {selectedRecord.id} Details
                      </SheetTitle>
                      <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                        {isLocked ? 'This document is locked and cannot be edited.' : 'Review and confirm the record.'}
                      </SheetDescription>
                    </div>
                    <Badge
                      variant={isLocked ? 'default' : 'secondary'}
                      className={`shrink-0 font-medium px-2 py-0.5 whitespace-nowrap flex items-center gap-1 ${isLocked ? 'bg-green-600 hover:bg-green-600 text-white' : ''}`}
                    >
                      {isLocked && <Lock className="w-3 h-3" />}
                      <span>{selectedRecord.status}</span>
                    </Badge>
                  </div>

                  <div className="flex items-center gap-2 w-full">
                    {isPending && (
                      <AlertDialog open={isConfirmAlertOpen} onOpenChange={setIsConfirmAlertOpen}>
                        <AlertDialogTrigger render={
                          <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white flex-1 gap-1.5 shadow-none">
                            <Check className="w-3.5 h-3.5" />
                            <span>Confirm</span>
                          </Button>
                        } />
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Confirm Stock Document?</AlertDialogTitle>
                            <AlertDialogDescription>
                              You are about to confirm {selectedRecord.id}. This action will lock the document and update the warehouse balance. This cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={handleConfirm} className="bg-green-600 hover:bg-green-700 gap-1">
                              <Check className="w-3.5 h-3.5" />
                              <span>Yes, Confirm</span>
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                    {selectedRecord.deliveryActId && selectedRecord.deliveryActId.startsWith("SF-") && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const act = deliveryActs.find((a) => a.id === selectedRecord.deliveryActId);
                          setSelectedRecord(null);
                          openTab({
                            id: selectedRecord.deliveryActId,
                            title: `${selectedRecord.deliveryActId}: ${selectedRecord.customer}`,
                            type: "delivery-act",
                            module: "sales",
                            activeLevel3Tab: "overview",
                            documentData: act || {
                              id: selectedRecord.deliveryActId,
                              customer: selectedRecord.customer,
                              product: selectedRecord.product,
                              quantity: selectedRecord.quantity,
                              workOrderId: selectedRecord.workOrder,
                            },
                          });
                        }}
                        className="flex-1 gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5 text-primary" />
                        <span>{selectedRecord.deliveryActId}</span>
                      </Button>
                    )}
                    <Button size="sm" variant="outline" className={`${isPending ? 'flex-1' : 'w-full'} gap-1.5`}>
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Document</span>
                    </Button>
                  </div>
                </div>

                <div className="flex-1 p-5 overflow-y-auto flex flex-col gap-4">
                  {(type === 'stock-balance' || selectedRecord.imageUrl) && (() => {
                    const img = selectedRecord.imageUrl;
                    return (
                      <div className="flex items-center gap-3 p-3 rounded-lg border border-border bg-muted/20">
                        <div
                          className="size-16 rounded-md border border-border bg-background overflow-hidden p-1 shrink-0 flex items-center justify-center cursor-pointer hover:ring-2 hover:ring-blue-500/40 transition-all shadow-sm"
                          onClick={() => {
                            if (img) {
                              setPreviewMaterial({
                                imageUrl: img,
                                title: selectedRecord.name || selectedRecord.sku || selectedRecord.id,
                                sku: selectedRecord.sku,
                                category: selectedRecord.category,
                                spec: selectedRecord.sheetFormat || selectedRecord.cutDimensions,
                                stock: selectedRecord.available !== undefined ? selectedRecord.available.toLocaleString() : selectedRecord.stockLevel,
                                unit: selectedRecord.unit,
                                location: selectedRecord.location,
                                supplier: selectedRecord.supplier,
                                status: selectedRecord.status,
                              });
                            } else {
                              setUploadTargetRecord(selectedRecord);
                              setIsUploadDialogOpen(true);
                            }
                          }}
                          title={img ? "Rasmni kattalashtirish uchun bosing" : "Haqiqiy rasm yuklash"}
                        >
                          {img ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={img} alt="Preview" className="size-full object-contain select-none" />
                          ) : (
                            <Camera className="size-6 text-muted-foreground/40" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                          <span className="text-xs font-semibold text-foreground truncate">
                            {selectedRecord.name || selectedRecord.sku || "Material"}
                          </span>
                          <span className="text-[10px] text-muted-foreground truncate">
                            {img ? "Haqiqiy fotosurat yuklangan" : "Fotosurat yuklanmagan"}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setUploadTargetRecord(selectedRecord);
                              setIsUploadDialogOpen(true);
                            }}
                            className="h-7 text-xs gap-1.5 w-full justify-center"
                          >
                            <Camera className="size-3.5 text-muted-foreground" />
                            <span>{img ? "Rasmni almashtirish" : "Haqiqiy rasm yuklash"}</span>
                          </Button>
                        </div>
                      </div>
                    );
                  })()}

                  {Object.entries(selectedRecord).map(([key, val]) => {
                    if (key === 'id' || key === 'status' || key === 'imageUrl') return null;
                    return (
                      <div key={key} className="flex flex-col gap-1.5">
                        <Label className="text-xs font-semibold text-muted-foreground capitalize">
                          {key.replace(/([A-Z])/g, ' $1').trim()}
                        </Label>
                        <Input
                          value={String(val)}
                          readOnly={isLocked}
                          className={`h-9 text-sm ${isLocked ? 'bg-muted/50 text-muted-foreground border-transparent shadow-none cursor-default' : 'bg-background border-input'}`}
                        />
                      </div>
                    );
                  })}
                </div>
              </>
            );
          })()}

        </SheetContent>
      </Sheet>

      <ReturnOffcutDialog open={isOffcutDialogOpen} onOpenChange={setIsOffcutDialogOpen} />
      <CutSheetsDialog open={isCutDialogOpen} onOpenChange={setIsCutDialogOpen} />
      <MaterialImageModal
        data={previewMaterial}
        isOpen={!!previewMaterial}
        onClose={() => setPreviewMaterial(null)}
      />
      <MaterialImageUploadDialog
        isOpen={isUploadDialogOpen}
        onClose={() => {
          setIsUploadDialogOpen(false);
          setUploadTargetRecord(null);
        }}
        materialName={uploadTargetRecord?.name || uploadTargetRecord?.productName || formData?.name || "Yangi material"}
        materialSku={uploadTargetRecord?.sku || formData?.sku}
        currentImageUrl={
          uploadTargetRecord?.imageUrl ||
          formData?.imageUrl ||
          undefined
        }
        onSave={(newUrl) => {
          if (uploadTargetRecord) {
            if (type === "stock-balance") {
              upsertWarehouseStock({
                ...uploadTargetRecord,
                imageUrl: newUrl,
              });
            } else if (type === "finished-goods") {
              void upsertFinishedGoodAsync({ ...uploadTargetRecord, imageUrl: newUrl });
            }
            setSelectedRecord((prev: any) => (prev ? { ...prev, imageUrl: newUrl } : null));
            setRowsData((prev) =>
              prev.map((r) =>
                (uploadTargetRecord.sku && r.sku === uploadTargetRecord.sku) ||
                (uploadTargetRecord.id && r.id === uploadTargetRecord.id)
                  ? { ...r, imageUrl: newUrl }
                  : r
              )
            );
          } else {
            setFormData((prev) => ({ ...prev, imageUrl: newUrl }));
          }
        }}
      />

      <CarrierDialog
        open={isCarrierDialogOpen}
        onOpenChange={setIsCarrierDialogOpen}
        initialData={carrierModalData}
        onSave={async (profile) => {
          if (upsertCarrierAsync) {
            await upsertCarrierAsync({
              id: profile.id?.startsWith("carrier-") ? undefined : profile.id,
              name: profile.name,
              type: profile.type,
              vehicleModel: profile.vehicleModel,
              vehicleNo: profile.vehicleNo,
              driverName: profile.driverName,
              driverPhone: profile.driverPhone,
              isActive: true,
            });
          }
        }}
      />

      <PendingFgReceiptsDialog
        open={isPendingFgDialogOpen}
        onOpenChange={setIsPendingFgDialogOpen}
      />

      <FgOpeningBalanceDialog
        open={isFgOpeningDialogOpen}
        onOpenChange={setIsFgOpeningDialogOpen}
      />

      {type === 'stock-balance' && (
        <StockImportDialog open={isStockImportOpen} onOpenChange={setIsStockImportOpen} />
      )}

      {type === 'finished-goods' && (
        <FgImportDialog open={isFgImportOpen} onOpenChange={setIsFgImportOpen} />
      )}

      <GridPrintDialog table={printTable} onClose={() => setPrintTable(null)} />

      <DispatchManifestDialog
        open={isDispatchManifestDialogOpen}
        onOpenChange={(open) => {
          setIsDispatchManifestDialogOpen(open);
          if (!open) {
            setActiveManifestRecord(null);
            setManifestInitialShipmentIds(undefined);
          }
        }}
        manifest={activeManifestRecord}
        initialShipmentIds={manifestInitialShipmentIds}
      />
    </ContextMenu>
  );
}
