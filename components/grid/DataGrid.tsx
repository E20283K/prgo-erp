"use client";

import React, { useCallback, useState, useRef, useEffect, useMemo } from "react";
import { useRegistryState } from "@/hooks/use-registry-state";
import { 
  GridCell, 
  GridCellKind, 
  GridColumn, 
  Item, 
  GridSelection, 
  CompactSelection, 
  EditableGridCell,
  GridColumnIcon,
  Theme,
  GridMouseEventArgs,
} from "@glideapps/glide-data-grid";
import { GridEditor } from "@/components/grid/GridEditor";
import "@glideapps/glide-data-grid/dist/index.css";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFindShortcut } from "@/hooks/use-find-shortcut";
import { MATERIAL_STATUS_COLOR, MATERIAL_STATUS_LABEL } from "@/lib/materialStatus";
import type { MaterialStatus, ProductionQueueItem } from "@/store/workspaceStore";
import { useShallow } from "zustand/react/shallow";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { 
  Plus, 
  Download, 
  Printer, 
  Filter, 
  Search, 
  RefreshCw, 
  Copy, 
  Trash2, 
  ExternalLink,
  Layers,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  CalendarDays,
  GanttChart,
  Table as TableIcon,
  AlertTriangle,
  Loader2,
  ChevronDown,
  Check,
  Send,
} from "lucide-react";
import dynamic from "next/dynamic";

import { useWorkspaceStore } from "@/store/workspaceStore";
import { useTranslations } from "next-intl";
import { WorkOrderCalendarView } from "./WorkOrderCalendarView";
import { WorkOrdersPrintModal } from "./WorkOrdersPrintModal";

const WorkOrderTimelineView = dynamic(
  () => import("./WorkOrderTimelineView").then((m) => m.WorkOrderTimelineView),
  { ssr: false }
);
import { evaluateOrderReadiness } from "@/components/documents/work-order/utils/readinessEngine";

export const GLIDE_LIGHT_THEME: Partial<Theme> = {
  accentColor: "#2563eb",
  accentFg: "#ffffff",
  accentLight: "rgba(37, 99, 235, 0.12)",
  bgCell: "#ffffff",
  bgCellMedium: "#f8fafc",
  bgHeader: "#f1f5f9",
  bgHeaderHasFocus: "#e2e8f0",
  bgHeaderHovered: "#e2e8f0",
  textDark: "#0f172a",
  textMedium: "#475569",
  textLight: "#64748b",
  textHeader: "#334155",
  textHeaderSelected: "#0f172a",
  bgIconHeader: "#f1f5f9",
  fgIconHeader: "#64748b",
  borderColor: "#e2e8f0",
  horizontalBorderColor: "#f1f5f9",
  headerBottomBorderColor: "#cbd5e1",
  fontFamily: "var(--font-geist-sans), -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif",
  baseFontStyle: "12px sans-serif",
  headerFontStyle: "bold 11px sans-serif",
};

export const GLIDE_DARK_THEME: Partial<Theme> = {
  accentColor: "#3b82f6",
  accentFg: "#ffffff",
  accentLight: "rgba(59, 130, 246, 0.2)",
  bgCell: "#18181b",
  bgCellMedium: "#121215",
  bgHeader: "#202026",
  bgHeaderHasFocus: "#27272a",
  bgHeaderHovered: "#27272a",
  textDark: "#f4f4f5",
  textMedium: "#a1a1aa",
  textLight: "#71717a",
  textHeader: "#e4e4e7",
  textHeaderSelected: "#ffffff",
  bgIconHeader: "#202026",
  fgIconHeader: "#a1a1aa",
  borderColor: "#27272a",
  horizontalBorderColor: "#27272a",
  headerBottomBorderColor: "#3f3f46",
  fontFamily: "var(--font-geist-sans), -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif",
  baseFontStyle: "12px sans-serif",
  headerFontStyle: "bold 11px sans-serif",
};

export interface OrderRow {
  id: string;
  preview: string[];
  allPhotos?: string[];
  rawOrder?: any;
  sampleStage: "mass_production" | "sample_pending" | "sample_review" | "sample_revision" | "sample_approved_mass";
  sampleStatusLabel: string;
  department: "Offset" | "Flexo" | "Jacquard" | "Post-press" | "Termo";
  site: "Building 1" | "Building 2";
  customer: string;
  product: string;
  productType: string;
  machine: string;
  qty: number;
  shippedQty: number;
  /** When the order card was last sent to the Telegram group (ISO), "" if never. */
  telegram: string;
  unit: string;
  readyCount: number;
  readinessLabel: string;
  materialStatus: MaterialStatus;
  materialStatusLabel: string;
  priceTotal: number;
  status: "Draft" | "Active" | "In Production" | "Completed" | "Cancelled";
  priority: "Normal" | "Urgent" | "High";
  orderDate: string;
  startDate: string;
  deadline: string;
  actualEndDate: string;
  responsible: string;
}

const INITIAL_COLUMNS: GridColumn[] = [
  { id: "id", title: "Doc No.", width: 120, icon: GridColumnIcon.HeaderReference, hasMenu: true },
  { id: "preview", title: "Eskiz", width: 80, icon: GridColumnIcon.HeaderImage, hasMenu: true },
  { id: "customer", title: "Customer Organization", width: 220, icon: GridColumnIcon.HeaderString, hasMenu: true },
  { id: "product", title: "Product / Specification", width: 260, icon: GridColumnIcon.HeaderTextTemplate, hasMenu: true },
  { id: "productType", title: "Mahsulot turi", width: 140, icon: GridColumnIcon.HeaderLookup, hasMenu: true },
  { id: "qty", title: "Quantity", width: 110, icon: GridColumnIcon.HeaderNumber, hasMenu: true },
  { id: "shippedQty", title: "Shipped", width: 110, icon: GridColumnIcon.HeaderNumber, hasMenu: true },
  { id: "readiness", title: "Tayyorgarlik", width: 85, icon: GridColumnIcon.HeaderSingleValue, hasMenu: true },
  { id: "materialStatus", title: "Xomashyo", width: 95, icon: GridColumnIcon.HeaderSingleValue, hasMenu: true },
  { id: "status", title: "1C Status", width: 110, icon: GridColumnIcon.HeaderSingleValue, hasMenu: true },
  { id: "telegram", title: "Telegram", width: 100, icon: GridColumnIcon.HeaderDate, hasMenu: true },
  { id: "sampleStatus", title: "Namuna holati", width: 160, icon: GridColumnIcon.HeaderLookup, hasMenu: true },
  { id: "site", title: "Hudud", width: 120, icon: GridColumnIcon.HeaderLookup, hasMenu: true },
  { id: "department", title: "Sex", width: 110, icon: GridColumnIcon.HeaderLookup, hasMenu: true },
  { id: "priority", title: "Priority", width: 95, icon: GridColumnIcon.HeaderIfThenElse, hasMenu: true },
  { id: "orderDate", title: "Qabul sanasi", width: 110, icon: GridColumnIcon.HeaderDate, hasMenu: true },
  { id: "deadline", title: "Deadline", width: 110, icon: GridColumnIcon.HeaderDate, hasMenu: true },
  { id: "actualEndDate", title: "Faktik tugash", width: 110, icon: GridColumnIcon.HeaderDate, hasMenu: true },
];

const ORDERS_PAGE_SIZE = 100;

/** Stored photos come downscaled by the storage route; the registry never needs the original file. */
function previewSized(url: string, width: number): string {
  return url.startsWith("/api/v1/storage/file?") ? `${url}&w=${width}` : url;
}

const STATUS_FILTER_KEY = "printgoo.workOrders.statusFilter";
const TECH_FILTER_KEY = "printgoo.workOrders.techFilter";
const STATUS_FILTER_VALUES = ["ALL", "Active", "Draft", "In Production", "Completed", "Cancelled"];
const TECH_FILTER_VALUES = ["ALL", "Offset", "Flexo", "Jacquard", "Termo", "Post-press"];

function readStoredFilter(key: string, allowed: string[]): string {
  if (typeof window === "undefined") return "ALL";
  try {
    const value = window.localStorage.getItem(key);
    return value && allowed.includes(value) ? value : "ALL";
  } catch {
    return "ALL";
  }
}

function writeStoredFilter(key: string, value: string) {
  try {
    if (value === "ALL") window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // storage blocked: the filter still applies for this visit
  }
}

export function DataGrid() {
  const tGrid = useTranslations("DataGrid");
  const tCommon = useTranslations("Common");
  const tWork = useTranslations("Workspace");
  const tTasks = useTranslations("Tasks");
  const {
    openTab,
    updateGridStats,
    theme,
    setCreateWorkOrderOpen,
    productionQueue,
    workOrdersRevision,
    warehouseStock,
    loadWarehouseStock,
    plants,
    fetchPlants,
    companiesList,
    loadCompanies,
    currentUser,
    deleteWorkOrderAsync,
    addNotification,
  } = useWorkspaceStore(
    useShallow((s) => ({ openTab: s.openTab, updateGridStats: s.updateGridStats, theme: s.theme, setCreateWorkOrderOpen: s.setCreateWorkOrderOpen, productionQueue: s.productionQueue, workOrdersRevision: s.workOrdersRevision, warehouseStock: s.warehouseStock, loadWarehouseStock: s.loadWarehouseStock, plants: s.plants, fetchPlants: s.fetchPlants, companiesList: s.companiesList, loadCompanies: s.loadCompanies, currentUser: s.currentUser, deleteWorkOrderAsync: s.deleteWorkOrderAsync, addNotification: s.addNotification }))
  );
  const isDark = theme === "dark";
  const [columns, setColumns] = useState<GridColumn[]>(INITIAL_COLUMNS);

  useEffect(() => {
    if (!warehouseStock || warehouseStock.length === 0) {
      loadWarehouseStock();
    }
    if (!plants || plants.length === 0) {
      fetchPlants();
    }
    if (!companiesList || companiesList.length === 0) {
      loadCompanies();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const localizedColumns = React.useMemo(() => {
    const colMap: Record<string, string> = {
      id: tGrid("colId"),
      preview: tGrid("colSketch"),
      sampleStatus: tGrid("colSampleStatus"),
      customer: tGrid("colCustomer"),
      product: tGrid("colProduct"),
      qty: tGrid("colQty"),
      shippedQty: tGrid("colShipped"),
      readiness: tGrid("colReadiness"),
      status: tGrid("colStatus"),
      priority: tGrid("colPriority"),
      deadline: tGrid("colDeadline"),
    };
    return columns.map((col) => ({
      ...col,
      title: col.id && colMap[col.id] ? colMap[col.id] : col.title,
    }));
  }, [columns, tGrid]);

  const [viewMode, setViewMode] = useRegistryState<"grid" | "calendar" | "timeline">("viewMode", "grid");
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [calendarDate, setCalendarDate] = useRegistryState<Date>("calendarDate", () => new Date(2026, 9, 6));
  const [calendarSubMode, setCalendarSubMode] = useRegistryState<"month" | "week" | "day">("calendarSubMode", "month");
  const [searchFilter, setSearchFilter] = useRegistryState("searchFilter", "");
  const searchInputRef = useFindShortcut();
  // Status and route pills are remembered in this browser until the user picks others
  const [statusFilter, setStatusFilter] = useState<string>(() => readStoredFilter(STATUS_FILTER_KEY, STATUS_FILTER_VALUES));
  const [techFilter, setTechFilter] = useState<string>(() => readStoredFilter(TECH_FILTER_KEY, TECH_FILTER_VALUES));
  const [telegramUnsentOnly, setTelegramUnsentOnly] = useState(false);

  useEffect(() => {
    writeStoredFilter(STATUS_FILTER_KEY, statusFilter);
  }, [statusFilter]);

  useEffect(() => {
    writeStoredFilter(TECH_FILTER_KEY, techFilter);
  }, [techFilter]);

  // ── Registry pages: the server filters and returns 100 orders at a time, newest first ──
  const [pagedOrders, setPagedOrders] = useState<ProductionQueueItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState<number | undefined>(undefined);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const requestSeqRef = useRef(0);
  const pageLoadingRef = useRef(false);
  const loadedCountRef = useRef(0);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(searchFilter.trim()), 300);
    return () => window.clearTimeout(t);
  }, [searchFilter]);

  // Calendar, timeline and the printed registry show every matching order, not just the loaded pages.
  const needsAllOrders = viewMode !== "grid" || isPrintModalOpen;

  const loadOrdersPage = useCallback(
    async (cursor: string | null) => {
      const seq = cursor ? requestSeqRef.current : ++requestSeqRef.current;
      pageLoadingRef.current = true;
      try {
        const params = new URLSearchParams({ company: "PRINTGOO" });
        if (!needsAllOrders) {
          // A refresh keeps as many rows as were already scrolled through
          const size = cursor ? ORDERS_PAGE_SIZE : Math.min(Math.max(ORDERS_PAGE_SIZE, loadedCountRef.current), 500);
          params.set("limit", String(size));
          if (cursor) params.set("cursor", cursor);
        }
        if (debouncedSearch) params.set("q", debouncedSearch);
        if (statusFilter !== "ALL") params.set("status", statusFilter);
        if (techFilter !== "ALL") params.set("department", techFilter);
        if (telegramUnsentOnly) params.set("telegram", "unsent");

        const res = await fetch(`/api/v1/production/work-orders?${params.toString()}`);
        const json = await res.json().catch(() => null);
        if (seq !== requestSeqRef.current || !res.ok || !json?.success || !Array.isArray(json.data)) return;

        const items = (json.data as ProductionQueueItem[]).filter(
          (wo) => !wo.id?.startsWith("draft-") && !wo.id?.startsWith("temp-")
        );
        setPagedOrders((prev) => {
          if (!cursor) return items;
          const seen = new Set(prev.map((wo) => wo.id));
          return [...prev, ...items.filter((wo) => !seen.has(wo.id))];
        });
        setNextCursor(json.nextCursor ?? null);
        if (!cursor) setTotalCount(typeof json.total === "number" ? json.total : items.length);
      } catch (e) {
        console.error("Failed to load work orders page:", e);
      } finally {
        if (seq === requestSeqRef.current) {
          pageLoadingRef.current = false;
        }
      }
    },
    [debouncedSearch, statusFilter, techFilter, telegramUnsentOnly, needsAllOrders]
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set when the response arrives
    void loadOrdersPage(null);
  }, [loadOrdersPage, workOrdersRevision]);

  useEffect(() => {
    loadedCountRef.current = pagedOrders.length;
  }, [pagedOrders.length]);

  // Bottom of the visible grid area; the next page loads once it comes within 20 rows of the end.
  const visibleBottomRef = useRef(0);
  const loadMoreIfNearEnd = useCallback(() => {
    if (!nextCursor || pageLoadingRef.current) return;
    if (visibleBottomRef.current >= pagedOrders.length - 20) void loadOrdersPage(nextCursor);
  }, [nextCursor, pagedOrders.length, loadOrdersPage]);

  // A page that does not fill the grid asks for the next one without waiting for a scroll.
  useEffect(() => {
    loadMoreIfNearEnd();
  }, [loadMoreIfNearEnd]);

  // Loaded pages as OrderRow; an order edited elsewhere in this session shows its store copy.
  const rows = React.useMemo<OrderRow[]>(() => {
    const storeById = new Map((productionQueue || []).map((wo) => [wo.id, wo]));
    return pagedOrders
      .map((wo) => storeById.get(wo.id) ?? wo)
      .map((wo: any) => {
      // Collect ONLY real photographic proof photos from DB (no mock fallback!)
      const photos: string[] = [];
      if (Array.isArray(wo.photoUrls) && wo.photoUrls.length > 0) {
        wo.photoUrls.forEach((u: any) => {
          if (typeof u === "string" && u.trim().length > 0) {
            photos.push(u.trim());
          }
        });
      } else if (wo.photoUrl && typeof wo.photoUrl === "string" && wo.photoUrl.trim().length > 0) {
        photos.push(wo.photoUrl.trim());
      }

      const isSampleReq =
        wo.orderType === "Sample" ||
        wo.sampleRequired === true ||
        Boolean(wo.sampleData?.isRequired);

      const approvalStatus = wo.sampleData?.approvalStatus || wo.sampleStatus;
      const isProduced = Boolean(wo.sampleData?.isProduced || wo.sampleProduced);

      let sampleStage: OrderRow["sampleStage"] = "mass_production";
      let sampleStatusLabel = "Ishlab chiqarish";

      if (isSampleReq) {
        if (approvalStatus === "approved") {
          sampleStage = "sample_approved_mass";
          sampleStatusLabel = "Tasdiqlangan (Tirajda)";
        } else if (approvalStatus === "revision_requested") {
          sampleStage = "sample_revision";
          sampleStatusLabel = "Qayta ko'rikda";
        } else if (isProduced || approvalStatus === "awaiting_approval") {
          sampleStage = "sample_review";
          sampleStatusLabel = "Namuna ko'rikda";
        } else {
          sampleStage = "sample_pending";
          sampleStatusLabel = "Namuna kutilmoqda";
        }
      }

      const checks = wo.checks || evaluateOrderReadiness(wo, warehouseStock || []);
      const readyCount =
        (checks.designReady ? 1 : 0) +
        (checks.paperReady ? 1 : 0) +
        (checks.platesReady ? 1 : 0) +
        (checks.toolingReady ? 1 : 0);
      const readinessLabel = `${readyCount}/4`;

      return {
        id: wo.id,
        preview: photos,
        allPhotos: photos,
        sampleStage,
        sampleStatusLabel,
        department: (wo.department as any) || "Offset",
        site:
          plants?.find((p) => p.id === wo.site)?.name ||
          companiesList?.find((c) => c.id === wo.site)?.name ||
          wo.site ||
          "Bosh sex",
        customer: wo.customer,
        product: wo.product,
        productType: wo.productType || "",
        machine: wo.pressMachine,
        qty: wo.quantity,
        shippedQty: Number(wo.shippedQty) || 0,
        telegram: wo.telegramMeta?.messageId ? wo.telegramMeta.lastSentAt || "-" : "",
        unit: wo.unit || "pcs",
        readyCount,
        readinessLabel,
        materialStatus: (wo.materialStatus || "none") as MaterialStatus,
        materialStatusLabel: MATERIAL_STATUS_LABEL[(wo.materialStatus || "none") as MaterialStatus],
        priceTotal: wo.priceTotal || 0,
        status: wo.status || "Draft",
        priority: (wo.priority as any) || "Normal",
        orderDate: wo.orderDate || (wo.createdAt ? String(wo.createdAt).split("T")[0] : ""),
        startDate: wo.startDate || "",
        deadline: wo.deadline || "",
        actualEndDate: wo.actualEndDate || "",
        responsible: wo.operator || "Prepress Dept",
        rawOrder: wo,
      };
    });
  }, [pagedOrders, productionQueue, plants, companiesList]);
  const [sortConfig, setSortConfig] = useRegistryState<{ colId: string; asc: boolean } | null>("sortConfig", null);
  const [selection, setSelection] = useState<GridSelection>({
    columns: CompactSelection.empty(),
    rows: CompactSelection.empty(),
  });

  const otherStatuses = useMemo(
    () => [
      { key: "In Production", label: "In Production" },
      { key: "Completed", label: tCommon("statusCompleted") },
      { key: "Cancelled", label: tCommon("statusCancelled") },
    ],
    [tCommon]
  );
  const isOtherStatusSelected = otherStatuses.some((s) => s.key === statusFilter);
  const activeOtherStatus = otherStatuses.find((s) => s.key === statusFilter);

  const TECH_ROUTES = useMemo(
    () => [
      { key: "ALL", label: "ALL" },
      { key: "Offset", label: "Ofset" },
      { key: "Flexo", label: "Flexo" },
      { key: "Jacquard", label: "Jakard" },
      { key: "Termo", label: "Termo" },
      { key: "Post-press", label: "Post-press" },
    ],
    []
  );

  // Search, status and technology are filtered by the server; sorting applies to the loaded rows.
  const filteredRows = React.useMemo(() => {
    let result = rows;

    if (sortConfig) {
      const { colId, asc } = sortConfig;
      result = [...result].sort((a, b) => {
        let valA: any = "";
        let valB: any = "";
        if (colId === "readiness") {
          valA = a.readyCount;
          valB = b.readyCount;
        } else if (colId === "sampleStatus") {
          valA = a.sampleStatusLabel;
          valB = b.sampleStatusLabel;
        } else {
          valA = (a as any)[colId] ?? "";
          valB = (b as any)[colId] ?? "";
        }
        if (typeof valA === "number" && typeof valB === "number") {
          return asc ? valA - valB : valB - valA;
        }
        const cmp = String(valA).localeCompare(String(valB));
        return asc ? cmp : -cmp;
      });
    }

    return result;
  }, [rows, sortConfig]);

  const handleHeaderClicked = useCallback((colIndex: number) => {
    const column = columns[colIndex];
    const colId = column?.id;
    if (!colId) return;
    setSortConfig((prev) => {
      if (prev && prev.colId === colId) {
        return prev.asc ? { colId, asc: false } : null;
      }
      return { colId, asc: true };
    });
  }, [columns]);

  // Delete / Cancellation State & Handlers
  const [orderToDelete, setOrderToDelete] = useState<OrderRow | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteMode, setDeleteMode] = useState<"cancel" | "hard_delete">("cancel");
  const [deleteReason, setDeleteReason] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const isAdmin =
    currentUser?.role === "admin" ||
    currentUser?.role === "System Administrator" ||
    currentUser?.role === "Administrator" ||
    currentUser?.role === "Admin";
  const canDelete = isAdmin || currentUser?.permissions?.production?.delete === true;

  const selectedRowIndex = selection.current?.cell
    ? selection.current.cell[1]
    : (selection.rows.toArray()[0] ?? -1);
  const selectedOrder = selectedRowIndex >= 0 && selectedRowIndex < filteredRows.length
    ? filteredRows[selectedRowIndex]
    : null;

  const handleRequestDelete = (order?: OrderRow | null) => {
    const target = order || selectedOrder;
    if (!target) {
      addNotification({
        title: "Tanlanmagan",
        description: "O'chirish uchun avval jadvaldan buyurtmani tanlang.",
        severity: "warning",
      });
      return;
    }
    if (!canDelete) {
      addNotification({
        title: "Huquq yetarli emas",
        description: "Buyurtmani o'chirish yoki bekor qilish uchun huquqingiz yetarli emas (production.delete talab qilinadi).",
        severity: "error",
      });
      return;
    }

    setOrderToDelete(target);
    setDeleteReason("");
    const isCleanDraft = target.status === "Draft" || target.status === "Active" && target.readyCount === 0;
    setDeleteMode(isCleanDraft ? "hard_delete" : "cancel");
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!orderToDelete) return;
    setIsDeleting(true);
    try {
      const res = await deleteWorkOrderAsync(orderToDelete.id, deleteMode, deleteReason);
      if (res.success) {
        addNotification({
          title: res.mode === "deleted" ? "Buyurtma o'chirildi" : "Buyurtma bekor qilindi",
          description: res.message || `${orderToDelete.id} muvaffaqiyatli ${res.mode === "deleted" ? "bazadan tozalab tashlandi" : "bekor qilindi"}.`,
          severity: "success",
        });
        setIsDeleteModalOpen(false);
        setOrderToDelete(null);
      } else {
        addNotification({
          title: "Xatolik",
          description: res.error || "Buyurtmani o'chirishda xatolik yuz berdi.",
          severity: "error",
        });
      }
    } finally {
      setIsDeleting(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Delete" && selectedOrder && !isDeleteModalOpen) {
        const target = e.target as HTMLElement;
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
        e.preventDefault();
        handleRequestDelete(selectedOrder);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedOrder, isDeleteModalOpen, canDelete]);

  // Lightweight Hover & Dialog order overview state
  const mouseCoordsRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const getCursorCardPosition = useCallback((clientX: number, clientY: number) => {
    const cardWidth = 430;
    const cardHeight = 430;
    let x = clientX + 16;
    let y = clientY + 12;

    if (typeof window !== "undefined") {
      if (x + cardWidth > window.innerWidth - 16) {
        x = clientX - cardWidth - 16;
      }
      if (x < 16) x = 16;

      if (y + cardHeight > window.innerHeight - 16) {
        y = clientY - cardHeight - 12;
      }
      if (y < 16) y = 16;
    }

    return { x, y };
  }, []);

  const [hoveredPreview, setHoveredPreview] = useState<{
    url: string;
    x: number;
    y: number;
  } | null>(null);

  const onItemHovered = useCallback((args: GridMouseEventArgs) => {
    if (args.kind === "cell") {
      const [col, row] = args.location;
      const column = columns[col];
      if (column?.id === "preview") {
        const rowData = filteredRows[row];
        // Only trigger hover preview if there is at least one real photo
        if (rowData && rowData.preview.length > 0) {
          let clientX = mouseCoordsRef.current.x;
          let clientY = mouseCoordsRef.current.y;
          if (clientX === 0 && clientY === 0 && typeof document !== "undefined") {
            const container = document.getElementById("glide-grid-root");
            const rect = container?.getBoundingClientRect();
            if (rect) {
              clientX = rect.left + ((args as any).localEventX ?? 20);
              clientY = rect.top + ((args as any).localEventY ?? 20);
            }
          }

          const { x, y } = getCursorCardPosition(clientX, clientY);

          setHoveredPreview({
            url: previewSized(rowData.preview[0], 640),
            x,
            y,
          });
          return;
        }
      }
    }
    setHoveredPreview(null);
  }, [columns, filteredRows, getCursorCardPosition]);

  // Keep Workspace Status Bar in sync with real-time rows, selections, and active cell coordinates
  useEffect(() => {
    const selectedRowsCount = selection.rows.length;
    let coords = "R1:C1";
    if (selection.current?.cell) {
      const [col, row] = selection.current.cell;
      const colTitle = columns[col]?.title;
      coords = colTitle ? `R${row + 1}:C${col + 1} (${colTitle})` : `R${row + 1}:C${col + 1}`;
    }
    updateGridStats(selectedRowsCount, totalCount ?? filteredRows.length, coords);
  }, [selection, filteredRows.length, totalCount, columns, updateGridStats]);

  // Content Getter for Glide Data Grid
  const getContent = useCallback((cell: Item): GridCell => {
    const [col, row] = cell;
    const rowData = filteredRows[row];
    if (!rowData) {
      return { kind: GridCellKind.Text, data: "", displayData: "", allowOverlay: false };
    }

    const column = columns[col];
    const colId = column?.id;

    switch (colId) {
      case "id":
        return {
          kind: GridCellKind.Text,
          data: rowData.id,
          displayData: rowData.id,
          allowOverlay: true,
          themeOverride: { textDark: isDark ? "#60a5fa" : "#2563eb", baseFontStyle: "600 12px monospace" },
        };
      case "preview":
        return {
          kind: GridCellKind.Image,
          data: rowData.preview.length > 0 ? [rowData.preview[0]] : [],
          displayData: rowData.preview.length > 0 ? [previewSized(rowData.preview[0], 96)] : [],
          allowOverlay: false,
          rounding: 4,
          contentAlign: "center",
        };

      case "sampleStatus": {
        let colorDark = "#94a3b8";
        let colorLight = "#64748b";

        if (rowData.sampleStage === "sample_approved_mass") {
          colorDark = "#4ade80";
          colorLight = "#16a34a";
        } else if (rowData.sampleStage === "sample_revision") {
          colorDark = "#f87171";
          colorLight = "#dc2626";
        } else if (rowData.sampleStage === "sample_review") {
          colorDark = "#c084fc";
          colorLight = "#7c3aed";
        } else if (rowData.sampleStage === "sample_pending") {
          colorDark = "#fbbf24";
          colorLight = "#d97706";
        }

        return {
          kind: GridCellKind.Text,
          data: rowData.sampleStatusLabel,
          displayData: rowData.sampleStatusLabel,
          allowOverlay: false,
          themeOverride: {
            textDark: isDark ? colorDark : colorLight,
            baseFontStyle: "600 12px sans-serif",
          },
        };
      }

      case "department":
        return {
          kind: GridCellKind.Text,
          data: rowData.department,
          displayData: rowData.department,
          allowOverlay: false,
        };
      case "site":
        return {
          kind: GridCellKind.Text,
          data: rowData.site,
          displayData: rowData.site,
          allowOverlay: false,
        };
      case "customer":
        return {
          kind: GridCellKind.Text,
          data: rowData.customer,
          displayData: rowData.customer,
          allowOverlay: true,
        };
      case "product":
        return {
          kind: GridCellKind.Text,
          data: rowData.product,
          displayData: rowData.product,
          allowOverlay: true,
        };
      case "productType":
        return {
          kind: GridCellKind.Text,
          data: rowData.productType,
          displayData: rowData.productType || "—",
          allowOverlay: false,
        };
      case "machine":
        return {
          kind: GridCellKind.Text,
          data: rowData.machine,
          displayData: rowData.machine,
          allowOverlay: true,
        };
      case "qty":
        return {
          kind: GridCellKind.Number,
          data: rowData.qty,
          displayData: `${rowData.qty.toLocaleString()} ${rowData.unit}`,
          allowOverlay: true,
          contentAlign: "right",
        };
      case "shippedQty":
        return {
          kind: GridCellKind.Number,
          data: rowData.shippedQty,
          displayData: rowData.shippedQty > 0 ? `${rowData.shippedQty.toLocaleString()} ${rowData.unit}` : "—",
          allowOverlay: false,
          contentAlign: "right",
          themeOverride:
            rowData.shippedQty > 0
              ? { textDark: isDark ? "#34d399" : "#059669" }
              : { textDark: isDark ? "#64748b" : "#94a3b8" },
        };
      case "telegram": {
        // Sent: the last send time. Not sent: "Yo'q" for live orders (they should have been
        // sent), a dash for drafts, cancelled and completed orders.
        const sentAt = rowData.telegram ? new Date(rowData.telegram) : null;
        const sentLabel = sentAt
          ? isNaN(sentAt.getTime())
            ? "Yuborilgan"
            : sentAt.toLocaleString("uz-UZ", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
          : null;
        const isLive = rowData.status === "Active" || rowData.status === "In Production";
        const label = sentLabel ?? (isLive ? "Yo'q" : "—");
        const [dark, light] = sentLabel ? ["#4ade80", "#16a34a"] : isLive ? ["#fbbf24", "#d97706"] : ["#64748b", "#94a3b8"];
        return {
          kind: GridCellKind.Text,
          data: label,
          displayData: label,
          contentAlign: "center",
          allowOverlay: false,
          themeOverride: { textDark: isDark ? dark : light, baseFontStyle: "600 12px sans-serif" },
        };
      }
      case "readiness": {
        let colorDark = "#94a3b8"; // slate-400 (0/4)
        let colorLight = "#64748b"; // slate-500

        if (rowData.readyCount === 4) {
          colorDark = "#4ade80"; // emerald-400
          colorLight = "#16a34a"; // emerald-600
        } else if (rowData.readyCount > 0) {
          colorDark = "#fbbf24"; // amber-400
          colorLight = "#d97706"; // amber-600
        }

        return {
          kind: GridCellKind.Text,
          data: rowData.readinessLabel,
          displayData: rowData.readinessLabel,
          contentAlign: "center",
          allowOverlay: false,
          themeOverride: {
            textDark: isDark ? colorDark : colorLight,
            baseFontStyle: "700 12px monospace",
          },
        };
      }
      case "materialStatus": {
        const [dark, light] = MATERIAL_STATUS_COLOR[rowData.materialStatus];
        return {
          kind: GridCellKind.Text,
          data: rowData.materialStatusLabel,
          displayData: rowData.materialStatusLabel,
          contentAlign: "center",
          allowOverlay: false,
          themeOverride: { textDark: isDark ? dark : light, baseFontStyle: "600 12px sans-serif" },
        };
      }
      case "priceTotal":
        return {
          kind: GridCellKind.Number,
          data: rowData.priceTotal,
          displayData: `$${rowData.priceTotal.toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
          allowOverlay: true,
          contentAlign: "right",
        };
      case "status":
        return {
          kind: GridCellKind.Text,
          data: rowData.status,
          displayData: rowData.status,
          allowOverlay: true,
          themeOverride: {
            textDark: isDark
              ? rowData.status === "Active" || rowData.status === "In Production"
                ? "#4ade80"
                : rowData.status === "Completed"
                ? "#38bdf8"
                : rowData.status === "Cancelled"
                ? "#f87171"
                : "#facc15"
              : rowData.status === "Active" || rowData.status === "In Production"
                ? "#15803d"
                : rowData.status === "Completed"
                ? "#0369a1"
                : rowData.status === "Cancelled"
                ? "#b91c1c"
                : "#a16207",
            baseFontStyle: "600 12px sans-serif",
          },
        };
      case "priority":
        return {
          kind: GridCellKind.Text,
          data: rowData.priority,
          displayData: rowData.priority,
          allowOverlay: true,
          themeOverride: {
            textDark: isDark
              ? rowData.priority === "Urgent"
                ? "#f87171"
                : rowData.priority === "High"
                ? "#fb923c"
                : "#a1a1aa"
              : rowData.priority === "Urgent"
                ? "#dc2626"
                : rowData.priority === "High"
                ? "#ea580c"
                : "#4b5563",
            baseFontStyle: "600 12px sans-serif",
          },
        };
      case "orderDate":
        return {
          kind: GridCellKind.Text,
          data: rowData.orderDate || "—",
          displayData: rowData.orderDate || "—",
          allowOverlay: true,
        };
      case "startDate":
        return {
          kind: GridCellKind.Text,
          data: rowData.startDate,
          displayData: rowData.startDate,
          allowOverlay: true,
        };
      case "deadline":
        return {
          kind: GridCellKind.Text,
          data: rowData.deadline,
          displayData: rowData.deadline,
          allowOverlay: true,
        };
      case "actualEndDate":
        return {
          kind: GridCellKind.Text,
          data: rowData.actualEndDate || "—",
          displayData: rowData.actualEndDate || "—",
          allowOverlay: true,
        };
      case "responsible":
        return {
          kind: GridCellKind.Text,
          data: rowData.responsible,
          displayData: rowData.responsible,
          allowOverlay: true,
        };
      default:
        return { kind: GridCellKind.Text, data: "", displayData: "", allowOverlay: false };
    }
  }, [filteredRows, columns]);

  // Double click on row / cell opens document in new Workspace tab
  const handleCellActivated = useCallback(async (cell: Item) => {
    const [, row] = cell;
    const rowData = filteredRows[row];
    if (rowData) {
      // Registry rows come without embedded files; the card gets the full order.
      let raw = rowData.rawOrder || {};
      if (raw.listPartial) {
        const full = await useWorkspaceStore.getState().loadWorkOrderAsync(rowData.id);
        if (!full) {
          addNotification({ title: rowData.id, description: "Buyurtma yuklanmadi", severity: "error" });
          return;
        }
        raw = full;
      }
      const photos = rowData.allPhotos && rowData.allPhotos.length > 0
        ? rowData.allPhotos
        : (rowData.preview && rowData.preview.length > 0 ? rowData.preview : (raw.photoUrls || []));
      const primaryPhoto = photos[0] || raw.photoUrl || "";

      openTab({
        id: rowData.id,
        title: `${rowData.id}: ${rowData.product}`,
        type: "work-order",
        module: "production",
        isUnsaved: false,
        activeLevel3Tab: "overview",
        documentData: {
          ...raw,
          docNo: rowData.id,
          customer: rowData.customer,
          product: rowData.product,
          department: rowData.department,
          site: raw?.site || rowData.site,
          quantity: rowData.qty,
          unit: rowData.unit,
          status: rowData.status,
          priority: rowData.priority,
          pressMachine: rowData.machine,
          startDate: rowData.startDate,
          deadline: rowData.deadline,
          priceTotal: rowData.priceTotal,
          currency: raw.currency || "USD",
          responsible: rowData.responsible,
          photoUrl: primaryPhoto,
          photoUrls: photos,
          attachments: raw.attachments || [],
          skuArtworks: raw.skuArtworks || raw.dimensions?.skuArtworks || [],
          sizes: raw.sizes || raw.dimensions?.sizes || [],
        },
      });
    }
  }, [filteredRows, openTab, addNotification]);

  // Support cell editing
  const onCellEdited = useCallback((cell: Item, newValue: EditableGridCell) => {
    if (
      newValue.kind !== GridCellKind.Text &&
      newValue.kind !== GridCellKind.Number &&
      newValue.kind !== GridCellKind.Image
    )
      return;
    const [col, row] = cell;
    const column = columns[col];
    const rowData = filteredRows[row];
    if (!rowData || !column) return;

    // Persist cell edit to workspaceStore item
    useWorkspaceStore.getState().upsertProductionQueueItem({
      id: rowData.id,
      [column.id!]: newValue.data,
    });
  }, [columns, filteredRows]);


  // Support column resize
  const onColumnResize = useCallback((column: GridColumn, newSize: number) => {
    setColumns((prev) =>
      prev.map((col) => (col.id === column.id ? { ...col, width: newSize } : col))
    );
  }, []);

  const handleCreateNew = useCallback(() => {
    const draftId = `draft-wo-${Date.now()}`;
    const today = new Date().toISOString().split("T")[0];

    openTab({
      id: draftId,
      title: "Yangi buyruq (Qoralama)",
      type: "work-order",
      module: "production",
      isUnsaved: false,
      activeLevel3Tab: "overview",
      documentData: {
        docNo: "",
        customer: "",
        product: "",
        quantity: 0,
        unit: "pcs",
        department: "Offset",
        site: "",
        pressMachine: "",
        recipe: "",
        status: "Draft",
        priority: "Normal",
        startDate: today,
        deadline: "",
        paperStock: "",
        coating: "",
        lamination: "",
        embellishment: "",
        priceTotal: 0,
        currency: "UZS",
        operations: [],
        shiftEvents: [],
        attachments: [],
        sampleData: {},
      },
    });
  }, [openTab]);

  const handleExportCsv = useCallback(() => {
    if (!filteredRows.length) return;
    const headers = ["Doc No", "Mijoz", "Mahsulot", "Mahsulot turi", "Sex", "Stanok", "Miqdor", "Birlik", "Holat", "Muddati"];
    const csvRows = [
      headers.join(","),
      ...filteredRows.map((r) =>
        [
          `"${r.id}"`,
          `"${(r.customer || "").replace(/"/g, '""')}"`,
          `"${(r.product || "").replace(/"/g, '""')}"`,
          `"${(r.productType || "").replace(/"/g, '""')}"`,
          `"${r.department || ""}"`,
          `"${r.machine || ""}"`,
          r.qty || 0,
          `"${r.unit || ""}"`,
          `"${r.status || ""}"`,
          `"${r.deadline || ""}"`,
        ].join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `work_orders_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [filteredRows]);

  // 1C Industrial UX: Insert key triggers new document creation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Insert") {
        e.preventDefault();
        handleCreateNew();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleCreateNew]);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className="w-full h-full bg-card flex flex-col select-none overflow-hidden">
          {/* 1C Enterprise Industrial Toolbar */}
          <div className="h-10 border-b border-border bg-card px-3 flex items-center justify-between shrink-0">
            {/* Left Actions */}
            <div className="flex items-center gap-1.5">
              <Button 
                onClick={handleCreateNew}
                size="sm" 
                className="h-7 px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs gap-1 shadow-none rounded"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{tGrid("createNew")}</span>
              </Button>

              <Separator orientation="vertical" className="h-4 mx-1" />

              {/* Status Segment Filter Pills */}
              <div className="flex items-center bg-muted p-0.5 rounded text-[11px] font-medium">
                {[
                  { key: "ALL", label: "ALL" },
                  { key: "Active", label: tCommon("statusActive") },
                  { key: "Draft", label: tCommon("statusDraft") },
                ].map(({ key, label }) => (
                  <button
                    key={key}
                    onClick={() => setStatusFilter(key)}
                    className={`px-2 py-0.5 rounded transition-colors ${
                      statusFilter === key
                        ? "bg-background text-foreground font-semibold shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {label}
                  </button>
                ))}

                <DropdownMenu>
                  <DropdownMenuTrigger
                    className={`px-1.5 py-0.5 rounded transition-colors flex items-center gap-1 cursor-pointer ${
                      isOtherStatusSelected
                        ? "bg-background text-foreground font-semibold shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    title="Boshqa holatlar"
                  >
                    <span>
                      {isOtherStatusSelected ? activeOtherStatus?.label : "Boshqa"}
                    </span>
                    <ChevronDown className="size-3 opacity-60" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="min-w-[120px] p-1 text-xs">
                    {otherStatuses.map(({ key, label }) => (
                      <DropdownMenuItem
                        key={key}
                        onClick={() => setStatusFilter(key)}
                        className={`flex items-center justify-between px-2 py-1 cursor-pointer text-xs rounded ${
                          statusFilter === key ? "bg-accent font-semibold text-accent-foreground" : ""
                        }`}
                      >
                        <span>{label}</span>
                        {statusFilter === key && <Check className="size-3.5 text-primary ml-1.5" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <button
                type="button"
                aria-pressed={telegramUnsentOnly}
                onClick={() => setTelegramUnsentOnly((v) => !v)}
                title="Telegram guruhga yuborilmaganlar"
                className={`ml-1 h-6 px-2 rounded text-[11px] font-medium flex items-center gap-1 border transition-colors ${
                  telegramUnsentOnly
                    ? "bg-background border-border text-foreground font-semibold shadow-xs"
                    : "bg-muted border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Send className="size-3" />
                <span>Yuborilmagan</span>
              </button>

              <Separator orientation="vertical" className="h-4 mx-1" />

              {/* Technology Route Filter Pills */}
              <div className="flex items-center bg-muted p-0.5 rounded text-[11px] font-medium" title="Texnologik marshrut">
                {TECH_ROUTES.map(({ key, label }) => (
                  <button
                    key={key}
                    onClick={() => setTechFilter(key)}
                    className={`px-2 py-0.5 rounded transition-colors ${
                      techFilter === key
                        ? "bg-background text-foreground font-semibold shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* View mode toggle: Table vs Calendar */}
              <div className="flex items-center bg-muted/60 p-0.5 rounded-md border border-border/60 ml-1">
                <button
                  title={tTasks("viewGrid")}
                  onClick={() => setViewMode("grid")}
                  className={`p-1 rounded transition-colors ${
                    viewMode === "grid"
                      ? "bg-background text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <TableIcon className="size-3.5" />
                </button>
                <button
                  title={tTasks("viewCalendar")}
                  onClick={() => setViewMode("calendar")}
                  className={`p-1 rounded transition-colors ${
                    viewMode === "calendar"
                      ? "bg-background text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <CalendarDays className="size-3.5" />
                </button>
                <button
                  title={tTasks("viewTimeline")}
                  onClick={() => setViewMode("timeline")}
                  className={`p-1 rounded transition-colors ${
                    viewMode === "timeline"
                      ? "bg-background text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <GanttChart className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Right Search & Export Controls */}
            <div className="flex items-center gap-1.5">
              <div className="relative w-52">
                <Search className="absolute left-2 top-1.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  ref={searchInputRef}
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder={tGrid("quickFilterPlaceholder")}
                  className="pl-7 h-7 text-xs bg-background border-input rounded"
                />
              </div>

              <Button
                variant="ghost"
                size="sm"
                onClick={handleExportCsv}
                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                title={tGrid("exportCsv")}
              >
                <Download className="w-3.5 h-3.5" />
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsPrintModalOpen(true)}
                className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                title={tGrid("printRegistry")}
              >
                <Printer className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          {/* View Container: Table (Glide Grid), Calendar, or Timeline */}
          {viewMode === "timeline" ? (
            <div className="flex-1 w-full h-full relative overflow-hidden">
              <WorkOrderTimelineView
                orders={filteredRows}
                onCreateNew={handleCreateNew}
                currentDate={calendarDate}
                onDateChange={setCalendarDate}
                mode={calendarSubMode}
                onModeChange={setCalendarSubMode}
              />
            </div>
          ) : viewMode === "calendar" ? (
            <div className="flex-1 w-full h-full relative overflow-hidden">
              <WorkOrderCalendarView
                orders={filteredRows}
                onCreateNew={handleCreateNew}
                currentDate={calendarDate}
                onDateChange={setCalendarDate}
                calendarMode={calendarSubMode}
                onCalendarModeChange={setCalendarSubMode}
              />
            </div>
          ) : (
            <div 
              className="flex-1 w-full h-full relative" 
              id="glide-grid-root"
              onMouseMove={(e) => {
                mouseCoordsRef.current = { x: e.clientX, y: e.clientY };
                if (hoveredPreview) {
                  const { x, y } = getCursorCardPosition(e.clientX, e.clientY);
                  setHoveredPreview((prev) => (prev ? { ...prev, x, y } : null));
                }
              }}
              onMouseLeave={() => setHoveredPreview(null)}
            >
            <GridEditor
              getCellContent={getContent}
              columns={localizedColumns}
              rows={filteredRows.length}
              rowMarkers="both"
              freezeColumns={2}
              smoothScrollX={true}
              smoothScrollY={true}
              width="100%"
              height="100%"
              gridSelection={selection}
              onGridSelectionChange={setSelection}
              onCellActivated={handleCellActivated}
              onHeaderClicked={handleHeaderClicked}
              onItemHovered={onItemHovered}
              onCellEdited={onCellEdited}
              onColumnResize={onColumnResize}
              onVisibleRegionChanged={(range) => {
                visibleBottomRef.current = range.y + range.height;
                loadMoreIfNearEnd();
              }}
              headerHeight={28}
              rowHeight={32}
              theme={isDark ? GLIDE_DARK_THEME : GLIDE_LIGHT_THEME}
            />

            {/* Hover Image Preview (Full format image only) */}
            {hoveredPreview && (
              <div
                style={{ left: `${hoveredPreview.x}px`, top: `${hoveredPreview.y}px` }}
                className="fixed z-50 pointer-events-none rounded-lg bg-popover/95 backdrop-blur-xs border border-border shadow-2xl p-1 animate-in fade-in-0 zoom-in-95 duration-75 max-w-[430px] max-h-[430px] flex items-center justify-center overflow-hidden"
              >
                <img
                  src={hoveredPreview.url}
                  alt="Order proof preview"
                  className="max-w-[415px] max-h-[415px] w-auto h-auto object-contain rounded select-none"
                />
              </div>
            )}
          </div>
        )}
        </div>
      </ContextMenuTrigger>

      {/* Radix Context Menu on Right Click */}
      <ContextMenuContent className="w-56 text-xs">
        <ContextMenuItem onClick={() => handleCellActivated([0, 0])} className="gap-2">
          <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
          <span>{tGrid("contextOpen")}</span>
        </ContextMenuItem>
        <ContextMenuItem onClick={handleCreateNew} className="gap-2">
          <Plus className="w-3.5 h-3.5 text-emerald-600" />
          <span>{tGrid("createNew")}</span>
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuSub>
          <ContextMenuSubTrigger className="gap-2">
            <Layers className="w-3.5 h-3.5 text-zinc-500" />
            <span>{tGrid("colStatus")}</span>
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="w-40 text-xs">
            <ContextMenuItem onClick={() => setStatusFilter("Active")}>{tCommon("statusActive")}</ContextMenuItem>
            <ContextMenuItem onClick={() => setStatusFilter("In Production")}>In Production</ContextMenuItem>
            <ContextMenuItem onClick={() => setStatusFilter("Draft")}>{tCommon("statusDraft")}</ContextMenuItem>
            <ContextMenuItem onClick={() => setStatusFilter("Completed")}>{tCommon("statusCompleted")}</ContextMenuItem>
            <ContextMenuItem onClick={() => setStatusFilter("Cancelled")}>{tCommon("statusCancelled")}</ContextMenuItem>
          </ContextMenuSubContent>
        </ContextMenuSub>
        <ContextMenuSeparator />
        <ContextMenuItem className="gap-2">
          <Copy className="w-3.5 h-3.5 text-zinc-500" />
          <span>{tGrid("contextCopy")}</span>
        </ContextMenuItem>
        <ContextMenuItem onClick={() => setIsPrintModalOpen(true)} className="gap-2">
          <Printer className="w-3.5 h-3.5 text-zinc-500" />
          <span>{tGrid("printRegistry")}</span>
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          onClick={() => handleRequestDelete(selectedOrder)}
          className="gap-2 cursor-pointer text-destructive focus:text-destructive"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>{tGrid("contextDelete")}</span>
          {!canDelete && (
            <span className="ml-auto text-[10px] text-muted-foreground font-mono">Ruxsatsiz</span>
          )}
        </ContextMenuItem>
      </ContextMenuContent>

      {isPrintModalOpen && (
        <WorkOrdersPrintModal
          open={isPrintModalOpen}
          onOpenChange={setIsPrintModalOpen}
          rows={rows}
        />
      )}

      {/* ── Delete / Cancel Work Order Modal ── */}
      <Dialog open={isDeleteModalOpen} onOpenChange={(open) => !isDeleting && setIsDeleteModalOpen(open)}>
        <DialogContent className="max-w-md p-5 bg-card border border-border">
          <DialogHeader className="gap-2">
            <div className="flex items-center gap-2.5 text-destructive">
              <div className="w-8 h-8 rounded-full bg-destructive/10 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4 text-destructive" />
              </div>
              <DialogTitle className="text-sm font-semibold text-foreground">
                Buyurtmani o&apos;chirish yoki bekor qilish
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-muted-foreground pt-1 leading-relaxed">
              Hujjat: <strong className="font-mono text-foreground font-semibold">{orderToDelete?.id}</strong> — {orderToDelete?.customer} ({orderToDelete?.product})
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            {orderToDelete?.status === "Draft" || !orderToDelete?.status || orderToDelete.status === "Active" ? (
              <div className="space-y-2">
                <label className="font-medium text-foreground block">Amal turini tanlang:</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeleteMode("hard_delete")}
                    className={`p-2.5 rounded border text-left cursor-pointer transition-colors space-y-1 ${
                      deleteMode === "hard_delete"
                        ? "border-destructive bg-destructive/10 text-destructive font-medium"
                        : "border-border bg-muted/30 hover:bg-muted text-muted-foreground"
                    }`}
                  >
                    <div className="font-semibold text-xs flex items-center gap-1.5">
                      <Trash2 className="size-3.5" />
                      <span>Bazadan tozalash</span>
                    </div>
                    <div className="text-[10px] opacity-80 leading-tight">
                      Xato ochilgan qoralama yoki dublni butunlay o&apos;chiradi
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteMode("cancel")}
                    className={`p-2.5 rounded border text-left cursor-pointer transition-colors space-y-1 ${
                      deleteMode === "cancel"
                        ? "border-amber-600 dark:border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-400 font-medium"
                        : "border-border bg-muted/30 hover:bg-muted text-muted-foreground"
                    }`}
                  >
                    <div className="font-semibold text-xs flex items-center gap-1.5">
                      <AlertTriangle className="size-3.5" />
                      <span>Bekor qilish (Cancel)</span>
                    </div>
                    <div className="text-[10px] opacity-80 leading-tight">
                      Tarixda saqlab, navbat va rejalardan chiqaradi
                    </div>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-2.5 rounded bg-muted/40 border border-border text-muted-foreground leading-relaxed">
                Ushbu buyurtma holati <strong className="font-semibold text-foreground">{orderToDelete?.status}</strong>. Boshlangan yoki o&apos;tgan buyurtmalarni faqat bekor qilish mumkin.
              </div>
            )}

            {deleteMode === "cancel" && (
              <div className="space-y-1.5 pt-1">
                <label className="font-medium text-foreground text-xs block">
                  Bekor qilish sababi (Audit jurnali uchun):
                </label>
                <Input
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Masalan: Mijoz buyurtmani bekor qildi / Xato ochilgan nusxa"
                  className="h-8 text-xs"
                />
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsDeleteModalOpen(false)}
              disabled={isDeleting}
              className="text-xs h-7 px-3"
            >
              Yopish
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="text-xs h-7 px-3 gap-1.5"
            >
              {isDeleting ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
              <span>{deleteMode === "hard_delete" ? "Bazadan o'chirish" : "Buyurtmani bekor qilish"}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ContextMenu>
  );
}
