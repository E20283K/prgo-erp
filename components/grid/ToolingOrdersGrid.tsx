"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useRegistryState } from "@/hooks/use-registry-state";
import dynamic from "next/dynamic";
import {
  GridCell,
  GridCellKind,
  GridColumn,
  Item,
  GridSelection,
  CompactSelection,
  GridColumnIcon,
  GridMouseEventArgs,
} from "@glideapps/glide-data-grid";
import "@glideapps/glide-data-grid/dist/index.css";
import { GLIDE_LIGHT_THEME, GLIDE_DARK_THEME } from "./DataGrid";
import { useWorkspaceStore, ProductionQueueItem } from "@/store/workspaceStore";
import { useShallow } from "zustand/react/shallow";
import { ToolingOrderRecord } from "@/lib/server/supplierService";
import { getInitialToolingItems, findDeliveryTarget } from "@/components/documents/work-order/toolingItems";
import { toolingOrderTypeOf, type ToolingDeficitRow } from "@/lib/deficits";
import type { ToolingSide, WorkOrderToolingItem } from "@/components/documents/work-order/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFindShortcut } from "@/hooks/use-find-shortcut";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { useAskDialog } from "@/components/documents/work-order/dialogs/AskDialog";
import { ToolingReceiveDialog, type ToolingReceipt } from "./ToolingReceiveDialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Stamp,
  Search,
  Plus,
  RefreshCw,
  Download,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building2,
  Calendar,
  FileText,
  Truck,
  ExternalLink,
  Layers,
  Wrench,
  Sparkles,
  Lock,
  Upload,
  Send,
  RotateCcw,
  MessageSquare,
  Trash2,
  Archive,
} from "lucide-react";

const GridEditor = dynamic(
  () => import("@/components/grid/GridEditor").then((m) => m.GridEditor),
  { ssr: false }
);

const ORDER_TYPE_LABELS: Record<string, string> = {
  ctp_plates: "CTP Metall Forma",
  flexo_polymer: "Flexo Polimer Forma",
  die_tooling: "Kesish Shtansformasi",
  cliche: "Folga / Klishe",
  outsourcing: "Autsorsing xizmati",
  raw_materials: "Material xaridi",
  service: "Texnik servis",
  equipment: "Jihoz / Uskuna",
};

/** Stored photos come downscaled by the storage route; grid thumbnails never need the original. */
function previewSized(url: string, width: number): string {
  return url.startsWith("/api/v1/storage/file?") ? `${url}&w=${width}` : url;
}

const CLOSED_STATUSES: ReadonlyArray<string> = ["Delivered", "Cancelled"];

type ArchivePeriod = "30d" | "90d" | "year" | "all";

const ARCHIVE_PERIOD_LABELS: Record<ArchivePeriod, string> = {
  "30d": "30 kun",
  "90d": "90 kun",
  year: "Bu yil",
  all: "Hammasi",
};

function archivePeriodStart(period: ArchivePeriod): string | null {
  const now = new Date();
  if (period === "all") return null;
  if (period === "year") return `${now.getFullYear()}-01-01`;
  const d = new Date(now.getTime() - (period === "30d" ? 30 : 90) * 86400000);
  return d.toISOString().split("T")[0];
}

type ToolingSpec = NonNullable<ToolingOrderRecord["toolingSpec"]>;

const DIE_KIND_OPTIONS: Record<"die_tooling" | "cliche", { value: NonNullable<ToolingSpec["dieType"]>; label: string }[]> = {
  die_tooling: [
    { value: "rotary_magnetic", label: "Magnit val" },
    { value: "solid_rotary", label: "Yaxlit val" },
    { value: "flatbed", label: "Tekis shtamp" },
  ],
  cliche: [
    { value: "hot_stamp", label: "Folga klishe" },
    { value: "embossing", label: "Kongrev klishe" },
  ],
};
const ROTARY_KINDS = new Set(["rotary_magnetic", "solid_rotary"]);

const isDieOrCliche = (t: ToolingOrderRecord["orderType"]): t is "die_tooling" | "cliche" =>
  t === "die_tooling" || t === "cliche";

/** What a die/cliche order still lacks before it can be placed; null when complete. */
function toolingSpecError(orderType: ToolingOrderRecord["orderType"], spec: ToolingSpec): string | null {
  if (!isDieOrCliche(orderType)) return null;
  if (!spec.dieType || !DIE_KIND_OPTIONS[orderType].some((k) => k.value === spec.dieType)) return "Qolip turini tanlang";
  if (!(Number(spec.widthMm) > 0) || !(Number(spec.heightMm) > 0)) return "Qolip enini va bo'yini kiriting";
  if (ROTARY_KINDS.has(spec.dieType) && !(Number(spec.cylinderTeeth) > 0)) return "Val uchun silindr tishlari (Z) kiriting";
  return null;
}

/** Archive date: when it was received, else (cancelled / legacy rows) the order date */
function archiveDate(o: ToolingOrderRecord): string {
  return (o.receivedAt || o.orderDate || "").slice(0, 10);
}

const ORDER_STATUS_LABELS: Record<string, string> = {
  Draft: "Qoralama",
  Ordered: "Buyurtma berildi",
  In_Production: "Ishlab chiqarilmoqda",
  Ready: "Tayyor",
  Delivered: "Yetkazildi",
  Cancelled: "Bekor qilindi",
};

const SIDE_LABELS: Record<ToolingSide, string> = { front: "Oldi", back: "Orqa", set: "Komplekt" };

export function ToolingOrdersGrid() {
  const { ask, dialog: askDialog } = useAskDialog();
  const {
    theme,
    suppliers,
    loadSuppliers,
    productionQueue,
    loadProductionQueue,
    openTab,
    toggleReadinessCheck,
    addNotification,
    tabs,
    activeTabId,
  } = useWorkspaceStore(
    useShallow((s) => ({ theme: s.theme, suppliers: s.suppliers, loadSuppliers: s.loadSuppliers, productionQueue: s.productionQueue, loadProductionQueue: s.loadProductionQueue, openTab: s.openTab, toggleReadinessCheck: s.toggleReadinessCheck, addNotification: s.addNotification, tabs: s.tabs, activeTabId: s.activeTabId }))
  );

  const isDark = theme === "dark";

  const [orders, setOrders] = useState<ToolingOrderRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useFindShortcut();
  const [selectedType, setSelectedType] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [viewMode, setViewMode] = useRegistryState<"orders" | "archive" | "deficits">("viewMode", "orders");
  // Archive shows received/cancelled orders for a period, so the active list stays short
  const [archivePeriod, setArchivePeriod] = useState<ArchivePeriod>("30d");
  const isOrderList = viewMode !== "deficits";

  // Automatic filter & view mode when opened from Work Order
  const activeTab = useMemo(() => tabs.find((t) => t.id === activeTabId), [tabs, activeTabId]);
  useEffect(() => {
    if (activeTab?.documentData?.viewMode) {
      setViewMode(activeTab.documentData.viewMode);
    }
    if (activeTab?.documentData?.workOrderNo) {
      setSearchQuery(activeTab.documentData.workOrderNo);
    }
  }, [activeTab]);

  // Selection
  const [gridSelection, setGridSelection] = useState<GridSelection>({
    columns: CompactSelection.empty(),
    rows: CompactSelection.empty(),
  });
  const [deficitGridSelection, setDeficitGridSelection] = useState<GridSelection>({
    columns: CompactSelection.empty(),
    rows: CompactSelection.empty(),
  });

  // Receive (Qabul qilish) dialog: one or several orders that arrived together
  const [receiveOrders, setReceiveOrders] = useState<ToolingOrderRecord[] | null>(null);
  // "modal": the edit modal is being saved as Delivered and waits for the delivery answer
  const [receiveSource, setReceiveSource] = useState<"grid" | "modal">("grid");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<ToolingOrderRecord | null>(null);
  const [fileError, setFileError] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // Hover Magnified Image Preview
  const [hoveredPreview, setHoveredPreview] = useState<{
    url: string;
    x: number;
    y: number;
    title?: string;
    subtitle?: string;
  } | null>(null);
  const mouseCoordsRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      mouseCoordsRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, []);

  const getCursorCardPosition = useCallback(
    (clientX: number, clientY: number, cardWidth = 340, cardHeight = 340) => {
      const margin = 16;
      const vpW = typeof window !== "undefined" ? window.innerWidth : 1920;
      const vpH = typeof window !== "undefined" ? window.innerHeight : 1080;

      let x = clientX + margin;
      let y = clientY + margin;

      if (x + cardWidth > vpW - margin) {
        x = clientX - cardWidth - margin;
      }
      if (y + cardHeight > vpH - margin) {
        y = clientY - cardHeight - margin;
      }
      if (x < margin) x = margin;
      if (y < margin) y = margin;

      return { x, y };
    },
    []
  );

  // Find real Work Order photographic proof / artwork
  const getWorkOrderImage = useCallback(
    (workOrderNo?: string, directImageUrl?: string): string | null => {
      if (directImageUrl && typeof directImageUrl === "string" && directImageUrl.trim().length > 0) {
        return directImageUrl.trim();
      }
      if (!workOrderNo) return null;
      const cleanNo = workOrderNo.trim().toLowerCase();
      const wo = (productionQueue || []).find((q) =>
        (q.id && q.id.trim().toLowerCase() === cleanNo) ||
        (q.docNo && q.docNo.trim().toLowerCase() === cleanNo) ||
        (cleanNo.includes((q.id || "").toLowerCase()) && (q.id || "").length > 3)
      );
      if (!wo) return null;
      if (wo.photoUrl && typeof wo.photoUrl === "string" && wo.photoUrl.trim().length > 0) {
        return wo.photoUrl.trim();
      }
      if (
        Array.isArray(wo.photoUrls) &&
        wo.photoUrls.length > 0 &&
        typeof wo.photoUrls[0] === "string" &&
        wo.photoUrls[0].trim().length > 0
      ) {
        return wo.photoUrls[0].trim();
      }
      if (Array.isArray(wo.attachments) && wo.attachments.length > 0) {
        const imgAtt = wo.attachments.find(
          (a: any) =>
            a &&
            a.url &&
            (a.fileType === "image" ||
              /\.(png|jpe?g|webp|gif|svg)$/i.test(a.url || a.fileName || ""))
        );
        if (imgAtt?.url) return imgAtt.url;
      }
      return null;
    },
    [productionQueue]
  );

  const [formData, setFormData] = useState({
    supplierId: "",
    orderType: "ctp_plates" as ToolingOrderRecord["orderType"],
    title: "",
    workOrderNo: "",
    quantity: 1,
    unit: "dona",
    amount: 0,
    currency: "UZS",
    deliveryDeadline: new Date().toISOString().split("T")[0],
    specDetails: "",
    notes: "",
    status: "Ordered" as ToolingOrderRecord["status"],
    fileUrl: "" as string | undefined,
    fileName: "" as string | undefined,
    imageUrl: "" as string | undefined,
    toolingSpec: {} as ToolingSpec,
    // The work order's tooling item this order is for; empty for a free order
    toolingItemId: "",
    toolingItem: undefined as WorkOrderToolingItem | undefined,
    isRemake: false,
    remakeReason: "",
  });

  // Load orders from API
  const fetchOrders = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/v1/production/tooling-orders");
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setOrders(json.data);
      }
    } catch (err) {
      console.error("Failed to load tooling orders:", err);
    } finally {
      setIsLoading(false);
      setOrdersLoaded(true);
    }
  }, []);

  // Buyurtmalarda kerak, lekin hali buyurtma berilmagan jihozlar (sidebar badge bilan bir xil hisob).
  // Computed on the server, so this screen never downloads every work order with its files.
  const [deficitRows, setDeficitRows] = useState<ToolingDeficitRow[]>([]);
  const fetchDeficits = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/production/tooling-orders?view=deficits");
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) setDeficitRows(json.data);
    } catch (err) {
      console.error("Failed to load tooling deficits:", err);
    }
  }, []);

  /** After a change: deficits again, and the work order list only if another screen keeps it. */
  const refreshAfterChange = useCallback(() => {
    void fetchOrders();
    void fetchDeficits();
    if (useWorkspaceStore.getState().productionQueueLoaded) void loadProductionQueue();
  }, [fetchOrders, fetchDeficits, loadProductionQueue]);

  useEffect(() => {
    fetchOrders();
    fetchDeficits();
    if (loadSuppliers) loadSuppliers();
  }, [fetchOrders, fetchDeficits, loadSuppliers]);

  // Filtered orders
  const activeOrders = useMemo(() => orders.filter((o) => !CLOSED_STATUSES.includes(o.status)), [orders]);
  const archivedOrders = useMemo(() => {
    const from = archivePeriodStart(archivePeriod);
    return orders
      .filter((o) => CLOSED_STATUSES.includes(o.status) && (!from || archiveDate(o) >= from))
      .sort((a, b) => archiveDate(b).localeCompare(archiveDate(a)));
  }, [orders, archivePeriod]);

  const filteredOrders = useMemo(() => {
    const base = viewMode === "archive" ? archivedOrders : activeOrders;
    return base.filter((o) => {
      if (selectedType !== "all" && o.orderType !== selectedType) return false;
      if (selectedStatus !== "all" && o.status !== selectedStatus) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesNo = o.orderNo?.toLowerCase().includes(query);
        const matchesWo = o.workOrderNo?.toLowerCase().includes(query);
        const matchesTitle = o.title?.toLowerCase().includes(query);
        const matchesSupp = o.supplierName?.toLowerCase().includes(query);
        if (!matchesNo && !matchesWo && !matchesTitle && !matchesSupp) return false;
      }
      return true;
    });
  }, [viewMode, activeOrders, archivedOrders, selectedType, selectedStatus, searchQuery]);

  // KPI calculations
  const stats = useMemo(() => {
    const todayStr = new Date().toISOString().split("T")[0];
    const waiting = (o: ToolingOrderRecord) => o.status === "Ordered" || o.status === "In_Production";
    const delivered = archivedOrders.filter((o) => o.status === "Delivered");
    const deliveryOf = (o: ToolingOrderRecord) =>
      o.deliveryMethod && o.deliveryMethod !== "included" ? o.deliveryCost || 0 : 0;

    return {
      activeCount: activeOrders.length,
      inTransitCount: activeOrders.filter(waiting).length,
      overdueCount: activeOrders.filter((o) => waiting(o) && o.deliveryDeadline && o.deliveryDeadline < todayStr).length,
      readyCount: activeOrders.filter((o) => o.status === "Ready").length,
      activeSum: activeOrders.reduce((sum, o) => sum + (o.amount || 0), 0),
      receivedCount: delivered.length,
      cancelledCount: archivedOrders.length - delivered.length,
      receivedSum: delivered.reduce((sum, o) => sum + (o.amount || 0), 0),
      deliverySum: delivered.reduce((sum, o) => sum + deliveryOf(o), 0),
      deficitCount: deficitRows.length,
    };
  }, [activeOrders, archivedOrders, deficitRows]);

  const switchView = (mode: "orders" | "archive" | "deficits") => {
    setViewMode(mode);
    setSelectedStatus("all");
    setGridSelection({ columns: CompactSelection.empty(), rows: CompactSelection.empty() });
  };

  // Columns definition
  const columns: GridColumn[] = useMemo(() => {
    return [
      { id: "orderNo", title: "PO №", width: 115, icon: GridColumnIcon.HeaderReference },
      { id: "image", title: "Rasm", width: 68, icon: GridColumnIcon.HeaderImage },
      { id: "workOrderNo", title: "Ish buyurtmasi №", width: 130, icon: GridColumnIcon.HeaderReference },
      { id: "orderType", title: "Jihoz turi", width: 155, icon: GridColumnIcon.HeaderSingleValue },
      { id: "title", title: "Jihoz / Buyurtma nomi", width: 260, icon: GridColumnIcon.HeaderString },
      { id: "supplierName", title: "Yetkazib beruvchi", width: 190, icon: GridColumnIcon.HeaderString },
      { id: "quantity", title: "Miqdor", width: 85, icon: GridColumnIcon.HeaderNumber },
      { id: "amount", title: "Summa", width: 130, icon: GridColumnIcon.HeaderNumber },
      { id: "orderDate", title: "Buyurtma sanasi", width: 110, icon: GridColumnIcon.HeaderDate },
      viewMode === "archive"
        ? { id: "receivedAt", title: "Qabul sanasi", width: 120, icon: GridColumnIcon.HeaderDate }
        : { id: "deliveryDeadline", title: "Yetkazish muddati", width: 120, icon: GridColumnIcon.HeaderDate },
      { id: "status", title: "Holati", width: 125, icon: GridColumnIcon.HeaderSingleValue },
      { id: "specDetails", title: "Texnik parametrlar", width: 230, icon: GridColumnIcon.HeaderString },
      { id: "notes", title: "Izoh", width: 180, icon: GridColumnIcon.HeaderString },
    ];
  }, [viewMode]);

  // Cell Content Provider
  const getCellContent = useCallback(
    ([col, row]: Item): GridCell => {
      const order = filteredOrders[row];
      if (!order) {
        return {
          kind: GridCellKind.Text,
          data: "",
          displayData: "",
          allowOverlay: false,
        };
      }

      const colDef = columns[col];
      const colId = colDef.id;

      if (colId === "orderNo") {
        return {
          kind: GridCellKind.Text,
          data: order.orderNo,
          displayData: order.orderNo,
          allowOverlay: false,
          themeOverride: {
            baseFontStyle: "bold 12px monospace",
          },
        };
      }

      if (colId === "image") {
        const img = getWorkOrderImage(order.workOrderNo, order.imageUrl);
        const data = img ? [img] : [];
        return {
          kind: GridCellKind.Image,
          data,
          displayData: img ? [previewSized(img, 96)] : [],
          allowOverlay: false,
          rounding: 4,
          contentAlign: "center",
        };
      }

      if (colId === "orderType") {
        const label = ORDER_TYPE_LABELS[order.orderType] || order.orderType;
        return {
          kind: GridCellKind.Text,
          data: label,
          displayData: label,
          allowOverlay: false,
        };
      }

      if (colId === "title") {
        return {
          kind: GridCellKind.Text,
          data: order.title || "",
          displayData: order.remakeReason ? `Qayta · ${order.title || ""}` : order.title || "",
          allowOverlay: false,
          themeOverride: {
            baseFontStyle: "500 12px sans-serif",
          },
        };
      }

      if (colId === "workOrderNo") {
        const wo = order.workOrderNo || "—";
        return {
          kind: GridCellKind.Text,
          data: wo,
          displayData: wo,
          allowOverlay: false,
          themeOverride: {
            baseFontStyle: wo !== "—" ? "bold 12px monospace" : "12px sans-serif",
            textDark: wo !== "—" ? (isDark ? "#60a5fa" : "#2563eb") : undefined,
          },
        };
      }

      if (colId === "supplierName") {
        return {
          kind: GridCellKind.Text,
          data: order.supplierName || "—",
          displayData: order.supplierName || "—",
          allowOverlay: false,
        };
      }

      if (colId === "quantity") {
        const qStr = `${order.quantity || 1} ${order.unit || "dona"}`;
        return {
          kind: GridCellKind.Text,
          data: qStr,
          displayData: qStr,
          allowOverlay: false,
          contentAlign: "right",
          themeOverride: {
            baseFontStyle: "12px monospace",
          },
        };
      }

      if (colId === "amount") {
        const delivery = order.deliveryMethod && order.deliveryMethod !== "included" ? order.deliveryCost || 0 : 0;
        const formatted =
          `${(order.amount || 0).toLocaleString("uz-UZ")} ${order.currency || "UZS"}` +
          (delivery > 0 ? ` + ${delivery.toLocaleString("uz-UZ")}` : "");
        return {
          kind: GridCellKind.Text,
          data: formatted,
          displayData: formatted,
          allowOverlay: false,
          contentAlign: "right",
          themeOverride: {
            baseFontStyle: "600 12px monospace",
          },
        };
      }

      if (colId === "orderDate") {
        return {
          kind: GridCellKind.Text,
          data: order.orderDate || "",
          displayData: order.orderDate || "",
          allowOverlay: false,
          contentAlign: "center",
          themeOverride: {
            baseFontStyle: "11px monospace",
          },
        };
      }

      if (colId === "receivedAt") {
        const d = order.receivedAt ? order.receivedAt.slice(0, 10) : "—";
        return {
          kind: GridCellKind.Text,
          data: d,
          displayData: d,
          allowOverlay: false,
          contentAlign: "center",
          themeOverride: { baseFontStyle: "11px monospace" },
        };
      }

      if (colId === "deliveryDeadline") {
        const dl = order.deliveryDeadline || "—";
        const todayStr = new Date().toISOString().split("T")[0];
        const isUrgent = dl === todayStr && (order.status === "Ordered" || order.status === "In_Production");
        return {
          kind: GridCellKind.Text,
          data: dl,
          displayData: dl,
          allowOverlay: false,
          contentAlign: "center",
          themeOverride: {
            baseFontStyle: "11px monospace",
            textDark: isUrgent ? (isDark ? "#f87171" : "#dc2626") : undefined,
          },
        };
      }

      if (colId === "status") {
        const label = ORDER_STATUS_LABELS[order.status] || order.status;
        let color = isDark ? "#a1a1aa" : "#71717a";
        if (order.status === "Ready" || order.status === "Delivered") {
          color = isDark ? "#4ade80" : "#15803d";
        } else if (order.status === "Ordered" || order.status === "In_Production") {
          color = isDark ? "#60a5fa" : "#2563eb";
        } else if (order.status === "Cancelled") {
          color = isDark ? "#f87171" : "#dc2626";
        }
        return {
          kind: GridCellKind.Text,
          data: label,
          displayData: label,
          allowOverlay: false,
          contentAlign: "center",
          themeOverride: {
            textDark: color,
            baseFontStyle: "bold 11px sans-serif",
          },
        };
      }

      if (colId === "specDetails") {
        return {
          kind: GridCellKind.Text,
          data: order.specDetails || "—",
          displayData: order.specDetails || "—",
          allowOverlay: false,
        };
      }

      if (colId === "notes") {
        return {
          kind: GridCellKind.Text,
          data: order.notes || "—",
          displayData: order.notes || "—",
          allowOverlay: false,
        };
      }

      return {
        kind: GridCellKind.Text,
        data: "",
        displayData: "",
        allowOverlay: false,
      };
    },
    [filteredOrders, columns, isDark, getWorkOrderImage]
  );

  // Selected row
  const selectedOrder = useMemo(() => {
    const rowIndex = gridSelection.current?.cell
      ? gridSelection.current.cell[1]
      : gridSelection.rows.toArray()[0] ?? -1;
    if (rowIndex < 0 || rowIndex >= filteredOrders.length) return null;
    return filteredOrders[rowIndex] || null;
  }, [gridSelection, filteredOrders]);

  // All checked rows (row markers) plus the focused row — candidates for receiving
  const receivableOrders = (() => {
    const idx = new Set<number>(gridSelection.rows.toArray());
    if (gridSelection.current?.cell) idx.add(gridSelection.current.cell[1]);
    return [...idx]
      .sort((a, b) => a - b)
      .map((i) => filteredOrders[i])
      .filter(
        (o): o is ToolingOrderRecord =>
          Boolean(o) && o.status !== "Cancelled" && o.status !== "Draft"
      );
  })();

  // Deficit Columns definition
  const deficitColumns: GridColumn[] = useMemo(() => {
    return [
      { id: "image", title: "Rasm", width: 68, icon: GridColumnIcon.HeaderImage },
      { id: "workOrderId", title: "Ish buyurtmasi №", width: 135, icon: GridColumnIcon.HeaderReference },
      { id: "customer", title: "Mijoz", width: 175, icon: GridColumnIcon.HeaderString },
      { id: "product", title: "Mahsulot", width: 220, icon: GridColumnIcon.HeaderString },
      { id: "orderType", title: "Jihoz toifasi", width: 155, icon: GridColumnIcon.HeaderSingleValue },
      { id: "neededTooling", title: "Talab qilingan jihoz", width: 250, icon: GridColumnIcon.HeaderString },
      { id: "specDetails", title: "Spetsifikatsiya / Format", width: 220, icon: GridColumnIcon.HeaderString },
      { id: "quantity", title: "Miqdor", width: 85, icon: GridColumnIcon.HeaderNumber },
      { id: "estimatedCost", title: "Taxminiy narx", width: 130, icon: GridColumnIcon.HeaderNumber },
      { id: "deadline", title: "Chop etish muddati", width: 125, icon: GridColumnIcon.HeaderDate },
      { id: "status", title: "Holat", width: 110, icon: GridColumnIcon.HeaderSingleValue },
    ];
  }, []);

  const filteredDeficitRows = useMemo(() => {
    return deficitRows.filter((d) => {
      if (selectedType !== "all" && d.toolingCategory !== selectedType) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesWo = d.workOrderId.toLowerCase().includes(query);
        const matchesCust = d.customer.toLowerCase().includes(query);
        const matchesProd = d.product.toLowerCase().includes(query);
        const matchesTool = d.neededTooling.toLowerCase().includes(query);
        if (!matchesWo && !matchesCust && !matchesProd && !matchesTool) return false;
      }
      return true;
    });
  }, [deficitRows, selectedType, searchQuery]);

  const selectedDeficit = useMemo(() => {
    const rowIndex = deficitGridSelection.current?.cell
      ? deficitGridSelection.current.cell[1]
      : deficitGridSelection.rows.toArray()[0] ?? -1;
    if (rowIndex < 0 || rowIndex >= filteredDeficitRows.length) return null;
    return filteredDeficitRows[rowIndex] || null;
  }, [deficitGridSelection, filteredDeficitRows]);

  const getDeficitCellContent = useCallback(
    ([col, row]: Item): GridCell => {
      const def = filteredDeficitRows[row];
      if (!def) {
        return {
          kind: GridCellKind.Text,
          data: "",
          displayData: "",
          allowOverlay: false,
        };
      }

      const colDef = deficitColumns[col];
      const colId = colDef.id;

      if (colId === "image") {
        const img = def.imageUrl || getWorkOrderImage(def.workOrderId);
        const data = img ? [img] : [];
        return {
          kind: GridCellKind.Image,
          data,
          displayData: img ? [previewSized(img, 96)] : [],
          allowOverlay: false,
          rounding: 4,
          contentAlign: "center",
        };
      }

      if (colId === "workOrderId") {
        return {
          kind: GridCellKind.Text,
          data: def.workOrderId,
          displayData: def.workOrderId,
          allowOverlay: false,
          themeOverride: {
            baseFontStyle: "bold 12px monospace",
            textDark: isDark ? "#60a5fa" : "#2563eb",
          },
        };
      }

      if (colId === "customer") {
        return {
          kind: GridCellKind.Text,
          data: def.customer,
          displayData: def.customer,
          allowOverlay: false,
        };
      }

      if (colId === "product") {
        return {
          kind: GridCellKind.Text,
          data: def.product,
          displayData: def.product,
          allowOverlay: false,
        };
      }

      if (colId === "orderType") {
        const label = ORDER_TYPE_LABELS[def.toolingCategory] || def.toolingCategory;
        return {
          kind: GridCellKind.Text,
          data: label,
          displayData: label,
          allowOverlay: false,
        };
      }

      if (colId === "neededTooling") {
        return {
          kind: GridCellKind.Text,
          data: def.neededTooling,
          displayData: def.neededTooling,
          allowOverlay: false,
          themeOverride: {
            baseFontStyle: "500 12px sans-serif",
          },
        };
      }

      if (colId === "specDetails") {
        return {
          kind: GridCellKind.Text,
          data: def.specDetails || "—",
          displayData: def.specDetails || "—",
          allowOverlay: false,
        };
      }

      if (colId === "quantity") {
        const qStr = `${def.quantity || 1} ${def.unit || "dona"}`;
        return {
          kind: GridCellKind.Text,
          data: qStr,
          displayData: qStr,
          allowOverlay: false,
          contentAlign: "right",
          themeOverride: {
            baseFontStyle: "12px monospace",
          },
        };
      }

      if (colId === "estimatedCost") {
        const formatted = def.estimatedCost
          ? `${def.estimatedCost.toLocaleString("uz-UZ")} ${def.currency || "UZS"}`
          : "—";
        return {
          kind: GridCellKind.Text,
          data: formatted,
          displayData: formatted,
          allowOverlay: false,
          contentAlign: "right",
          themeOverride: {
            baseFontStyle: "12px monospace",
          },
        };
      }

      if (colId === "deadline") {
        const dl = def.deadline || "—";
        const todayStr = new Date().toISOString().split("T")[0];
        const isUrgent = dl === todayStr;
        return {
          kind: GridCellKind.Text,
          data: dl,
          displayData: dl,
          allowOverlay: false,
          contentAlign: "center",
          themeOverride: {
            baseFontStyle: "11px monospace",
            textDark: isUrgent ? (isDark ? "#f87171" : "#dc2626") : undefined,
          },
        };
      }

      if (colId === "status") {
        return {
          kind: GridCellKind.Text,
          data: "Taqchillik",
          displayData: "Taqchillik",
          allowOverlay: false,
          contentAlign: "center",
          themeOverride: {
            textDark: isDark ? "#f87171" : "#dc2626",
            baseFontStyle: "bold 11px sans-serif",
          },
        };
      }

      return {
        kind: GridCellKind.Text,
        data: "",
        displayData: "",
        allowOverlay: false,
      };
    },
    [filteredDeficitRows, deficitColumns, isDark, getWorkOrderImage]
  );

  // Hover Callbacks for Magnified Image Preview
  const onItemHovered = useCallback(
    (args: GridMouseEventArgs) => {
      if (args.kind === "cell") {
        const [col, row] = args.location;
        const colDef = columns[col];
        if (colDef?.id === "image") {
          const order = filteredOrders[row];
          if (order) {
            const img = getWorkOrderImage(order.workOrderNo, order.imageUrl);
            if (img) {
              const { x, y } = getCursorCardPosition(
                mouseCoordsRef.current.x,
                mouseCoordsRef.current.y
              );
              setHoveredPreview({
                url: previewSized(img, 640),
                x,
                y,
                title: order.title,
                subtitle: order.workOrderNo ? `Ish buyurtmasi: ${order.workOrderNo}` : undefined,
              });
              return;
            }
          }
        }
      }
      setHoveredPreview(null);
    },
    [columns, filteredOrders, getWorkOrderImage, getCursorCardPosition]
  );

  const onDeficitItemHovered = useCallback(
    (args: GridMouseEventArgs) => {
      if (args.kind === "cell") {
        const [col, row] = args.location;
        const colDef = deficitColumns[col];
        if (colDef?.id === "image") {
          const def = filteredDeficitRows[row];
          if (def) {
            const img = def.imageUrl || getWorkOrderImage(def.workOrderId);
            if (img) {
              const { x, y } = getCursorCardPosition(
                mouseCoordsRef.current.x,
                mouseCoordsRef.current.y
              );
              setHoveredPreview({
                url: previewSized(img, 640),
                x,
                y,
                title: def.neededTooling,
                subtitle: `${def.workOrderId} • ${def.product}`,
              });
              return;
            }
          }
        }
      }
      setHoveredPreview(null);
    },
    [deficitColumns, filteredDeficitRows, getWorkOrderImage, getCursorCardPosition]
  );

  // Download attached CAD/PDF file
  const handleDownloadAttachment = (fileUrl?: string, fileName?: string) => {
    const name = fileName || `${formData.workOrderNo || "tooling"}_chizma.dxf`;
    if (fileUrl && (fileUrl.startsWith("http") || fileUrl.startsWith("data:"))) {
      const a = document.createElement("a");
      a.href = fileUrl;
      a.download = name;
      a.click();
      return;
    }
    const isPdf = name.toLowerCase().endsWith(".pdf");
    const content = isPdf
      ? `%PDF-1.4\n% PrintGoo ERP Tooling CAD Specification\n% Order: ${formData.workOrderNo || "WO"}\n% Tool: ${formData.title}\n% Specs: ${formData.specDetails || "N/A"}`
      : `0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n999\nPrintGoo ERP Die Tooling: ${formData.title}\n0\nENDSEC\n0\nEOF`;
    const blob = new Blob([content], { type: isPdf ? "application/pdf" : "application/dxf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Upload/replace CAD or image file
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isImg = file.type.startsWith("image/") || /\.(png|jpe?g|webp|svg)$/i.test(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      if (dataUrl) {
        setFormData((prev) => ({
          ...prev,
          fileUrl: dataUrl,
          fileName: file.name,
          imageUrl: isImg ? dataUrl : prev.imageUrl,
        }));
        setFileError(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // Open edit / create modal
  const handleOpenCreateModal = (preset?: Partial<typeof formData>) => {
    setFileError(false);
    setEditingOrder(null);
    setFormData({
      supplierId: suppliers[0]?.id || "",
      orderType: "ctp_plates",
      title: "",
      workOrderNo: "",
      quantity: 1,
      unit: "dona",
      amount: 0,
      currency: "UZS",
      deliveryDeadline: new Date().toISOString().split("T")[0],
      specDetails: "",
      notes: "",
      status: "Ordered",
      fileUrl: undefined,
      fileName: undefined,
      imageUrl: undefined,
      toolingSpec: {},
      toolingItemId: "",
      toolingItem: undefined,
      isRemake: false,
      remakeReason: "",
      ...preset,
    });
    setIsModalOpen(true);
  };

  /** An order for one work-order item: the item fixes what is ordered and its file. */
  const openForItem = (
    workOrderNo: string,
    item: WorkOrderToolingItem,
    opts: { deadline?: string; currency?: string; remake?: boolean } = {}
  ) =>
    handleOpenCreateModal({
      workOrderNo,
      toolingItemId: item.id,
      toolingItem: item,
      title: item.name,
      orderType: toolingOrderTypeOf(item),
      quantity: item.quantity || 1,
      unit: item.unit || "dona",
      amount: item.estimatedCost || 0,
      currency: item.currency || opts.currency || "UZS",
      specDetails: item.specDetails || "",
      // Die kind and sizes from the work order; the dialog still lets them be corrected
      toolingSpec: { ...(item.toolingSpec || {}) },
      deliveryDeadline: opts.deadline || new Date().toISOString().split("T")[0],
      fileUrl: item.fileUrl,
      fileName: item.fileName,
      imageUrl: item.imageUrl,
      isRemake: !!opts.remake,
    });

  /** The work order with its tooling items and files, fetched on demand (the list does not carry it). */
  const loadWorkOrder = async (workOrderNo?: string) => {
    if (!workOrderNo?.trim()) return undefined;
    const key = workOrderNo.trim().toLowerCase();
    const cached = useWorkspaceStore
      .getState()
      .productionQueue.find((w) => (w.id || w.docNo || "").trim().toLowerCase() === key);
    if (cached && !cached.listPartial) return cached;
    return (await useWorkspaceStore.getState().loadWorkOrderAsync(workOrderNo.trim())) || undefined;
  };

  const openForDeficit = async (def: ToolingDeficitRow) => {
    let item = def.item;
    if (def.listPartial) {
      const wo = await loadWorkOrder(def.workOrderId);
      const full = (wo?.toolingItems || []).find((t) => t.id === def.toolingItemId);
      if (full) item = full;
    }
    openForItem(def.workOrderId, item, { deadline: def.deadline, currency: def.currency });
  };

  /** The work order's current copy of a tooling item, for ordering it again. */
  const findWorkOrderItem = async (workOrderNo?: string, itemId?: string) => {
    if (!workOrderNo || !itemId) return undefined;
    const wo = await loadWorkOrder(workOrderNo);
    return (wo?.toolingItems || []).find((t) => t.id === itemId);
  };

  const openRemake = async (order: ToolingOrderRecord) => {
    const item = await findWorkOrderItem(order.workOrderNo, order.toolingItemId);
    if (!item || !order.workOrderNo) {
      addNotification({ title: "Jihoz topilmadi", description: order.orderNo, severity: "error" });
      return;
    }
    openForItem(order.workOrderNo, item, { currency: order.currency, remake: true });
  };

  // The work order card asks to order one of its items (or to order it again); each request opens once.
  const handledOrderRequestRef = useRef<string | null>(null);
  const orderRequest = activeTab?.documentData?.orderItem as
    | { nonce: string; workOrderNo: string; item: WorkOrderToolingItem; remake?: boolean }
    | undefined;
  useEffect(() => {
    if (!orderRequest || handledOrderRequestRef.current === orderRequest.nonce) return;
    handledOrderRequestRef.current = orderRequest.nonce;
    openForItem(orderRequest.workOrderNo, orderRequest.item, { remake: orderRequest.remake });
    // Only a new request opens the dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
  }, [orderRequest?.nonce]);

  const handleOpenEditModal = async (listed: ToolingOrderRecord) => {
    setFileError(false);
    let order = listed;
    if (listed.listPartial) {
      try {
        const res = await fetch(`/api/v1/production/tooling-orders?id=${encodeURIComponent(listed.id)}`);
        const json = await res.json();
        if (json.success && json.data?.[0]) order = json.data[0];
      } catch (err) {
        console.error("Failed to load tooling order:", err);
      }
    }
    const matchingQueueItem = await loadWorkOrder(order.workOrderNo);
    setEditingOrder(order);
    const matchingTool = findDeliveryTarget(matchingQueueItem?.toolingItems || [], order);
    const linkedTool = order.toolingItemId ? matchingTool : undefined;

    setFormData({
      supplierId: order.supplierId,
      orderType: order.orderType,
      title: order.title,
      workOrderNo: order.workOrderNo || "",
      quantity: order.quantity || 1,
      unit: order.unit || "dona",
      amount: order.amount || 0,
      currency: order.currency || "UZS",
      deliveryDeadline: order.deliveryDeadline || new Date().toISOString().split("T")[0],
      specDetails: order.specDetails || "",
      notes: order.notes || "",
      status: order.status,
      fileUrl: matchingTool?.fileUrl || order.fileUrl || undefined,
      fileName: matchingTool?.fileName || order.fileName || undefined,
      imageUrl: matchingTool?.imageUrl || undefined,
      toolingSpec: order.toolingSpec || {},
      toolingItemId: linkedTool ? order.toolingItemId || "" : "",
      toolingItem: linkedTool,
      isRemake: !!order.remakeReason,
      remakeReason: order.remakeReason || "",
    });
    setIsModalOpen(true);
  };

  // Submit order to API
  const handleSaveOrder = async (delivery?: Pick<ToolingReceipt, "deliveryMethod" | "deliveryCost">) => {
    if (!formData.supplierId || !formData.title.trim()) {
      addNotification({
        title: "To'ldirilmagan maydonlar",
        description: "Iltimos, ta'minotchi va jihoz nomini kiriting!",
        severity: "error",
      });
      return;
    }

    // Validation: tooling orders must have an attached file if placing an active order (status !== Draft)
    const isDraft = formData.status === "Draft";
    const hasFile = Boolean(formData.fileUrl || formData.fileName);
    if (!isDraft && !hasFile) {
      setFileError(true);
      addNotification({
        title: "Fayl biriktirilmagan",
        description: "Buyurtma berish uchun jihoz chizma fayli (PDF/DXF/AI) yuklanishi shart",
        severity: "error",
      });
      return;
    }

    if (formData.isRemake && !formData.remakeReason.trim()) {
      addNotification({ title: "Sabab kiritilmagan", description: "Qayta buyurtma sababini yozing", severity: "error" });
      return;
    }

    const specError = isDraft ? null : toolingSpecError(formData.orderType, formData.toolingSpec);
    if (specError) {
      addNotification({ title: "Qolip ma'lumoti to'liq emas", description: specError, severity: "error" });
      return;
    }

    // Becoming Delivered: ask how it arrived and what the delivery cost before saving
    if (formData.status === "Delivered" && editingOrder?.status !== "Delivered" && !delivery) {
      setReceiveSource("modal");
      setReceiveOrders([
        {
          ...(editingOrder || {}),
          ...formData,
          id: editingOrder?.id || "new",
          orderNo: editingOrder?.orderNo || "Yangi",
        } as ToolingOrderRecord,
      ]);
      return;
    }

    try {
      const { toolingItem, isRemake, ...orderFields } = formData;
      const itemWithFile =
        orderFields.toolingItemId && toolingItem
          ? { ...toolingItem, fileUrl: orderFields.fileUrl, fileName: orderFields.fileName }
          : undefined;
      const payload = {
        ...(editingOrder ? { id: editingOrder.id, orderNo: editingOrder.orderNo } : {}),
        ...orderFields,
        toolingItemId: orderFields.toolingItemId || undefined,
        remakeReason: isRemake ? orderFields.remakeReason.trim() : undefined,
        toolingItem: itemWithFile,
        ...(delivery || {}),
      };

      const res = await fetch("/api/v1/production/tooling-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (json.success) {
        addNotification({
          title: editingOrder ? "Buyurtma yangilandi" : "Yangi jihoz buyurtmasi yaratildi",
          description: `${formData.title} muvaffaqiyatli saqlandi`,
          severity: "success",
        });

        // The order's own item in the workspace store (a free order touches no item)
        if (formData.workOrderNo && itemWithFile) {
          const queue = useWorkspaceStore.getState().productionQueue;
          const woKey = formData.workOrderNo.trim().toLowerCase();
          const targetQ = queue.find(
            (q) => (q.id || q.docNo || "").trim().toLowerCase() === woKey
          );

          if (targetQ) {
            const currentTools: WorkOrderToolingItem[] =
              Array.isArray(targetQ.toolingItems) && targetQ.toolingItems.length > 0
                ? targetQ.toolingItems
                : getInitialToolingItems(targetQ as any, targetQ.id || targetQ.docNo || "");

            const chosenSupplier = suppliers.find((s) => s.id === formData.supplierId);
            const poNo = json.order?.orderNo || json.data?.orderNo || editingOrder?.orderNo;

            const patchItem = (t: WorkOrderToolingItem): WorkOrderToolingItem => ({
              ...t,
              supplierName: chosenSupplier?.name || t.supplierName,
              purchaseOrderNo: poNo || t.purchaseOrderNo,
              status:
                formData.status === "Ready" || formData.status === "Delivered"
                  ? "Ready"
                  : formData.status === "Draft"
                  ? "Draft"
                  : "Ordered",
              fileUrl: itemWithFile.fileUrl,
              fileName: itemWithFile.fileName,
              ...(delivery ? { deliveryMethod: delivery.deliveryMethod, deliveryCost: delivery.deliveryCost } : {}),
            });
            const hasStoredTools = Array.isArray(targetQ.toolingItems) && targetQ.toolingItems.length > 0;
            const updatedTools = currentTools.some((t) => t.id === itemWithFile.id)
              ? currentTools.map((t) => (t.id === itemWithFile.id ? patchItem(t) : t))
              : [
                  // A generated default item gets a new id each build: replace it by kind and name
                  ...currentTools.filter(
                    (t) => hasStoredTools || !(t.category === itemWithFile.category && t.name === itemWithFile.name)
                  ),
                  patchItem(itemWithFile),
                ];

            useWorkspaceStore.getState().upsertProductionQueueItem({
              id: targetQ.id,
              toolingItems: updatedTools,
            });

            // Sync any open Work Order tab
            const allTabs = useWorkspaceStore.getState().tabs;
            const openWoTab = allTabs.find(
              (t) =>
                t.id.toLowerCase() === woKey ||
                (t.documentData && (t.documentData.docNo?.toLowerCase() === woKey || t.documentData.id?.toLowerCase() === woKey))
            );
            if (openWoTab) {
              useWorkspaceStore.getState().updateTabData(openWoTab.id, {
                toolingItems: updatedTools,
              });
            }
          }

          if (formData.status === "Ready" || formData.status === "Delivered") {
            const woUpper = formData.workOrderNo.trim().toUpperCase();
            if (formData.orderType === "ctp_plates") {
              toggleReadinessCheck(woUpper, "platesReady", { forceStatus: "ready" });
            } else if (formData.orderType === "die_tooling" || formData.orderType === "cliche") {
              toggleReadinessCheck(woUpper, "toolingReady", { forceStatus: "ready" });
            }
          }
        }

        if (formData.status === "Delivered" && editingOrder?.status !== "Delivered") {
          announceRegisteredTooling(json.registeredTooling);
        }

        // A placed order (not a draft) goes to the supplier's Telegram group once, right away
        const saved = json.order as { id?: string; orderNo?: string; telegramSentAt?: string | null } | undefined;
        const wasPlaced = editingOrder ? editingOrder.status !== "Draft" : false;
        if (saved?.id && (formData.status === "Ordered" || formData.status === "In_Production") && !wasPlaced && !saved.telegramSentAt) {
          void handleSendToTelegram({ id: saved.id, orderNo: saved.orderNo || "" }, { auto: true });
        }

        setIsModalOpen(false);
        refreshAfterChange();
      } else {
        alert(json.error || "Xatolik yuz berdi");
      }
    } catch (err) {
      console.error("Save tooling order error:", err);
      alert("Buyurtmani saqlashda xatolik yuz berdi");
    }
  };

  /**
   * The server registers a delivered die/cliche in the tooling table (spec, file, photo, customer,
   * source PO). Here the local list is refreshed and the user is told where it went.
   */
  const announceRegisteredTooling = (registered?: { code?: string; location?: string | null } | null) => {
    if (!registered?.code) return;
    void useWorkspaceStore.getState().loadDiesToolingAsync();
    addNotification({
      title: "Qoliplar ro'yxatiga qo'shildi",
      description: registered.location ? registered.code : `${registered.code}: javon belgilanmagan`,
      severity: "info",
    });
  };

  // Quick Status Change (Ready / Delivered / etc.)
  const handleUpdateStatus = async (
    order: ToolingOrderRecord,
    newStatus: ToolingOrderRecord["status"],
    delivery?: Pick<ToolingReceipt, "deliveryMethod" | "deliveryCost">,
    opts?: { quiet?: boolean }
  ): Promise<boolean> => {
    try {
      // Send the full record: the upsert rewrites quantity/amount and the API requires the drawing file
      const res = await fetch("/api/v1/production/tooling-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...order,
          ...(delivery || {}),
          status: newStatus,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        addNotification({
          title: "Holat yangilanmadi",
          description: `${order.orderNo}: ${json.error || "xatolik"}`,
          severity: "error",
        });
        return false;
      }
      if (json.success) {
        if (!opts?.quiet) {
          addNotification({
            title: "Holat yangilandi",
            description: `${order.orderNo}: ${ORDER_STATUS_LABELS[newStatus]}`,
            severity: "info",
          });
        }

        // Bidirectional sync with Work Order toolingItems & readiness checks
        if (order.workOrderNo) {
          const woKey = order.workOrderNo.trim().toLowerCase();
          const queue = useWorkspaceStore.getState().productionQueue;
          const targetQ = queue.find(
            (q) => (q.id || q.docNo || "").trim().toLowerCase() === woKey
          );

          if (targetQ) {
            const currentTools: WorkOrderToolingItem[] =
              Array.isArray(targetQ.toolingItems) && targetQ.toolingItems.length > 0
                ? targetQ.toolingItems
                : getInitialToolingItems(targetQ as any, targetQ.id || targetQ.docNo || "");

            const nextToolStatus =
              newStatus === "Ready" || newStatus === "Delivered"
                ? "Ready"
                : newStatus === "Cancelled"
                ? "Draft"
                : "Ordered";

            // The order covers exactly one item: the one it was placed for (older orders: PO number, name, kind)
            const targetId = findDeliveryTarget(currentTools, order)?.id;

            // A cancelled order that was the item's only placed one takes the purchase fact with it
            const otherPlaced = orders.some(
              (o) =>
                o.id !== order.id &&
                !!targetId &&
                o.toolingItemId === targetId &&
                o.status !== "Draft" &&
                o.status !== "Cancelled"
            );
            const dropFact = newStatus === "Cancelled" && !otherPlaced;

            const updatedTools = currentTools.map((t) => {
              if (t.id !== targetId) return t;
              return {
                ...t,
                status: nextToolStatus,
                ...(delivery ? { deliveryMethod: delivery.deliveryMethod, deliveryCost: delivery.deliveryCost } : {}),
                ...(dropFact ? { actualCost: undefined } : {}),
              } as WorkOrderToolingItem;
            });

            useWorkspaceStore.getState().upsertProductionQueueItem({
              id: targetQ.id,
              toolingItems: updatedTools,
            });

            const allTabs = useWorkspaceStore.getState().tabs;
            const openWoTab = allTabs.find(
              (t) =>
                t.id.toLowerCase() === woKey ||
                (t.documentData && (t.documentData.docNo?.toLowerCase() === woKey || t.documentData.id?.toLowerCase() === woKey))
            );
            if (openWoTab) {
              useWorkspaceStore.getState().updateTabData(openWoTab.id, {
                toolingItems: updatedTools,
              });
            }
          }

          const woUpper = order.workOrderNo.trim().toUpperCase();
          if (newStatus === "Ready" || newStatus === "Delivered") {
            if (order.orderType === "ctp_plates") {
              toggleReadinessCheck(woUpper, "platesReady", { forceStatus: "ready" });
            } else if (order.orderType === "die_tooling" || order.orderType === "cliche") {
              toggleReadinessCheck(woUpper, "toolingReady", { forceStatus: "ready" });
            }
          }
        }

        if (newStatus === "Delivered" && order.status !== "Delivered") {
          announceRegisteredTooling(json.registeredTooling);
        }

        if (!opts?.quiet) refreshAfterChange();
      }
      return true;
    } catch (err) {
      console.error("Failed to update status:", err);
      return false;
    }
  };

  const handleReceive = async (receipts: ToolingReceipt[]) => {
    let ok = 0;
    for (const r of receipts) {
      if (await handleUpdateStatus(r.order, "Delivered", r, { quiet: true })) ok++;
    }
    const deliveryTotal = receipts.reduce((sum, r) => sum + r.deliveryCost, 0);
    const cur = receipts[0]?.order.currency || "UZS";
    addNotification({
      title: "Qabul qilindi",
      description:
        `${ok}/${receipts.length} ta buyurtma` +
        (deliveryTotal > 0 ? ` · dostavka ${deliveryTotal.toLocaleString("uz-UZ")} ${cur}` : ""),
      severity: ok === receipts.length ? "success" : "warning",
    });
    setGridSelection({ columns: CompactSelection.empty(), rows: CompactSelection.empty() });
    refreshAfterChange();
  };

  // Buyurtmani bazadan butunlay o'chirish
  const handleDeleteOrder = async (order: ToolingOrderRecord) => {
    const ok = await ask({
      title: `${order.orderNo} o'chirilsinmi?`,
      message: "Buyurtma bazadan butunlay o'chiriladi. Bu amalni qaytarib bo'lmaydi.",
      confirmLabel: "O'chirish",
      destructive: true,
    });
    if (ok === null) return;
    try {
      const res = await fetch(`/api/v1/production/tooling-orders/${order.id}`, { method: "DELETE" });
      const json = await res.json();
      if (json.success) {
        addNotification({
          title: "Buyurtma o'chirildi",
          description: order.orderNo,
          severity: "info",
        });
        if (editingOrder?.id === order.id) {
          setIsModalOpen(false);
          setEditingOrder(null);
        }
        fetchOrders();
      } else {
        addNotification({ title: "O'chirishda xatolik", description: json.error || order.orderNo, severity: "error" });
      }
    } catch (err) {
      console.error("Delete tooling order error:", err);
      addNotification({ title: "O'chirishda xatolik", description: order.orderNo, severity: "error" });
    }
  };

  // Telegram guruhga buyurtma (PO) yuborish
  const handleSendToTelegram = async (
    order: Pick<ToolingOrderRecord, "id" | "orderNo"> & { fileUrl?: string; fileName?: string },
    opts?: { auto?: boolean }
  ) => {
    try {
      // The server reads the drawing from the saved order / work order; only a file just picked in the modal is sent
      const res = await fetch(
        `/api/v1/production/tooling-orders/${encodeURIComponent(order.id)}/send-telegram`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(order.fileUrl ? { fileUrl: order.fileUrl, fileName: order.fileName } : {}),
        }
      );
      const json = await res.json();
      if (json.success) {
        addNotification({
          title: "Telegramga yuborildi",
          description: `${order.orderNo} ta'minotchi guruhiga jo'natildi.`,
          severity: "success",
        });
        if (json.mediaError) {
          addNotification({
            title: "Fayl yuborilmadi",
            description: `${order.orderNo}: ${json.mediaError}`,
            severity: "warning",
          });
        }
        fetchOrders();
      } else {
        addNotification({
          title: opts?.auto && json.noGroup ? "Telegram guruh ulanmagan" : "Yuborilmadi",
          description: json.error || "Guruhga yuborishda xatolik",
          severity: opts?.auto && json.noGroup ? "warning" : "error",
        });
      }
    } catch (err) {
      console.error("handleSendToTelegram error:", err);
      addNotification({
        title: "Xatolik",
        description: "Aloqa uzildi",
        severity: "error",
      });
    }
  };

  // Open linked Work Order
  const handleOpenWorkOrder = (woNo?: string) => {
    if (!woNo) return;
    openTab({
      id: woNo,
      title: `${woNo}: Buyurtma`,
      type: "work-order",
      module: "production",
    });
  };

  // Open linked Supplier
  const handleOpenSupplier = (suppId?: string) => {
    if (!suppId) return;
    const supp = suppliers.find((s) => s.id === suppId);
    openTab({
      id: suppId,
      title: `${supp?.code || suppId}: ${supp?.name || "Ta'minotchi"}`,
      type: "supplier",
      module: "crm",
    });
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-background">
      {askDialog}
      <ToolingReceiveDialog
        key={(receiveOrders || []).map((o) => o.id).join(",")}
        orders={receiveOrders}
        onOpenChange={(o) => !o && setReceiveOrders(null)}
        onConfirm={(receipts) =>
          receiveSource === "modal" && receipts[0] ? handleSaveOrder(receipts[0]) : handleReceive(receipts)
        }
      />
      {/* 1. Industrial KPI Metric Ribbon */}
      <div className="border-b border-border bg-card px-3 py-2 flex flex-wrap items-center gap-2 justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 font-semibold text-xs text-foreground">
            <Stamp className="size-4 text-primary" />
            <span>Qolip va CTP buyurtmalari</span>
          </div>

          <Separator orientation="vertical" className="h-4" />

          {/* Quick Tabs: Placed Orders vs Pending Deficits */}
          <div className="flex items-center gap-1 bg-muted p-0.5 rounded border border-border">
            <Button
              variant={viewMode === "orders" ? "default" : "ghost"}
              size="sm"
              className="h-6 px-2.5 text-xs rounded-sm gap-1.5"
              onClick={() => switchView("orders")}
            >
              <span>Buyurtmalar</span>
              <Badge variant="secondary" className="px-1 py-0 h-4 text-[10px] font-mono">
                {stats.activeCount}
              </Badge>
            </Button>
            <Button
              variant={viewMode === "archive" ? "default" : "ghost"}
              size="sm"
              className="h-6 px-2.5 text-xs rounded-sm gap-1.5"
              onClick={() => switchView("archive")}
            >
              <Archive className="size-3" />
              <span>Arxiv</span>
            </Button>
            <Button
              variant={viewMode === "deficits" ? "default" : "ghost"}
              size="sm"
              className="h-6 px-2.5 text-xs rounded-sm gap-1.5"
              onClick={() => switchView("deficits")}
            >
              <AlertTriangle className="size-3 text-amber-500" />
              <span>Ehtiyojlar</span>
              {stats.deficitCount > 0 && (
                <Badge variant="destructive" className="px-1 py-0 h-4 text-[10px] font-mono">
                  {stats.deficitCount}
                </Badge>
              )}
            </Button>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            className="h-7 text-xs gap-1.5 bg-primary text-primary-foreground font-medium"
            onClick={() => {
              if (viewMode === "deficits" && selectedDeficit) {
                openForDeficit(selectedDeficit);
              } else {
                handleOpenCreateModal();
              }
            }}
          >
            <Plus className="size-3.5" />
            <span>
              {viewMode === "deficits" && selectedDeficit
                ? `Buyurtma berish (${selectedDeficit.workOrderId})`
                : "Buyurtma berish"}
            </span>
          </Button>

          {isOrderList && selectedOrder && (selectedOrder.status === "Ordered" || selectedOrder.status === "In_Production") && (
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1.5 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10"
              onClick={() => handleUpdateStatus(selectedOrder, "Ready")}
            >
              <CheckCircle2 className="size-3.5" />
              <span>Tayyor deb belgilash</span>
            </Button>
          )}

          {isOrderList && receivableOrders.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1.5"
              onClick={() => {
                setReceiveSource("grid");
                setReceiveOrders(receivableOrders);
              }}
            >
              <Truck className="size-3.5" />
              <span>Qabul qilish{receivableOrders.length > 1 ? ` (${receivableOrders.length})` : ""}</span>
            </Button>
          )}

          {isOrderList && (
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1.5 px-2.5 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
              onClick={() => selectedOrder && handleDeleteOrder(selectedOrder)}
              disabled={!selectedOrder}
              title={selectedOrder ? selectedOrder.orderNo : undefined}
            >
              <Trash2 className="size-3.5" />
              <span>O'chirish</span>
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs gap-1 px-2.5"
            onClick={fetchOrders}
            disabled={isLoading}
          >
            <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            <span>Yangilash</span>
          </Button>
        </div>
      </div>

      {/* 2. Top Summary KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 px-3 py-1.5 bg-muted/30 border-b border-border text-xs shrink-0">
        {(viewMode === "archive"
          ? [
              { label: "Qabul qilingan", value: `${stats.receivedCount} dona`, tone: "text-emerald-600 dark:text-emerald-400" },
              { label: "Bekor qilingan", value: `${stats.cancelledCount} dona`, tone: "text-muted-foreground" },
              { label: "Summa", value: `${stats.receivedSum.toLocaleString("uz-UZ")} UZS`, tone: "text-foreground" },
              { label: "Dostavka", value: `${stats.deliverySum.toLocaleString("uz-UZ")} UZS`, tone: "text-foreground" },
              { label: "Davr", value: ARCHIVE_PERIOD_LABELS[archivePeriod], tone: "text-foreground" },
            ]
          : [
              { label: "Faol", value: `${stats.activeCount} dona`, tone: "text-foreground" },
              { label: "Yo'lda", value: `${stats.inTransitCount} dona`, tone: "text-blue-600 dark:text-blue-400" },
              { label: "Muddati o'tgan", value: `${stats.overdueCount} dona`, tone: stats.overdueCount > 0 ? "text-destructive" : "text-foreground" },
              { label: "Tayyor", value: `${stats.readyCount} dona`, tone: "text-emerald-600 dark:text-emerald-400" },
              { label: "Summa", value: `${stats.activeSum.toLocaleString("uz-UZ")} UZS`, tone: "text-foreground" },
            ]
        ).map((k) => (
          <div key={k.label} className="flex items-center justify-between gap-2 border border-border bg-card px-2.5 py-1.5 rounded min-w-0">
            <span className="text-muted-foreground truncate">{k.label}</span>
            <span className={cn("font-mono font-semibold whitespace-nowrap", k.tone)}>{k.value}</span>
          </div>
        ))}
      </div>

      {/* 3. Filter Toolbar */}
      <div className="border-b border-border bg-card px-3 py-1.5 flex flex-wrap items-center gap-2 justify-between shrink-0">
        <div className="flex items-center gap-2 flex-1 max-w-sm">
          <div className="relative w-full">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              placeholder={
                isOrderList
                  ? "PO raqam, WO №, jihoz yoki ta'minotchi..."
                  : "WO №, mijoz, mahsulot yoki jihoz..."
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-7 pl-8 pr-3 text-xs w-full bg-background"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Select value={selectedType} onValueChange={(val) => setSelectedType(val || "all")}>
            <SelectTrigger className="h-7 w-[160px] text-xs">
              <SelectValue placeholder="Jihoz toifasi" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Barcha toifalar</SelectItem>
              <SelectItem value="ctp_plates">CTP Metall Forma</SelectItem>
              <SelectItem value="die_tooling">Kesish Shtansformasi</SelectItem>
              <SelectItem value="cliche">Folga & Klishe</SelectItem>
              <SelectItem value="outsourcing">Autsorsing</SelectItem>
            </SelectContent>
          </Select>

          {viewMode === "archive" && (
            <Select value={archivePeriod} onValueChange={(val) => setArchivePeriod((val as ArchivePeriod) || "30d")}>
              <SelectTrigger className="h-7 w-[120px] text-xs">
                <SelectValue>{(val) => ARCHIVE_PERIOD_LABELS[(val as ArchivePeriod) || "30d"]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(ARCHIVE_PERIOD_LABELS) as ArchivePeriod[]).map((p) => (
                  <SelectItem key={p} value={p} className="text-xs">
                    {ARCHIVE_PERIOD_LABELS[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {isOrderList && (
            <Select value={selectedStatus} onValueChange={(val) => setSelectedStatus(val || "all")}>
              <SelectTrigger className="h-7 w-[150px] text-xs">
                <SelectValue placeholder="Holati" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Barcha holatlar</SelectItem>
                {viewMode === "archive" ? (
                  <>
                    <SelectItem value="Delivered">Yetkazildi</SelectItem>
                    <SelectItem value="Cancelled">Bekor qilindi</SelectItem>
                  </>
                ) : (
                  <>
                    <SelectItem value="Draft">Qoralama</SelectItem>
                    <SelectItem value="Ordered">Buyurtma berildi</SelectItem>
                    <SelectItem value="In_Production">Ishlab chiqarilmoqda</SelectItem>
                    <SelectItem value="Ready">Tayyor</SelectItem>
                  </>
                )}
              </SelectContent>
            </Select>
          )}

          {(selectedType !== "all" || (isOrderList && selectedStatus !== "all") || searchQuery) && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs text-muted-foreground"
              onClick={() => {
                setSelectedType("all");
                setSelectedStatus("all");
                setSearchQuery("");
              }}
            >
              Filtrni tozalash
            </Button>
          )}
        </div>
      </div>

      {/* 4. Main Data Area (100% Glide Data Grid for Both Modes) */}
      <div className="flex-1 overflow-hidden relative">
        {isOrderList ? (
          <ContextMenu>
            <ContextMenuTrigger className="w-full h-full block">
              <GridEditor
                width="100%"
                height="100%"
                rows={filteredOrders.length}
                columns={columns}
                getCellContent={getCellContent}
                gridSelection={gridSelection}
                onGridSelectionChange={setGridSelection}
                onItemHovered={onItemHovered}
                onCellContextMenu={(cell) => {
                  const [, row] = cell;
                  if (row >= 0 && row < filteredOrders.length) {
                    setGridSelection({
                      columns: CompactSelection.empty(),
                      rows: CompactSelection.fromSingleSelection(row),
                      current: {
                        cell,
                        range: { x: cell[0], y: row, width: 1, height: 1 },
                        rangeStack: [],
                      },
                    });
                  }
                }}
                rowMarkers="both"
                rowSelectionMode="multi"
                rowHeight={32}
                headerHeight={30}
                freezeColumns={2}
                theme={isDark ? GLIDE_DARK_THEME : GLIDE_LIGHT_THEME}
                onCellActivated={([col, row]) => {
                  const colDef = columns[col];
                  const order = filteredOrders[row];
                  if (!order) return;
                  if (colDef?.id === "image") {
                    const img = getWorkOrderImage(order.workOrderNo, order.imageUrl);
                    if (img) {
                      setPreviewImage(img);
                      return;
                    }
                  }
                  handleOpenEditModal(order);
                }}
              />
            </ContextMenuTrigger>

            <ContextMenuContent className="w-56 text-xs">
              <ContextMenuItem
                onClick={() => selectedOrder && handleOpenEditModal(selectedOrder)}
                disabled={!selectedOrder}
              >
                <FileText className="size-3.5 mr-2" />
                <span>Buyurtmani ko&apos;rish (F12)</span>
              </ContextMenuItem>

              {selectedOrder?.toolingItemId && selectedOrder.status !== "Cancelled" && (
                <ContextMenuItem onClick={() => openRemake(selectedOrder)}>
                  <RotateCcw className="size-3.5 mr-2" />
                  <span>Qayta buyurtma</span>
                </ContextMenuItem>
              )}

              {selectedOrder?.workOrderNo && (
                <ContextMenuItem onClick={() => handleOpenWorkOrder(selectedOrder.workOrderNo)}>
                  <ExternalLink className="size-3.5 mr-2" />
                  <span>Ish buyurtmasini ochish ({selectedOrder.workOrderNo})</span>
                </ContextMenuItem>
              )}

              {selectedOrder?.supplierId && (
                <ContextMenuItem onClick={() => handleOpenSupplier(selectedOrder.supplierId)}>
                  <Building2 className="size-3.5 mr-2" />
                  <span>Ta&apos;minotchi kartochkasini ochish</span>
                </ContextMenuItem>
              )}

              <ContextMenuSeparator />

              <ContextMenuItem
                onClick={() => selectedOrder && handleSendToTelegram({ id: selectedOrder.id, orderNo: selectedOrder.orderNo })}
                disabled={!selectedOrder}
                className="gap-2 text-blue-600 dark:text-blue-400 font-medium"
              >
                <Send className="size-3.5 mr-2 text-blue-500" />
                <span>Telegram guruhga yuborish (PO)</span>
              </ContextMenuItem>

              <ContextMenuSeparator />

              <ContextMenuItem
                onClick={() => selectedOrder && handleUpdateStatus(selectedOrder, "In_Production")}
                disabled={!selectedOrder || selectedOrder.status === "In_Production"}
              >
                <Clock className="size-3.5 mr-2 text-blue-500" />
                <span>Ishlab chiqarilmoqda deb belgilash</span>
              </ContextMenuItem>

              <ContextMenuItem
                onClick={() => selectedOrder && handleUpdateStatus(selectedOrder, "Ready")}
                disabled={!selectedOrder || selectedOrder.status === "Ready"}
              >
                <CheckCircle2 className="size-3.5 mr-2 text-emerald-500" />
                <span>Tayyor deb belgilash</span>
              </ContextMenuItem>

              <ContextMenuItem
                onClick={() => {
                  if (receivableOrders.length === 0) return;
                  setReceiveSource("grid");
                  setReceiveOrders(receivableOrders);
                }}
                disabled={receivableOrders.length === 0}
              >
                <Truck className="size-3.5 mr-2 text-emerald-600" />
                <span>Yetkazildi deb qabul qilish</span>
              </ContextMenuItem>

              <ContextMenuSeparator />

              <ContextMenuItem
                onClick={() => selectedOrder && handleUpdateStatus(selectedOrder, "Cancelled")}
                disabled={!selectedOrder || selectedOrder.status === "Cancelled"}
                className="text-destructive focus:text-destructive"
              >
                <AlertTriangle className="size-3.5 mr-2" />
                <span>Bekor qilish (Cancelled)</span>
              </ContextMenuItem>

              <ContextMenuItem
                onClick={() => selectedOrder && handleDeleteOrder(selectedOrder)}
                disabled={!selectedOrder}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="size-3.5 mr-2" />
                <span>O&apos;chirish</span>
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        ) : (
          /* Deficits View: Glide Data Grid */
          <ContextMenu>
            <ContextMenuTrigger className="w-full h-full block">
              <GridEditor
                width="100%"
                height="100%"
                rows={filteredDeficitRows.length}
                columns={deficitColumns}
                getCellContent={getDeficitCellContent}
                gridSelection={deficitGridSelection}
                onGridSelectionChange={setDeficitGridSelection}
                onItemHovered={onDeficitItemHovered}
                onCellContextMenu={(cell) => {
                  const [, row] = cell;
                  if (row >= 0 && row < filteredDeficitRows.length) {
                    setDeficitGridSelection({
                      columns: CompactSelection.empty(),
                      rows: CompactSelection.fromSingleSelection(row),
                      current: {
                        cell,
                        range: { x: cell[0], y: row, width: 1, height: 1 },
                        rangeStack: [],
                      },
                    });
                  }
                }}
                rowMarkers="both"
                rowHeight={32}
                headerHeight={30}
                freezeColumns={1}
                theme={isDark ? GLIDE_DARK_THEME : GLIDE_LIGHT_THEME}
                onCellActivated={([col, row]) => {
                  const colDef = deficitColumns[col];
                  const def = filteredDeficitRows[row];
                  if (!def) return;
                  if (colDef?.id === "image") {
                    const img = def.imageUrl || getWorkOrderImage(def.workOrderId);
                    if (img) {
                      setPreviewImage(img);
                      return;
                    }
                  }
                  openForDeficit(def);
                }}
              />
            </ContextMenuTrigger>

            <ContextMenuContent className="w-56 text-xs">
              <ContextMenuItem
                onClick={() => {
                  if (selectedDeficit) {
                    openForDeficit(selectedDeficit);
                  }
                }}
                disabled={!selectedDeficit}
              >
                <Plus className="size-3.5 mr-2 text-primary" />
                <span>Ta&apos;minotchiga buyurtma berish (F12)</span>
              </ContextMenuItem>

              {selectedDeficit?.workOrderId && (
                <ContextMenuItem onClick={() => handleOpenWorkOrder(selectedDeficit.workOrderId)}>
                  <ExternalLink className="size-3.5 mr-2" />
                  <span>Ish buyurtmasini ochish ({selectedDeficit.workOrderId})</span>
                </ContextMenuItem>
              )}
            </ContextMenuContent>
          </ContextMenu>
        )}

        {/* Floating Magnified Artwork / Photo Preview (High-Density) */}
        {hoveredPreview && (
          <div
            style={{ left: `${hoveredPreview.x}px`, top: `${hoveredPreview.y}px` }}
            className="fixed z-50 pointer-events-none rounded-md bg-popover/95 backdrop-blur-xs border border-border shadow-2xl p-2 animate-in fade-in-0 zoom-in-95 duration-75 max-w-[340px] max-h-[360px] flex flex-col gap-1.5 overflow-hidden"
          >
            <img
              src={hoveredPreview.url}
              alt="Ish buyurtmasi eskizi"
              className="max-w-[320px] max-h-[280px] w-auto h-auto object-contain rounded border border-border/40 bg-background select-none"
            />
            {hoveredPreview.title && (
              <div className="text-[11px] font-semibold text-foreground truncate max-w-[320px]">
                {hoveredPreview.title}
              </div>
            )}
            {hoveredPreview.subtitle && (
              <div className="text-[10px] text-muted-foreground truncate max-w-[320px]">
                {hoveredPreview.subtitle}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 5. Create / Edit Tooling Order Modal */}
      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          setIsModalOpen(open);
          if (!open) setFileError(false);
        }}
      >
        <DialogContent className="sm:max-w-[520px] w-full p-4 gap-2.5 max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
          <DialogHeader className="p-0 shrink-0">
            <div className="flex items-center justify-between pr-8">
              <DialogTitle className="text-xs font-semibold flex items-center gap-2">
                <Stamp className="size-3.5 text-primary" />
                <span>{editingOrder ? "Buyurtmani tahrirlash" : formData.isRemake ? "Qayta buyurtma" : "Jihoz / CTP buyurtmasi"}</span>
                {formData.workOrderNo && (
                  <span className="font-mono text-[10px] font-bold text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded">
                    {formData.workOrderNo}
                  </span>
                )}
              </DialogTitle>
            </div>

            {/* Quick Status Pill Actions when editing order */}
            {editingOrder && (
              <div className="flex items-center gap-1.5 pt-1.5">
                {(["Ordered", "In_Production", "Ready", "Delivered"] as const).map((st) => (
                  <Button
                    key={st}
                    type="button"
                    size="sm"
                    variant={formData.status === st ? "default" : "outline"}
                    className={cn(
                      "h-6 px-2 text-[10px] font-medium transition-all",
                      formData.status === st && st === "Ready" && "bg-emerald-600 hover:bg-emerald-700 text-white",
                      formData.status === st && st === "In_Production" && "bg-blue-600 hover:bg-blue-700 text-white",
                      formData.status === st && st === "Delivered" && "bg-purple-600 hover:bg-purple-700 text-white"
                    )}
                    onClick={() => setFormData({ ...formData, status: st })}
                  >
                    {ORDER_STATUS_LABELS[st] || st}
                  </Button>
                ))}
              </div>
            )}
          </DialogHeader>

          <div className="space-y-2 text-xs w-full min-w-0 flex-1 overflow-y-auto pr-1">
            {/* The item being ordered (locked) and its file; a free order fills the form below instead */}
            {formData.toolingItemId ? (
              <div className="rounded border border-border/80 bg-muted/30 p-2 space-y-1.5 w-full min-w-0 overflow-hidden">
                {/* Line 1: Type badge, Title, Quantity */}
                <div className="flex items-center justify-between gap-2 w-full min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                    <Badge variant="secondary" className="text-[10px] h-4 px-1 font-normal shrink-0">
                      {formData.title.toLowerCase().includes("flexo") || formData.specDetails?.toLowerCase().includes("digital plate")
                        ? "Flexo Polimer Forma"
                        : ORDER_TYPE_LABELS[formData.orderType] || formData.orderType}
                    </Badge>
                    {formData.toolingItem?.side && (
                      <Badge variant="outline" className="text-[10px] h-4 px-1 font-medium shrink-0">
                        {SIDE_LABELS[formData.toolingItem.side]}
                      </Badge>
                    )}
                    {formData.toolingItem?.phase === "sample" && (
                      <Badge variant="outline" className="text-[10px] h-4 px-1 font-medium shrink-0">
                        Namuna
                      </Badge>
                    )}
                    <span className="font-medium text-foreground truncate min-w-0 flex-1">{formData.title}</span>
                  </div>
                  <span className="font-mono font-bold text-foreground shrink-0 text-xs whitespace-nowrap">
                    {formData.quantity} {formData.unit}
                  </span>
                </div>

                {/* Line 2: Specs & Attached File Pill */}
                <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-border/40 w-full min-w-0">
                  <span className="text-[10px] text-muted-foreground truncate min-w-0 flex-1">
                    {formData.specDetails || "Format: Standart"}
                  </span>

                  {/* Attached File Action / Pill */}
                  <div className="flex items-center gap-1 shrink-0 whitespace-nowrap">
                    {(() => {
                      const effImg = formData.imageUrl || getWorkOrderImage(formData.workOrderNo);
                      return effImg ? (
                        <button
                          type="button"
                          onClick={() => setPreviewImage(effImg)}
                          className="size-5 rounded border border-border overflow-hidden bg-background shrink-0 cursor-pointer hover:ring-1 hover:ring-primary"
                          title="Ish buyurtmasi rasmini ko'rish"
                        >
                          <img src={effImg} alt="Foto" className="size-full object-cover" />
                        </button>
                      ) : null;
                    })()}

                    {formData.fileName ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDownloadAttachment(formData.fileUrl, formData.fileName)}
                          className="h-5 px-1.5 flex items-center gap-1 rounded bg-background border border-border hover:bg-muted text-[10px] font-mono text-primary cursor-pointer hover:border-primary/50 transition-colors shrink-0"
                          title={`${formData.fileName} faylini yuklab olish`}
                        >
                          <FileText className="size-3 text-primary shrink-0" />
                          <span className="max-w-[120px] truncate">{formData.fileName}</span>
                          <Download className="size-2.5 text-muted-foreground shrink-0" />
                        </button>
                        <label
                          className="size-5 flex items-center justify-center rounded border border-border bg-background hover:bg-muted text-muted-foreground cursor-pointer shrink-0"
                          title="Faylni almashtirish"
                        >
                          <Upload className="size-2.5" />
                          <input
                            type="file"
                            accept=".dxf,.dwg,.pdf,.ai,.eps,.png,.jpg,.jpeg,.svg"
                            className="hidden"
                            onChange={handleFileUpload}
                          />
                        </label>
                      </div>
                    ) : (
                      <label
                        className={cn(
                          "h-5 px-1.5 flex items-center gap-1 rounded border border-dashed text-[10px] cursor-pointer shrink-0 whitespace-nowrap transition-colors",
                          fileError
                            ? "border-destructive text-destructive bg-destructive/10 ring-1 ring-destructive/40 font-medium"
                            : "border-border hover:bg-muted text-muted-foreground"
                        )}
                      >
                        <Upload className="size-2.5" />
                        <span>Chizma (CAD/PDF)</span>
                        <input
                          type="file"
                          accept=".dxf,.dwg,.pdf,.ai,.eps,.png,.jpg,.jpeg,.svg"
                          className="hidden"
                          onChange={handleFileUpload}
                        />
                      </label>
                    )}
                  </div>
                </div>

                {fileError && !formData.fileName && (
                  <div className="flex items-center gap-1 text-[10px] text-destructive font-medium pt-1 border-t border-destructive/20">
                    <AlertTriangle className="size-3 shrink-0" />
                    <span>Buyurtma berish uchun jihoz chizma fayli (PDF/DXF/AI) biriktirilishi shart</span>
                  </div>
                )}
              </div>
            ) : (
              /* Fallback for manual free order without a work order */
              <div
                className={cn(
                  "rounded border p-2 space-y-1.5 w-full min-w-0 transition-colors",
                  fileError && !formData.fileName
                    ? "border-destructive/60 bg-destructive/5"
                    : "border-border/80 bg-muted/20"
                )}
              >
                <div className="grid grid-cols-2 gap-1.5 w-full min-w-0">
                  <div className="space-y-0.5 min-w-0">
                    <label className="text-[10px] font-medium text-muted-foreground">Ish buyurtmasi №</label>
                    <Input
                      value={formData.workOrderNo}
                      onChange={(e) => setFormData({ ...formData, workOrderNo: e.target.value })}
                      placeholder="WO-..."
                      className="h-6 text-xs font-mono w-full min-w-0"
                    />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <label className="text-[10px] font-medium text-muted-foreground">Jihoz toifasi</label>
                    <Select
                      value={formData.orderType}
                      onValueChange={(val: any) =>
                        setFormData({
                          ...formData,
                          orderType: val || "ctp_plates",
                          toolingSpec: { ...formData.toolingSpec, dieType: undefined, cylinderTeeth: null },
                        })
                      }
                    >
                      <SelectTrigger className="h-6 text-xs w-full min-w-0">
                        <SelectValue placeholder="Toifa" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ctp_plates">CTP Metall Forma</SelectItem>
                        <SelectItem value="die_tooling">Kesish Shtansformasi</SelectItem>
                        <SelectItem value="cliche">Folga / Klishe</SelectItem>
                        <SelectItem value="outsourcing">Autsorsing</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-0.5 min-w-0">
                  <label className="text-[10px] font-medium text-muted-foreground">Jihoz nomi</label>
                  <Input
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className="h-6 text-xs w-full min-w-0"
                  />
                </div>

                <div className="grid grid-cols-2 gap-1.5 w-full min-w-0">
                  <div className="space-y-0.5 min-w-0">
                    <label className="text-[10px] font-medium text-muted-foreground">Miqdori</label>
                    <Input
                      type="number"
                      value={formData.quantity}
                      onChange={(e) => setFormData({ ...formData, quantity: Number(e.target.value) || 1 })}
                      className="h-6 text-xs font-mono w-full min-w-0"
                    />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <label className="text-[10px] font-medium text-muted-foreground">Birlik</label>
                    <Input
                      value={formData.unit}
                      onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                      className="h-6 text-xs w-full min-w-0"
                    />
                  </div>
                </div>

                {/* File Attachment for Manual Orders */}
                <div className="pt-1 border-t border-border/40 flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "text-[10px]",
                      fileError && !formData.fileName ? "text-destructive font-medium" : "text-muted-foreground"
                    )}
                  >
                    Jihoz chizma fayli (PDF/DXF):
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {formData.fileName ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDownloadAttachment(formData.fileUrl, formData.fileName)}
                          className="h-5 px-1.5 flex items-center gap-1 rounded bg-background border border-border hover:bg-muted text-[10px] font-mono text-primary cursor-pointer hover:border-primary/50 transition-colors shrink-0"
                          title={`${formData.fileName} faylini yuklab olish`}
                        >
                          <FileText className="size-3 text-primary shrink-0" />
                          <span className="max-w-[120px] truncate">{formData.fileName}</span>
                          <Download className="size-2.5 text-muted-foreground shrink-0" />
                        </button>
                        <label
                          className="size-5 flex items-center justify-center rounded border border-border bg-background hover:bg-muted text-muted-foreground cursor-pointer shrink-0"
                          title="Faylni almashtirish"
                        >
                          <Upload className="size-2.5" />
                          <input
                            type="file"
                            accept=".dxf,.dwg,.pdf,.ai,.eps,.png,.jpg,.jpeg,.svg"
                            className="hidden"
                            onChange={handleFileUpload}
                          />
                        </label>
                      </div>
                    ) : (
                      <label
                        className={cn(
                          "h-5 px-1.5 flex items-center gap-1 rounded border border-dashed text-[10px] cursor-pointer shrink-0 whitespace-nowrap transition-colors",
                          fileError
                            ? "border-destructive text-destructive bg-destructive/10 ring-1 ring-destructive/40 font-medium"
                            : "border-border hover:bg-muted text-muted-foreground"
                        )}
                      >
                        <Upload className="size-2.5" />
                        <span>Chizma yuklash</span>
                        <input
                          type="file"
                          accept=".dxf,.dwg,.pdf,.ai,.eps,.png,.jpg,.jpeg,.svg"
                          className="hidden"
                          onChange={handleFileUpload}
                        />
                      </label>
                    )}
                  </div>
                </div>
                {fileError && !formData.fileName && (
                  <div className="flex items-center gap-1 text-[10px] text-destructive font-medium pt-0.5">
                    <AlertTriangle className="size-3 shrink-0" />
                    <span>Buyurtma berish uchun jihoz chizma fayli (PDF/DXF/AI) biriktirilishi shart</span>
                  </div>
                )}
              </div>
            )}

            {formData.isRemake && (
              <div className="space-y-0.5 w-full min-w-0">
                <label className="text-[11px] font-medium text-foreground">
                  Qayta buyurtma sababi <span className="text-destructive">*</span>
                </label>
                <Input
                  value={formData.remakeReason}
                  onChange={(e) => setFormData({ ...formData, remakeReason: e.target.value })}
                  placeholder="Singan, yaroqsiz, maket o'zgardi..."
                  className="h-7 text-xs w-full min-w-0"
                />
              </div>
            )}

            {/* Active Form Fields */}
            <div className="space-y-2 pt-0.5 w-full min-w-0">
              {/* Supplier Select */}
              <div className="space-y-0.5 w-full min-w-0">
                <label className="text-[11px] font-medium text-foreground">
                  Yetkazib beruvchi kontragent <span className="text-destructive">*</span>
                </label>
                <Select
                  value={formData.supplierId}
                  onValueChange={(val) => setFormData({ ...formData, supplierId: val || "" })}
                >
                  <SelectTrigger className="h-7 text-xs w-full min-w-0 overflow-hidden">
                    <SelectValue placeholder="Ta'minotchini tanlang" />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliers.map((s) => (
                      <SelectItem key={s.id} value={s.id} className="text-xs">
                        {s.name} ({s.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Qolip parametrlari: yetkazilganda qoliplar ro'yxatiga shu qiymatlar bilan tushadi */}
              {isDieOrCliche(formData.orderType) && (() => {
                const orderType = formData.orderType;
                const spec = formData.toolingSpec;
                const setSpec = (patch: Partial<ToolingSpec>) =>
                  setFormData((prev) => ({ ...prev, toolingSpec: { ...prev.toolingSpec, ...patch } }));
                const isRotary = ROTARY_KINDS.has(spec.dieType || "");
                const isCliche = orderType === "cliche";
                const numInput = (key: keyof ToolingSpec, label: string, placeholder?: string) => (
                  <div className="space-y-0.5 min-w-0">
                    <label className="text-[11px] font-medium text-foreground">{label}</label>
                    <Input
                      type="number"
                      min={0}
                      value={(spec[key] as number | null | undefined) ?? ""}
                      onChange={(e) => setSpec({ [key]: e.target.value === "" ? null : Number(e.target.value) })}
                      placeholder={placeholder}
                      className="h-7 text-xs font-mono w-full min-w-0"
                    />
                  </div>
                );
                return (
                  <div className="space-y-1.5 w-full min-w-0 rounded border border-border p-2">
                    <div className="space-y-0.5 min-w-0">
                      <label className="text-[11px] font-medium text-foreground">
                        Qolip turi <span className="text-destructive">*</span>
                      </label>
                      <div className={cn("grid gap-1", isCliche ? "grid-cols-2" : "grid-cols-3")}>
                        {DIE_KIND_OPTIONS[orderType].map((kind) => (
                          <button
                            key={kind.value}
                            type="button"
                            aria-pressed={spec.dieType === kind.value}
                            onClick={() =>
                              setSpec({
                                dieType: kind.value,
                                ...(ROTARY_KINDS.has(kind.value) ? {} : { cylinderTeeth: null }),
                              })
                            }
                            className={cn(
                              "h-7 px-1.5 rounded border text-xs font-medium transition-colors",
                              spec.dieType === kind.value
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-border bg-card hover:bg-muted"
                            )}
                          >
                            {kind.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className={cn("grid gap-1.5", isCliche ? "grid-cols-2" : "grid-cols-4")}>
                      {numInput("widthMm", "Eni, mm *", "50")}
                      {numInput("heightMm", "Bo'yi, mm *", "90")}
                      {!isCliche && numInput("acrossCount", "Ko'ndalang", "1")}
                      {!isCliche && numInput("aroundCount", "Bo'ylama", "1")}
                    </div>
                    {isRotary && (
                      <div className="grid grid-cols-2 gap-1.5">
                        {numInput("cylinderTeeth", "Silindr Z *", "70")}
                        <div className="space-y-0.5 min-w-0">
                          <label className="text-[11px] font-medium text-muted-foreground">Takrorlanish</label>
                          <div className="h-7 px-2 flex items-center rounded border border-border bg-muted/40 text-xs font-mono text-muted-foreground">
                            {Number(spec.cylinderTeeth) > 0 ? `${(Number(spec.cylinderTeeth) * 3.175).toFixed(3)} mm` : "—"}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Amount & Currency */}
              <div className="grid grid-cols-[1fr_95px] gap-2 w-full min-w-0">
                <div className="space-y-0.5 min-w-0">
                  <label className="text-[11px] font-medium text-foreground">Kelishilgan narx</label>
                  <Input
                    type="number"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: Number(e.target.value) || 0 })}
                    className="h-7 text-xs font-mono w-full min-w-0"
                  />
                </div>

                <div className="space-y-0.5 min-w-0 w-[95px]">
                  <label className="text-[11px] font-medium text-foreground">Valyuta</label>
                  <Select
                    value={formData.currency}
                    onValueChange={(val) => setFormData({ ...formData, currency: val || "UZS" })}
                  >
                    <SelectTrigger className="h-7 text-xs w-full min-w-0">
                      <SelectValue placeholder="Valyuta" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="UZS" className="text-xs">UZS</SelectItem>
                      <SelectItem value="USD" className="text-xs">USD</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Delivery Deadline & Status */}
              <div className="grid grid-cols-[1fr_1fr] gap-2 w-full min-w-0">
                <div className="space-y-0.5 min-w-0">
                  <label className="text-[11px] font-medium text-foreground">Yetkazish sanasi</label>
                  <Input
                    type="date"
                    value={formData.deliveryDeadline}
                    onChange={(e) => setFormData({ ...formData, deliveryDeadline: e.target.value })}
                    className="h-7 text-xs font-mono w-full min-w-0"
                  />
                </div>

                <div className="space-y-0.5 min-w-0">
                  <label className="text-[11px] font-medium text-foreground">Holati</label>
                  <Select
                    value={formData.status}
                    onValueChange={(val: any) => setFormData({ ...formData, status: val || "Ordered" })}
                  >
                    <SelectTrigger className="h-7 text-xs w-full min-w-0 overflow-hidden">
                      <SelectValue placeholder="Holat">
                        {(val) => ORDER_STATUS_LABELS[val] || val || "Holat"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Draft" className="text-xs">Qoralama</SelectItem>
                      <SelectItem value="Ordered" className="text-xs">Buyurtma berildi</SelectItem>
                      <SelectItem value="In_Production" className="text-xs">Ishlab chiqarilmoqda</SelectItem>
                      <SelectItem value="Ready" className="text-xs">Tayyor</SelectItem>
                      <SelectItem value="Delivered" className="text-xs">Yetkazildi</SelectItem>
                      <SelectItem value="Cancelled" className="text-xs">Bekor qilindi</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-0.5 w-full min-w-0">
                <label className="text-[11px] font-medium text-muted-foreground">Izoh</label>
                <Input
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="Ta'minotchi uchun eslatma..."
                  className="h-7 text-xs w-full min-w-0"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-border/40 w-full min-w-0">
            {editingOrder ? (
              <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs px-2.5 text-destructive border-destructive/30 hover:bg-destructive/10 gap-1.5 cursor-pointer"
                onClick={() => editingOrder && handleDeleteOrder(editingOrder)}
              >
                <Trash2 className="size-3.5" />
                <span>O&apos;chirish</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs px-2.5 text-blue-600 dark:text-blue-400 border-blue-500/30 hover:bg-blue-500/10 gap-1.5 cursor-pointer"
                onClick={() => {
                  if (editingOrder) {
                    const picked = formData.fileUrl && formData.fileUrl !== editingOrder.fileUrl;
                    handleSendToTelegram({
                      id: editingOrder.id,
                      orderNo: editingOrder.orderNo,
                      ...(picked ? { fileUrl: formData.fileUrl, fileName: formData.fileName } : {}),
                    });
                  }
                }}
              >
                <Send className="size-3.5" />
                <span>Telegramga jo&apos;natish</span>
              </Button>
              </div>
            ) : <div />}

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs px-3.5"
                onClick={() => setIsModalOpen(false)}
              >
                Bekor qilish
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-7 text-xs px-4 bg-primary text-primary-foreground font-medium"
                onClick={() => handleSaveOrder()}
              >
                Saqlash
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Lightbox Modal for Attachment Photo */}
      {previewImage && (
        <Dialog open={Boolean(previewImage)} onOpenChange={() => setPreviewImage(null)}>
          <DialogContent className="sm:max-w-md p-2">
            <img src={previewImage} alt="Preview" className="w-full max-h-[75vh] object-contain rounded" />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
