"use client";

import React from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useWorkspaceStore, DocumentTab } from "@/store/workspaceStore";
import { useShallow } from "zustand/react/shallow";
import { X, FileText, Table, Plus, ChevronDown, Check, Layers, Trash2, AlertTriangle, Pin } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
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
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { TabContentWrapper } from "./TabContentWrapper";
import { RegistryGridRenderer } from "./RegistryGridRenderer";
import { isDocumentViewType, type DocumentViewType } from "@/lib/workspace/viewRoutes";
import { NotificationPanel } from "./NotificationPanel";
import { UserNav } from "./UserNav";

function DocLoading() {
  return <div className="h-full w-full bg-background" />;
}

const WorkOrderDetail = dynamic(() => import("@/components/documents/WorkOrderDetail").then((m) => m.WorkOrderDetail), { ssr: false, loading: DocLoading });
const ProductSpecDetail = dynamic(() => import("@/components/documents/ProductSpecDetail").then((m) => m.ProductSpecDetail), { ssr: false, loading: DocLoading });
const DeliveryActDetail = dynamic(() => import("@/components/documents/DeliveryActDetail").then((m) => m.DeliveryActDetail), { ssr: false, loading: DocLoading });
const CustomerDetail = dynamic(() => import("@/components/documents/CustomerDetail").then((m) => m.CustomerDetail), { ssr: false, loading: DocLoading });
const SupplierDetail = dynamic(() => import("@/components/documents/SupplierDetail").then((m) => m.SupplierDetail), { ssr: false, loading: DocLoading });
const WarehouseReceiptDetail = dynamic(() => import("@/components/documents/WarehouseReceiptDetail").then((m) => m.WarehouseReceiptDetail), { ssr: false, loading: DocLoading });
const WarehouseShipmentDetail = dynamic(() => import("@/components/documents/WarehouseShipmentDetail").then((m) => m.WarehouseShipmentDetail), { ssr: false, loading: DocLoading });
const WarehouseMovementDetail = dynamic(() => import("@/components/documents/WarehouseMovementDetail").then((m) => m.WarehouseMovementDetail), { ssr: false, loading: DocLoading });
const WarehouseProductionIssueDetail = dynamic(() => import("@/components/documents/WarehouseProductionIssueDetail").then((m) => m.WarehouseProductionIssueDetail), { ssr: false, loading: DocLoading });
const WarehouseWriteOffDetail = dynamic(() => import("@/components/documents/WarehouseWriteOffDetail").then((m) => m.WarehouseWriteOffDetail), { ssr: false, loading: DocLoading });
const WarehouseInventoryDetail = dynamic(() => import("@/components/documents/WarehouseInventoryDetail").then((m) => m.WarehouseInventoryDetail), { ssr: false, loading: DocLoading });
const PlanningSlotDetail = dynamic(() => import("@/components/documents/PlanningSlotDetail").then((m) => m.PlanningSlotDetail), { ssr: false, loading: DocLoading });
const MachineDetail = dynamic(() => import("@/components/documents/MachineDetail").then((m) => m.MachineDetail), { ssr: false, loading: DocLoading });
const WarehouseStockDetail = dynamic(() => import("@/components/documents/WarehouseStockDetail").then((m) => m.WarehouseStockDetail), { ssr: false, loading: DocLoading });
const PlantDetail = dynamic(() => import("@/components/documents/PlantDetail").then((m) => m.PlantDetail), { ssr: false, loading: DocLoading });
const CompanyDetail = dynamic(() => import("@/components/documents/company/CompanyDetail").then((m) => m.CompanyDetail), { ssr: false, loading: DocLoading });
const TariffDetail = dynamic(() => import("@/components/documents/TariffDetail").then((m) => m.TariffDetail), { ssr: false, loading: DocLoading });
const UserDetail = dynamic(() => import("@/components/documents/UserDetail").then((m) => m.UserDetail), { ssr: false, loading: DocLoading });
const EmployeeDetail = dynamic(() => import("@/components/documents/hr/employees/EmployeeDetail").then((m) => m.EmployeeDetail), { ssr: false, loading: DocLoading });
const DepartmentDetail = dynamic(() => import("@/components/documents/hr/departments/DepartmentDetail").then((m) => m.DepartmentDetail), { ssr: false, loading: DocLoading });
const PositionDetail = dynamic(() => import("@/components/documents/hr/positions/PositionDetail").then((m) => m.PositionDetail), { ssr: false, loading: DocLoading });
const ShiftDetail = dynamic(() => import("@/components/documents/hr/shifts/ShiftDetail").then((m) => m.ShiftDetail), { ssr: false, loading: DocLoading });
const PayrollDetail = dynamic(() => import("@/components/documents/hr/payroll/PayrollDetail").then((m) => m.PayrollDetail), { ssr: false, loading: DocLoading });
const TradingSaleDetail = dynamic(() => import("@/components/documents/trading/TradingSaleDetail").then((m) => m.TradingSaleDetail), { ssr: false, loading: DocLoading });
const TradingOrderDetail = dynamic(() => import("@/components/documents/trading/TradingOrderDetail").then((m) => m.TradingOrderDetail), { ssr: false, loading: DocLoading });
const TradingSettlementDetail = dynamic(() => import("@/components/documents/trading/TradingSettlementDetail").then((m) => m.TradingSettlementDetail), { ssr: false, loading: DocLoading });
const TradingImportDetail = dynamic(() => import("@/components/documents/trading/TradingImportDetail").then((m) => m.TradingImportDetail), { ssr: false, loading: DocLoading });
const TradingCatalogDetail = dynamic(() => import("@/components/documents/trading/TradingCatalogDetail").then((m) => m.TradingCatalogDetail), { ssr: false, loading: DocLoading });
const TradingYttLimitDetail = dynamic(() => import("@/components/documents/trading/TradingYttLimitDetail").then((m) => m.TradingYttLimitDetail), { ssr: false, loading: DocLoading });


// Document tab type → view. Keyed like DOCUMENT_VIEWS in lib/workspace/viewRoutes.ts;
// the Record type makes a missing tab type a compile error.
const DOCUMENT_COMPONENTS: Record<DocumentViewType, React.ComponentType<{ tab: DocumentTab }>> = {
  "work-order": WorkOrderDetail,
  "product-spec": ProductSpecDetail,
  "delivery-act": DeliveryActDetail,
  customer: CustomerDetail,
  supplier: SupplierDetail,
  "warehouse-receipt": WarehouseReceiptDetail,
  "warehouse-shipment": WarehouseShipmentDetail,
  "warehouse-movement": WarehouseMovementDetail,
  "warehouse-production-issue": WarehouseProductionIssueDetail,
  "warehouse-write-off": WarehouseWriteOffDetail,
  "warehouse-inventory": WarehouseInventoryDetail,
  "warehouse-stock": WarehouseStockDetail,
  "planning-slot": PlanningSlotDetail,
  "machine-detail": MachineDetail,
  "company-detail": CompanyDetail,
  "plant-detail": PlantDetail,
  "tariff-detail": TariffDetail,
  "user-detail": UserDetail,
  "employee-detail": EmployeeDetail,
  "department-detail": DepartmentDetail,
  "position-detail": PositionDetail,
  "shift-detail": ShiftDetail,
  "payroll-detail": PayrollDetail,
  "trading-sale": TradingSaleDetail,
  "trading-order": TradingOrderDetail,
  "trading-settlement": TradingSettlementDetail,
  "trading-import": TradingImportDetail,
  "trading-catalog": TradingCatalogDetail,
  "trading-ytt-limit": TradingYttLimitDetail,
};

export function Workspace({ children }: { children: React.ReactNode }) {
  const t = useTranslations("Workspace");
  const tMod = useTranslations("Modules");
  const {
    tabs,
    activeTabId,
    setActiveTab,
    closeTab,
    requestCloseTab,
    tabToConfirmClose,
    setTabToConfirmClose,
    setTabUnsaved,
    closeSavedTabs,
    closeAllDocumentTabs,
    pinRegistryTab,
    unpinRegistryTab,
    recentlyClosed,
    reopenClosedTab,
    openTab,
    activeModule,
    currentModule,
    isCreateWorkOrderOpen,
    setCreateWorkOrderOpen,
  } = useWorkspaceStore(
    useShallow((s) => ({ tabs: s.tabs, activeTabId: s.activeTabId, setActiveTab: s.setActiveTab, closeTab: s.closeTab, requestCloseTab: s.requestCloseTab, tabToConfirmClose: s.tabToConfirmClose, setTabToConfirmClose: s.setTabToConfirmClose, setTabUnsaved: s.setTabUnsaved, closeSavedTabs: s.closeSavedTabs, closeAllDocumentTabs: s.closeAllDocumentTabs, pinRegistryTab: s.pinRegistryTab, unpinRegistryTab: s.unpinRegistryTab, recentlyClosed: s.recentlyClosed, reopenClosedTab: s.reopenClosedTab, openTab: s.openTab, activeModule: s.activeModule, currentModule: s.currentModule, isCreateWorkOrderOpen: s.isCreateWorkOrderOpen, setCreateWorkOrderOpen: s.setCreateWorkOrderOpen }))
  );
  const activeTab = tabs.find((t) => t.id === activeTabId);

  const tabBarRef = React.useRef<HTMLDivElement>(null);
  const [maxVisibleTabs, setMaxVisibleTabs] = React.useState<number>(7);

  React.useEffect(() => {
    const el = tabBarRef.current;
    if (!el) return;

    const computeMaxTabs = () => {
      const width = el.clientWidth;
      if (width <= 0) return;
      // Reserve ~195px for sidebar trigger + quick new tab button + overflow dropdown trigger + notification + user avatar
      const availableForTabs = Math.max(200, width - 195);
      const calculated = Math.max(2, Math.floor(availableForTabs / 118));
      setMaxVisibleTabs((prev) => (prev !== calculated ? calculated : prev));
    };

    computeMaxTabs();
    const observer = new ResizeObserver(computeMaxTabs);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Split tabs into visible in the bar vs overflown, guaranteeing activeTab is always visible
  const { visibleTabs, overflowTabs } = React.useMemo(() => {
    if (tabs.length <= maxVisibleTabs) {
      return { visibleTabs: tabs, overflowTabs: [] as DocumentTab[] };
    }
    const slice = tabs.slice(0, maxVisibleTabs);
    const rest = tabs.slice(maxVisibleTabs);
    const activeInRestIdx = rest.findIndex((t) => t.id === activeTabId);
    if (activeInRestIdx !== -1 && slice.length > 0) {
      const swappedOut = slice[slice.length - 1];
      const activeItem = rest[activeInRestIdx];
      const nextVisible = [...slice.slice(0, slice.length - 1), activeItem];
      const nextOverflow = [
        swappedOut,
        ...rest.filter((_, idx) => idx !== activeInRestIdx),
      ];
      return { visibleTabs: nextVisible, overflowTabs: nextOverflow };
    }
    return { visibleTabs: slice, overflowTabs: rest };
  }, [tabs, maxVisibleTabs, activeTabId]);

  const hasOverflowUnsaved = overflowTabs.some((t) => t.isUnsaved);
  const savedDocTabsCount = tabs.filter((t) => t.type !== "registry" && !t.isUnsaved).length;
  const docTabsCount = tabs.filter((t) => t.type !== "registry").length;

  const getTabTitle = (tab: DocumentTab) => {
    if (tab.id === "registry-work-orders") {
      return `${tMod("work-orders")} (${tMod("registry")})`;
    }
    if (tab.id.startsWith("tab-")) {
      const parts = tab.id.split("-");
      const subId = parts.slice(2).join("-");
      if (subId && tMod.has(subId)) {
        return tMod(subId);
      }
    }
    if (tab.title) {
      // Strip legacy verbose prefixes like "Sotuv:", "Buyurtma:", "Akt-Sverka:", "Import:"
      let title = tab.title.replace(/^(Sotuv|Buyurtma|Akt-Sverka|Import):\s*/i, "");
      // Clean up internal draft tab titles so users never see cryptic "draft-shp-1794478466657..."
      if (title.startsWith("draft-shp-")) {
        const parts = title.split(":");
        title = parts.length > 1 && parts[1].trim()
          ? `Yangi chiqim: ${parts[1].trim()}`
          : "Yangi ombor chiqimi";
      } else if (title.startsWith("draft-wo-")) {
        title = "Yangi buyruq";
      } else if (title.startsWith("draft-rcv-")) {
        title = "Yangi kirim";
      } else if (title.startsWith("draft-")) {
        title = "Yangi hujjat";
      }
      return title;
    }
    return tab.title;
  };

  const handleCloseOthers = (keepId: string) => {
    tabs.forEach((t) => {
      if (t.id !== keepId && t.type !== "registry") requestCloseTab(t.id);
    });
  };

  const handleCloseToRight = (tabId: string) => {
    const idx = tabs.findIndex((t) => t.id === tabId);
    if (idx !== -1) {
      tabs.slice(idx + 1).forEach((t) => requestCloseTab(t.id));
    }
  };

  const handleNewQuickTab = () => {
    setCreateWorkOrderOpen(true);
  };

  const renderTabType = (tab: DocumentTab) => {
    if (tab.type === "registry") return <RegistryGridRenderer tab={tab} />;
    if (!isDocumentViewType(tab.type)) return null;
    const DocumentView = DOCUMENT_COMPONENTS[tab.type];
    return <DocumentView tab={tab} />;
  };

  return (
    <TooltipProvider delay={300}>
      <div className="flex-1 flex flex-col min-w-0 bg-zinc-100 dark:bg-zinc-900 overflow-hidden">
        {/* VS Code + 1C Document Tab Bar (Fluid Widths, No Scrollbar, Overflow Dropdown) */}
        <div
          ref={tabBarRef}
            className="flex items-end h-9 bg-zinc-200/90 dark:bg-zinc-950 px-1.5 gap-1 overflow-hidden no-scrollbar shrink-0 border-b border-zinc-300 dark:border-zinc-800 select-none"
          >
            {/* Sidebar Toggle Button */}
            <div className="flex items-center self-center shrink-0 mr-0.5 gap-1">
              <SidebarTrigger className="h-7 w-7 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-100 rounded-md hover:bg-zinc-300/80 dark:hover:bg-zinc-800 transition-colors" />
              <Separator orientation="vertical" className="h-4 bg-zinc-300 dark:bg-zinc-800" />
            </div>

            {/* Fluid Visible Tabs */}
            <div className="flex items-end flex-1 min-w-0 gap-1 overflow-hidden">
              {visibleTabs.map((tab) => {
                const isActive = activeTabId === tab.id;
                const isRegistry = tab.type === "registry";
                const canClose = !(isRegistry && tabs.length === 1);

                return (
                  <ContextMenu key={tab.id}>
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <ContextMenuTrigger asChild>
                            <div
                              onClick={() => setActiveTab(tab.id)}
                              onAuxClick={(e) => {
                                if (e.button === 1 && canClose) {
                                  e.preventDefault();
                                  requestCloseTab(tab.id);
                                }
                              }}
                              className={cn(
                                "group flex items-center gap-1.5 px-2.5 h-8 rounded-t-md text-xs cursor-pointer select-none border-t border-x relative transition-all duration-150 ease-in-out",
                                isActive || isRegistry
                                  ? "flex-1 min-w-[110px] max-w-[195px]"
                                  : "flex-1 min-w-[90px] max-w-[165px]",
                                isActive
                                  ? "bg-white dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 border-zinc-300 dark:border-zinc-800 font-medium shadow-xs"
                                  : "bg-zinc-200/60 dark:bg-zinc-950/60 text-zinc-600 dark:text-zinc-400 border-zinc-300/40 dark:border-zinc-800/40 hover:bg-white/70 dark:hover:bg-zinc-900/70 hover:text-zinc-950 dark:hover:text-zinc-100 hover:border-zinc-300/70 dark:hover:border-zinc-800/70"
                              )}
                            >
                              {/* Top blue accent bar on active tab */}
                              {isActive ? (
                                <div className="absolute top-0 left-0 right-0 h-[2.5px] bg-blue-600 dark:bg-blue-500 rounded-t-md pointer-events-none" />
                              ) : (
                                <div className="absolute top-0 left-0 right-0 h-[2px] bg-blue-500/40 rounded-t-md opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                              )}

                              {isRegistry ? (
                                tab.pinned ? (
                                  <Pin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                ) : (
                                  <Table className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                )
                              ) : (
                                <FileText className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                              )}

                              <span className="truncate flex-1 min-w-0 text-xs leading-tight font-sans tracking-tight">
                                {getTabTitle(tab)}
                              </span>

                              {tab.isUnsaved && (
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0"
                                  title={t("unsavedChanges")}
                                />
                              )}

                              {/* Close Tab Button (pinned tabs close from the menu) */}
                              {canClose && !tab.pinned && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    requestCloseTab(tab.id);
                                  }}
                                  className={cn(
                                    "p-0.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors shrink-0",
                                    isActive ? "flex" : "hidden group-hover:flex"
                                  )}
                                  title={`${t("close")} (Ctrl+W)`}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </ContextMenuTrigger>
                        }
                      />
                      <TooltipContent side="bottom" sideOffset={6} className="text-xs z-50">
                        {getTabTitle(tab)}
                      </TooltipContent>
                    </Tooltip>

                    <ContextMenuContent className="text-xs w-48">
                      {isRegistry && (
                        <>
                          <ContextMenuItem
                            onClick={() =>
                              tab.pinned ? unpinRegistryTab(tab.id) : pinRegistryTab(tab.id)
                            }
                          >
                            {tab.pinned ? t("unpinTab") : t("pinTab")}
                          </ContextMenuItem>
                          <ContextMenuSeparator />
                        </>
                      )}
                      {canClose && (
                        <ContextMenuItem onClick={() => requestCloseTab(tab.id)}>
                          {t("close")}
                        </ContextMenuItem>
                      )}
                      <ContextMenuItem onClick={() => handleCloseOthers(tab.id)}>
                        {t("closeOthers")}
                      </ContextMenuItem>
                      <ContextMenuItem onClick={() => handleCloseToRight(tab.id)}>
                        {t("closeToRight")}
                      </ContextMenuItem>
                      {savedDocTabsCount > 0 && (
                        <ContextMenuItem onClick={closeSavedTabs}>
                          {t("closeSaved")}
                        </ContextMenuItem>
                      )}
                      {docTabsCount > 0 && (
                        <ContextMenuItem
                          onClick={closeAllDocumentTabs}
                          className="text-destructive focus:text-destructive"
                        >
                          {t("closeAllDocs")}
                        </ContextMenuItem>
                      )}
                      <ContextMenuSeparator />
                      <ContextMenuItem onClick={() => navigator.clipboard.writeText(tab.id)}>
                        {t("copyDocId")}
                      </ContextMenuItem>
                    </ContextMenuContent>
                  </ContextMenu>
                );
              })}
            </div>

            {/* Right Action Controls: Quick New Document + Overflow / All Tabs Dropdown */}
            <div className="flex items-center self-center shrink-0 gap-1 ml-1">
              <button
                onClick={handleNewQuickTab}
                className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-zinc-300/80 dark:hover:bg-zinc-800 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                title={t("openNewOrder")}
              >
                <Plus className="w-4 h-4" />
              </button>

              {(tabs.length > 1 || recentlyClosed.length > 0) && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <button
                        type="button"
                        className={cn(
                          "h-7 px-2 flex items-center gap-1 rounded-md text-xs font-medium transition-colors cursor-pointer relative",
                          overflowTabs.length > 0
                            ? "bg-blue-600/10 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 hover:bg-blue-600/20 dark:hover:bg-blue-500/25 border border-blue-500/30"
                            : "hover:bg-zinc-300/80 dark:hover:bg-zinc-800 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-100"
                        )}
                        title={t("openTabs", { count: tabs.length })}
                      />
                    }
                  >
                    {overflowTabs.length > 0 ? (
                      <>
                        <span className="font-mono text-[11px] font-semibold">
                          +{overflowTabs.length}
                        </span>
                        {hasOverflowUnsaved && (
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0" />
                        )}
                        <ChevronDown className="w-3.5 h-3.5" />
                      </>
                    ) : (
                      <>
                        <Layers className="w-3.5 h-3.5" />
                        <ChevronDown className="w-3 h-3 opacity-70" />
                      </>
                    )}
                  </DropdownMenuTrigger>

                  <DropdownMenuContent align="end" sideOffset={6} className="w-64 text-xs">
                    <DropdownMenuGroup>
                      <DropdownMenuLabel className="text-[11px] font-semibold text-muted-foreground flex items-center justify-between">
                        <span>{t("openTabs", { count: tabs.length })}</span>
                        {overflowTabs.length > 0 && (
                          <span className="font-mono text-[10px] text-blue-600 dark:text-blue-400">
                            {t("overflowTabs", { count: overflowTabs.length })}
                          </span>
                        )}
                      </DropdownMenuLabel>
                      {tabs.map((tab) => {
                        const isActive = tab.id === activeTabId;
                        const isRegistry = tab.type === "registry";
                        const isOverflown = overflowTabs.some((o) => o.id === tab.id);
                        const canClose = !(isRegistry && tabs.length === 1);

                        return (
                          <DropdownMenuItem
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={cn(
                              "flex items-center gap-2 py-1.5 px-2 cursor-pointer group/item",
                              isActive && "bg-accent font-medium"
                            )}
                          >
                            {isRegistry ? (
                              tab.pinned ? (
                                <Pin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                              ) : (
                                <Table className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                              )
                            ) : (
                              <FileText className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            )}
                            <span className="flex-1 truncate text-xs">
                              {getTabTitle(tab)}
                            </span>
                            {isOverflown && !isActive && (
                              <span className="text-[9px] font-mono uppercase px-1 py-0.2 rounded bg-muted text-muted-foreground shrink-0">
                                hidden
                              </span>
                            )}
                            {tab.isUnsaved && (
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0"
                                title={t("unsavedChanges")}
                              />
                            )}
                            {isActive && (
                              <Check className="w-3.5 h-3.5 text-primary shrink-0" />
                            )}
                            {canClose && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  requestCloseTab(tab.id);
                                }}
                                className="p-0.5 rounded opacity-60 hover:opacity-100 hover:bg-muted text-muted-foreground hover:text-foreground transition-opacity shrink-0"
                                title={t("close")}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </DropdownMenuItem>
                        );
                      })}
                    </DropdownMenuGroup>

                    {recentlyClosed.length > 0 && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuGroup>
                          <DropdownMenuLabel className="text-[11px] font-semibold text-muted-foreground">
                            {t("recentlyClosed")}
                          </DropdownMenuLabel>
                          {recentlyClosed.slice(0, 5).map((closed) => (
                            <DropdownMenuItem
                              key={closed.id}
                              onClick={() => reopenClosedTab(closed.id)}
                              className="flex items-center gap-2 py-1.5 px-2 cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                              <span className="flex-1 truncate text-xs">{getTabTitle(closed)}</span>
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuGroup>
                      </>
                    )}

                    {(savedDocTabsCount > 0 || docTabsCount > 0) && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuGroup>
                          {savedDocTabsCount > 0 && (
                            <DropdownMenuItem
                              onClick={closeSavedTabs}
                              className="gap-2 text-xs cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5 text-muted-foreground" />
                              <span>{t("closeSaved")}</span>
                              <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                                {savedDocTabsCount}
                              </span>
                            </DropdownMenuItem>
                          )}
                          {docTabsCount > 0 && (
                            <DropdownMenuItem
                              onClick={closeAllDocumentTabs}
                              className="gap-2 text-xs text-destructive focus:text-destructive cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{t("closeAllDocs")}</span>
                              <span className="ml-auto font-mono text-[10px]">
                                {docTabsCount}
                              </span>
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuGroup>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              <Separator orientation="vertical" className="h-4 mx-0.5 bg-zinc-300 dark:bg-zinc-800" />
              {/* Notification System Popover */}
              <NotificationPanel />

              {/* User Avatar & Session Settings */}
              <UserNav />
            </div>
          </div>

      {/* Main Workspace Body */}
      <div className="flex-1 overflow-hidden relative">
        {tabs.map((tab) => (
          <TabContentWrapper key={tab.id} tabId={tab.id} tabType={tab.type} isActive={activeTabId === tab.id}>
            {renderTabType(tab)}
          </TabContentWrapper>
        ))}
        {tabs.length === 0 && children}
      </div>

      {/* Confirmation Dialog for Closing Tabs with Unsaved Changes */}
      <Dialog
        open={Boolean(tabToConfirmClose)}
        onOpenChange={(open) => {
          if (!open) setTabToConfirmClose(null);
        }}
      >
        <DialogContent className="sm:max-w-[490px] p-5 overflow-hidden">
          <DialogHeader className="gap-2">
            <div className="flex items-center gap-2.5 text-amber-600 dark:text-amber-500">
              <div className="w-8 h-8 rounded-full bg-amber-500/15 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              </div>
              <DialogTitle className="text-sm font-semibold text-foreground">
                {t("unsavedChangesTitle")}
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-muted-foreground pt-1 leading-relaxed">
              {t("unsavedChangesDescription", {
                title: tabToConfirmClose ? getTabTitle(tabToConfirmClose) : "",
              })}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="-mx-5 -mb-5 mt-2 flex flex-row items-center justify-end gap-2 p-3 bg-muted/40 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setTabToConfirmClose(null)}
              className="text-xs h-8 cursor-pointer shrink-0"
            >
              {t("cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                if (tabToConfirmClose) {
                  setTabUnsaved(tabToConfirmClose.id, false);
                  closeTab(tabToConfirmClose.id);
                  setTabToConfirmClose(null);
                }
              }}
              className="text-xs h-8 cursor-pointer shrink-0"
            >
              {t("discardAndClose")}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (tabToConfirmClose) {
                  window.dispatchEvent(
                    new CustomEvent("printgo:save-and-close", {
                      detail: { tabId: tabToConfirmClose.id },
                    })
                  );
                  setTabToConfirmClose(null);
                }
              }}
              className="text-xs h-8 bg-blue-600 hover:bg-blue-700 text-white font-medium cursor-pointer shrink-0 shadow-none"
            >
              {t("saveAndClose")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
    </TooltipProvider>
  );
}
