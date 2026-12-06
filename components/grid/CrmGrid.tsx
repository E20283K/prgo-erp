"use client";

import React, { useCallback, useState, useEffect, useMemo, useRef } from "react";
import { useRegistryState } from "@/hooks/use-registry-state";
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
  ExternalLink,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { useWorkspaceStore, CrmCustomerRecord } from "@/store/workspaceStore";
import { useShallow } from "zustand/react/shallow";
import { useTranslations } from "next-intl";
import { GLIDE_LIGHT_THEME, GLIDE_DARK_THEME } from "./DataGrid";
import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
} from "@/components/ui/context-menu";
import { LeadDetailModal, LeadRecord } from "@/components/crm/LeadDetailModal";
import {
  SupplierDetailModal,
  SUPPLIER_CATEGORY_LABELS,
} from "@/components/crm/SupplierDetailModal";
import type { SupplierRecord, SupplierCategory } from "@/lib/server/supplierService";

export type { LeadRecord, SupplierRecord };

interface CrmGridProps {
  type: string; // "customers" | "leads" | "suppliers"
}

export function CrmGrid({ type }: CrmGridProps) {
  const tCommon = useTranslations("Common");
  const {
    updateGridStats,
    theme,
    openTab,
    setModule,
    crmCustomers,
    clientSettlements,
    loadCrmCustomers,
    isCrmCustomersLoading,
    suppliers,
    loadSuppliers,
    isSuppliersLoading,
    upsertSupplierAsync,
    deleteSupplierAsync,
    deleteCustomerAsync,
    closeTab,
    addNotification,
  } = useWorkspaceStore(
    useShallow((s) => ({ updateGridStats: s.updateGridStats, theme: s.theme, openTab: s.openTab, setModule: s.setModule, crmCustomers: s.crmCustomers, clientSettlements: s.clientSettlements, loadCrmCustomers: s.loadCrmCustomers, isCrmCustomersLoading: s.isCrmCustomersLoading, suppliers: s.suppliers, loadSuppliers: s.loadSuppliers, isSuppliersLoading: s.isSuppliersLoading, upsertSupplierAsync: s.upsertSupplierAsync, deleteSupplierAsync: s.deleteSupplierAsync, deleteCustomerAsync: s.deleteCustomerAsync, closeTab: s.closeTab, addNotification: s.addNotification }))
  );
  const isDark = theme === "dark";

  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState<SupplierRecord | null>(null);

  const fetchLeads = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/crm/leads");
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          setLeads(json.data);
        }
      }
    } catch (e) {
      console.error("Failed to fetch CRM leads from server:", e);
    }
  }, []);

  useEffect(() => {
    if (type === "leads") {
      fetchLeads();
    } else if (type === "suppliers") {
      loadSuppliers();
    }
  }, [type, fetchLeads, loadSuppliers]);

  useEffect(() => {
    if (loadCrmCustomers) {
      loadCrmCustomers();
    }
  }, [loadCrmCustomers]);
  const [leadModalOpen, setLeadModalOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState<LeadRecord | null>(null);

  const customerRows = useMemo(() => {
    return crmCustomers.map((c) => {
      const settlement = clientSettlements.find(
        (s) =>
          s.customer.toLowerCase() === c.name.toLowerCase() ||
          s.customerTin === c.tin
      );
      return {
        ...c,
        image: c.logoUrl || "",
        balance: settlement ? settlement.closingBalance : 0,
      };
    });
  }, [crmCustomers, clientSettlements]);

  const { columns, rows } = useMemo(() => {
    if (type === "leads") {
      const cols: GridColumn[] = [
        { id: "id", title: "Lead ID", width: 95, icon: GridColumnIcon.HeaderReference },
        { id: "company", title: "Company / Brand", width: 210, icon: GridColumnIcon.HeaderString },
        { id: "contact", title: "Contact Person", width: 155, icon: GridColumnIcon.HeaderString },
        { id: "phone", title: "Phone", width: 145, icon: GridColumnIcon.HeaderString },
        { id: "productInterest", title: "Requested Print Spec", width: 290, icon: GridColumnIcon.HeaderString },
        { id: "estimatedOrderUsd", title: "Est. Value ($)", width: 120, icon: GridColumnIcon.HeaderNumber },
        { id: "source", title: "Lead Source", width: 135, icon: GridColumnIcon.HeaderLookup },
        { id: "manager", title: "Manager", width: 135, icon: GridColumnIcon.HeaderString },
        { id: "status", title: "Stage", width: 120, icon: GridColumnIcon.HeaderSingleValue },
      ];
      return { columns: cols, rows: leads };
    }

    if (type === "suppliers") {
      const cols: GridColumn[] = [
        { id: "image", title: "Rasm", width: 56, icon: GridColumnIcon.HeaderImage },
        { id: "code", title: "Ta'minotchi ID", width: 110, icon: GridColumnIcon.HeaderReference },
        { id: "name", title: "Ta'minotchi / Hamkor", width: 230, icon: GridColumnIcon.HeaderString },
        { id: "categoryLabel", title: "Yo'nalishi / Toifasi", width: 185, icon: GridColumnIcon.HeaderLookup },
        { id: "contactPerson", title: "Mas'ul shaxs", width: 145, icon: GridColumnIcon.HeaderString },
        { id: "phone", title: "Telefon", width: 140, icon: GridColumnIcon.HeaderString },
        { id: "tin", title: "STIR / INN", width: 110, icon: GridColumnIcon.HeaderCode },
        { id: "currentBalance", title: "Bizning qarzimiz (Saldo)", width: 155, icon: GridColumnIcon.HeaderNumber },
        { id: "paymentTerms", title: "To'lov shartlari", width: 160, icon: GridColumnIcon.HeaderString },
        { id: "status", title: "Holati", width: 100, icon: GridColumnIcon.HeaderSingleValue },
      ];
      const suppRows = suppliers.map((s) => ({
        ...s,
        image: s.logoUrl || "",
        categoryLabel: SUPPLIER_CATEGORY_LABELS[s.category]?.label || s.category,
      }));
      return { columns: cols, rows: suppRows };
    }

    // Default: "customers"
    const cols: GridColumn[] = [
      { id: "image", title: "Rasm", width: 56, icon: GridColumnIcon.HeaderImage },
      { id: "id", title: "Cust ID", width: 95, icon: GridColumnIcon.HeaderReference },
      { id: "name", title: "Company Name", width: 230, icon: GridColumnIcon.HeaderString },
      { id: "tin", title: "STIR / INN", width: 110, icon: GridColumnIcon.HeaderCode },
      { id: "contactPerson", title: "Contact Person", width: 165, icon: GridColumnIcon.HeaderString },
      { id: "phone", title: "Phone", width: 145, icon: GridColumnIcon.HeaderString },
      { id: "paymentTerms", title: "Payment Terms", width: 185, icon: GridColumnIcon.HeaderString },
      { id: "balance", title: "Balance ($)", width: 125, icon: GridColumnIcon.HeaderNumber },
      { id: "manager", title: "Account Manager", width: 140, icon: GridColumnIcon.HeaderString },
      { id: "status", title: "Status", width: 105, icon: GridColumnIcon.HeaderSingleValue },
    ];
    return { columns: cols, rows: customerRows };
  }, [type, customerRows, leads, suppliers]);

  const [searchFilter, setSearchFilter] = useRegistryState("searchFilter", "");
  const searchInputRef = useFindShortcut();
  const [statusFilter, setStatusFilter] = useRegistryState<string>("statusFilter", "ALL");
  const [selection, setSelection] = useState<GridSelection>({
    columns: CompactSelection.empty(),
    rows: CompactSelection.empty(),
  });

  const filteredRows = useMemo(() => {
    return rows.filter((r: any) => {
      const searchStr = Object.values(r).join(" ").toLowerCase();
      const matchesSearch = !searchFilter || searchStr.includes(searchFilter.toLowerCase());
      const matchesStatus = statusFilter === "ALL" || r.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [rows, searchFilter, statusFilter]);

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

  const mouseCoordsRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const getCursorCardPosition = useCallback((clientX: number, clientY: number) => {
    const cardWidth = 340;
    const cardHeight = 340;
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
    name?: string;
    x: number;
    y: number;
  } | null>(null);

  const onItemHovered = useCallback(
    (args: GridMouseEventArgs) => {
      if (args.kind === "cell") {
        const [col, row] = args.location;
        const column = columns[col];
        if (column?.id === "image" || column?.id === "logoUrl") {
          const rowData: any = filteredRows[row];
          const photo = String(rowData?.logoUrl || rowData?.image || "").trim();
          if (photo) {
            let clientX = mouseCoordsRef.current.x;
            let clientY = mouseCoordsRef.current.y;
            if (clientX === 0 && clientY === 0 && typeof document !== "undefined") {
              const container = document.getElementById("crm-grid-root");
              const rect = container?.getBoundingClientRect();
              if (rect) {
                clientX = rect.left + ((args as any).localEventX ?? 20);
                clientY = rect.top + ((args as any).localEventY ?? 20);
              }
            }

            const { x, y } = getCursorCardPosition(clientX, clientY);

            setHoveredPreview({
              url: photo,
              name: rowData?.name || rowData?.company,
              x,
              y,
            });
            return;
          }
        }
      }
      setHoveredPreview(null);
    },
    [columns, filteredRows, getCursorCardPosition]
  );

  const getContent = useCallback(
    (cell: Item): GridCell => {
      const [col, row] = cell;
      const rowData: any = filteredRows[row];
      if (!rowData) {
        return { kind: GridCellKind.Text, data: "", displayData: "", allowOverlay: false };
      }

      const column = columns[col];
      const colId = column?.id || "";
      const val = rowData[colId];

      if (colId === "image" || colId === "logoUrl") {
        const photo = String(rowData.logoUrl || rowData.image || "").trim();
        return {
          kind: GridCellKind.Image,
          data: photo ? [photo] : [],
          displayData: photo ? [photo] : [],
          allowOverlay: false,
          rounding: 4,
          contentAlign: "center",
        };
      }

      if (colId === "id" || colId === "code" || colId === "tin" || colId === "contractNo") {
        return {
          kind: GridCellKind.Text,
          data: String(val ?? ""),
          displayData: String(val ?? ""),
          allowOverlay: false,
          themeOverride: {
            textDark: isDark ? "#60a5fa" : "#2563eb",
            baseFontStyle: "600 12px monospace",
          },
        };
      }

      if (column.id === "balance" || column.id === "currentBalance") {
        const num = Number(val ?? 0);
        const curr = rowData.currency || (column.id === "currentBalance" ? "UZS" : "USD");
        const formatted =
          curr === "UZS"
            ? `${num.toLocaleString("uz-UZ")} UZS`
            : num > 0
            ? `+$${num.toLocaleString("en-US", { minimumFractionDigits: 2 })}`
            : num < 0
            ? `-$${Math.abs(num).toLocaleString("en-US", { minimumFractionDigits: 2 })}`
            : "$0.00";
        return {
          kind: GridCellKind.Number,
          data: num,
          displayData: formatted,
          allowOverlay: false,
          contentAlign: "right",
          themeOverride: {
            textDark: isDark
              ? num > 0
                ? "#f87171"
                : num < 0
                ? "#4ade80"
                : "#a1a1aa"
              : num > 0
              ? "#dc2626"
              : num < 0
              ? "#15803d"
              : "#52525b",
            baseFontStyle: "700 12px monospace",
          },
        };
      }

      if (column.id === "estimatedOrderUsd") {
        const num = Number(val ?? 0);
        return {
          kind: GridCellKind.Number,
          data: num,
          displayData: `$${num.toLocaleString("en-US")}`,
          allowOverlay: false,
          contentAlign: "right",
          themeOverride: {
            textDark: isDark ? "#4ade80" : "#15803d",
            baseFontStyle: "600 12px monospace",
          },
        };
      }

      if (column.id === "status") {
        const isGood =
          val === "VIP" || val === "Active" || val === "Qualified" || val === "Converted";
        const isBad = val === "Blocked";
        return {
          kind: GridCellKind.Text,
          data: String(val ?? ""),
          displayData: String(val ?? ""),
          allowOverlay: false,
          themeOverride: {
            textDark: isDark
              ? isGood
                ? "#4ade80"
                : isBad
                ? "#f87171"
                : "#facc15"
              : isGood
              ? "#15803d"
              : isBad
              ? "#b91c1c"
              : "#a16207",
            baseFontStyle: "600 12px sans-serif",
          },
        };
      }

      return {
        kind: typeof val === "number" ? GridCellKind.Number : GridCellKind.Text,
        data: val ?? "",
        displayData: String(val ?? ""),
        allowOverlay: true,
        contentAlign: typeof val === "number" ? "right" : "left",
      };
    },
    [filteredRows, columns, isDark]
  );

  const availableStatuses = useMemo(() => {
    const statuses = new Set<string>();
    rows.forEach((r: any) => {
      if (r.status) statuses.add(r.status);
    });
    return Array.from(statuses);
  }, [rows]);

  const handleOpenRow = (rowIndex: number) => {
    const rowData: any = filteredRows[rowIndex];
    if (!rowData) return;

    if (type === "leads") {
      setSelectedLead({ ...rowData });
      setLeadModalOpen(true);
    } else if (type === "suppliers") {
      openTab({
        id: rowData.id,
        title: `${rowData.code || rowData.id}: ${rowData.name}`,
        type: "supplier",
        module: "crm",
        activeLevel3Tab: "overview",
        documentData: rowData,
      });
    } else {
      const custRecord: CrmCustomerRecord = {
        ...rowData,
        id: rowData.id,
        name: rowData.name,
        tin: rowData.tin,
        industry: rowData.industry,
        contactPerson: rowData.contactPerson,
        phone: rowData.phone,
        email: rowData.email,
        contractNo: rowData.contractNo,
        paymentTerms: rowData.paymentTerms,
        manager: rowData.manager,
        status: rowData.status,
        logoUrl: rowData.logoUrl,
      };
      openTab({
        id: custRecord.id,
        title: `${custRecord.id}: ${custRecord.name}`,
        type: "customer",
        module: "crm",
        activeLevel3Tab: "overview",
        documentData: custRecord,
      });
    }
  };

  const handleCreateNew = () => {
    if (type === "leads") {
      const nextNum = 1001 + leads.length;
      setSelectedLead({
        id: `LD-${nextNum}`,
        company: "",
        tin: "",
        contact: "",
        phone: "",
        email: "",
        productInterest: "",
        estimatedOrderUsd: 2500,
        source: "Instagram / Website",
        manager: "Elena Voronina",
        notes: "",
        status: "New",
      });
      setLeadModalOpen(true);
    } else if (type === "suppliers") {
      const draftId = `draft-supp-${Date.now()}`;
      const nextCode = `SUP-${101 + suppliers.length}`;
      const newSupp: SupplierRecord = {
        id: draftId,
        code: nextCode,
        name: "",
        category: "raw_materials",
        tin: "",
        contactPerson: "",
        phone: "",
        openingBalance: 0,
        currentBalance: 0,
        currency: "UZS",
        paymentTerms: "100% Shartnoma bo'yicha",
        status: "Active",
      };
      openTab({
        id: draftId,
        title: `Yangi ta'minotchi: ${nextCode}`,
        type: "supplier",
        module: "crm",
        isUnsaved: false,
        activeLevel3Tab: "overview",
        documentData: newSupp,
      });
    } else {
      const draftId = `draft-cust-${Date.now()}`;
      const newCust: CrmCustomerRecord = {
        id: draftId,
        name: "",
        tin: "",
        industry: "",
        contactPerson: "",
        phone: "",
        email: "",
        contractNo: "",
        paymentTerms: "",
        manager: "",
        status: "New",
        contacts: [],
        contracts: [],
      };
      openTab({
        id: draftId,
        title: "Yangi Mijoz (Qoralama)",
        type: "customer",
        module: "crm",
        isUnsaved: false,
        activeLevel3Tab: "overview",
        documentData: newCust,
      });
    }
  };

  const handleOpenSelected = () => {
    const indices = selection.rows.toArray();
    if (indices.length > 0) {
      handleOpenRow(indices[0]);
    } else if (filteredRows.length > 0) {
      handleOpenRow(0);
    }
  };

  const handleSaveLead = async (leadToSave: LeadRecord) => {
    if (!leadToSave || !leadToSave.company.trim()) return;
    setLeads((prev) => {
      const exists = prev.some((l) => l.id === leadToSave.id);
      return exists
        ? prev.map((l) => (l.id === leadToSave.id ? leadToSave : l))
        : [leadToSave, ...prev];
    });
    addNotification({
      title: `Lid saqlandi (${leadToSave.id})`,
      description: `${leadToSave.company} (${leadToSave.status})`,
      severity: "success",
    });
    setLeadModalOpen(false);

    try {
      await fetch("/api/v1/crm/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(leadToSave),
      });
      fetchLeads();
    } catch (e) {
      console.error("Failed to persist lead to DB:", e);
    }
  };

  const deleteLeadRequest = async (leadId: string) => {
    const res = await fetch(`/api/v1/crm/leads/${encodeURIComponent(leadId)}`, { method: "DELETE" });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      throw new Error(json?.error || `Lidni o'chirib bo'lmadi (HTTP ${res.status})`);
    }
    setLeads((prev) => prev.filter((l) => l.id !== leadId));
  };

  const handleDeleteLead = async (leadId: string) => {
    try {
      await deleteLeadRequest(leadId);
      addNotification({ title: `Lid o'chirildi (${leadId})`, severity: "info" });
      setLeadModalOpen(false);
    } catch (e) {
      addNotification({
        title: "O'chirib bo'lmadi",
        description: e instanceof Error ? e.message : String(e),
        severity: "error",
      });
    }
  };

  const handleSaveSupplier = async (suppToSave: Partial<SupplierRecord>) => {
    if (!suppToSave || !suppToSave.name?.trim()) return;
    await upsertSupplierAsync(suppToSave);
    addNotification({
      title: `Ta'minotchi saqlandi (${suppToSave.code || suppToSave.name})`,
      severity: "success",
    });
    setSupplierModalOpen(false);
  };

  const handleDeleteSupplier = async (supplierId: string) => {
    try {
      await deleteSupplierAsync(supplierId);
      closeTab(supplierId);
      addNotification({ title: "Ta'minotchi o'chirildi", severity: "info" });
      setSupplierModalOpen(false);
    } catch (e) {
      addNotification({
        title: "O'chirib bo'lmadi",
        description: e instanceof Error ? e.message : String(e),
        severity: "error",
      });
    }
  };

  // Grid bulk delete
  const [deleteTargets, setDeleteTargets] = useState<any[]>([]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const getSelectedRowData = (): any[] => {
    let indices = selection.rows.toArray();
    if (indices.length === 0 && selection.current?.cell) {
      indices = [selection.current.cell[1]];
    }
    return indices.map((i) => filteredRows[i]).filter(Boolean);
  };

  const requestDeleteSelected = () => {
    const targets = getSelectedRowData();
    if (targets.length > 0) {
      setDeleteTargets(targets);
      setDeleteOpen(true);
    }
  };

  const rowLabel = (r: any) =>
    type === "leads" ? `${r.id} ${r.company || ""}`.trim() : `${r.code || r.id} ${r.name || ""}`.trim();

  const handleConfirmDelete = async () => {
    if (deleteTargets.length === 0) return;
    setIsDeleting(true);
    const failed: string[] = [];
    let okCount = 0;
    for (const r of deleteTargets) {
      try {
        if (type === "leads") {
          await deleteLeadRequest(r.id);
        } else if (type === "suppliers") {
          await deleteSupplierAsync(r.id);
        } else {
          await deleteCustomerAsync(r.dbId || r.id);
        }
        closeTab(r.id);
        okCount++;
      } catch (e) {
        failed.push(e instanceof Error ? e.message : String(e));
      }
    }
    setIsDeleting(false);
    setDeleteOpen(false);
    setSelection({ columns: CompactSelection.empty(), rows: CompactSelection.empty() });

    if (okCount > 0) {
      addNotification({ title: `${okCount} ta yozuv o'chirildi`, severity: "info" });
    }
    if (failed.length > 0) {
      addNotification({
        title: `${failed.length} ta yozuv o'chirilmadi`,
        description: failed.join("; "),
        severity: "error",
      });
    }
  };

  const handleConvertLeadToOrder = async (lead: LeadRecord) => {
    // The server makes the lead a real CRM client (or links an existing one); the order draft
    // then opens for that client with only what the lead holds.
    let client: { id: string; code: string; name: string } | null = null;
    try {
      const res = await fetch(`/api/v1/crm/leads/${encodeURIComponent(lead.id)}/convert`, { method: "POST" });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        addNotification({
          title: "Lid mijozga aylantirilmadi",
          description: body?.error || "Server xatosi",
          severity: "error",
        });
        return;
      }
      client = body.client;
    } catch (e) {
      console.error("Failed to convert lead:", e);
      addNotification({ title: "Lid mijozga aylantirilmadi", description: "Server bilan aloqa yo'q", severity: "error" });
      return;
    }
    if (!client) return;

    setLeads((prev) => prev.map((l) => (l.id === lead.id ? { ...l, status: "Converted" } : l)));
    await useWorkspaceStore.getState().loadCrmCustomers();

    const draftId = `draft-wo-${Date.now()}`;
    openTab({
      id: draftId,
      title: `Yangi buyruq: ${client.name}`,
      type: "work-order",
      module: "production",
      isUnsaved: true,
      activeLevel3Tab: "overview",
      documentData: {
        id: draftId,
        docNo: "",
        clientId: client.id,
        customer: client.name,
        product: lead.productInterest || "",
        department: "Offset",
        quantity: 0,
        unit: "pcs",
        status: "Draft",
        priority: "Normal",
        notes: lead.notes || "",
      },
    });

    addNotification({
      title: `Lid mijozga aylantirildi (${client.code})`,
      description: `${client.name} uchun buyurtma qoralamasi ochildi.`,
      severity: "success",
      link: { module: "crm", subModule: "customers" },
    });

    setLeadModalOpen(false);
  };

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div className="w-full h-full bg-card flex flex-col select-none overflow-hidden">
            {/* Toolbar */}
            <div className="h-10 border-b border-border bg-card px-3 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-1.5">
                <Button
                  onClick={handleCreateNew}
                  size="sm"
                  className="h-7 px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs gap-1 shadow-none rounded"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {type === "leads"
                      ? "New Lead"
                      : type === "suppliers"
                      ? "Yangi Ta'minotchi"
                      : "New Customer"}
                  </span>
                </Button>
                <Separator orientation="vertical" className="h-4 mx-1" />

                {/* Status Filters */}
                {availableStatuses.length > 0 && (
                  <div className="flex items-center bg-muted p-0.5 rounded text-[11px] font-medium">
                    <button
                      onClick={() => setStatusFilter("ALL")}
                      className={`px-2 py-0.5 rounded transition-colors ${
                        statusFilter === "ALL"
                          ? "bg-background text-foreground font-semibold shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      ALL
                    </button>
                    {availableStatuses.map((status) => (
                      <button
                        key={status}
                        onClick={() => setStatusFilter(status)}
                        className={`px-2 py-0.5 rounded transition-colors ${
                          statusFilter === status
                            ? "bg-background text-foreground font-semibold shadow-xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative w-56">
                  <Search className="absolute left-2 top-1.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    ref={searchInputRef}
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    placeholder={`Search ${type} (Name, STIR, Phone)...`}
                    className="pl-7 h-7 text-xs bg-background border-input rounded"
                  />
                </div>
                {selection.rows.length > 0 && (
                  <Button
                    onClick={requestDeleteSelected}
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1" />
                    <span>O&apos;chirish ({selection.rows.length})</span>
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <Download className="w-3.5 h-3.5 mr-1" />
                  <span>{tCommon("export")}</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                >
                  <Printer className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            {/* Grid */}
            <div
              className="flex-1 w-full h-full relative"
              id="crm-grid-root"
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
                columns={columns}
                rows={filteredRows.length}
                rowMarkers="both"
                width="100%"
                height="100%"
                smoothScrollX={true}
                smoothScrollY={true}
                gridSelection={selection}
                onGridSelectionChange={setSelection}
                onCellActivated={(cell) => handleOpenRow(cell[1])}
                onDelete={() => {
                  requestDeleteSelected();
                  return false;
                }}
                onItemHovered={onItemHovered}
                rowHeight={30}
                headerHeight={32}
                freezeColumns={type === "leads" ? 1 : 2}
                theme={isDark ? GLIDE_DARK_THEME : GLIDE_LIGHT_THEME}
              />

              {/* Hover Image Preview (Full format image only) */}
              {hoveredPreview && (
                <div
                  style={{ left: `${hoveredPreview.x}px`, top: `${hoveredPreview.y}px` }}
                  className="fixed z-50 pointer-events-none rounded-lg bg-popover/95 backdrop-blur-xs border border-border shadow-2xl p-1.5 animate-in fade-in-0 zoom-in-95 duration-75 max-w-[340px] max-h-[340px] flex flex-col items-center justify-center overflow-hidden"
                >
                  <img
                    src={hoveredPreview.url}
                    alt={hoveredPreview.name || "Mijoz logotipi"}
                    className="max-w-[320px] max-h-[300px] w-auto h-auto object-contain rounded select-none bg-background p-1"
                  />
                  {hoveredPreview.name && (
                    <div className="mt-1 text-[11px] font-semibold text-foreground truncate max-w-[300px] text-center">
                      {hoveredPreview.name}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-56 text-xs">
          <ContextMenuItem onClick={handleOpenSelected} className="gap-2">
            <ExternalLink className="w-3.5 h-3.5 text-blue-500" />
            <span>
              {type === "leads"
                ? "Lidni ko'rish / ochish"
                : type === "suppliers"
                ? "Ta'minotchini ko'rish / ochish"
                : "Mijozni ochish"}{" "}
              (F12)
            </span>
          </ContextMenuItem>
          <ContextMenuItem onClick={handleCreateNew} className="gap-2">
            <Plus className="w-3.5 h-3.5 text-emerald-500" />
            <span>
              {type === "leads"
                ? "Yangi lid qo'shish"
                : type === "suppliers"
                ? "Yangi ta'minotchi qo'shish"
                : "Yangi mijoz qo'shish"}{" "}
              (Ins)
            </span>
          </ContextMenuItem>
          {type === "leads" && (
            <>
              <ContextMenuSeparator />
              <ContextMenuItem
                onClick={() => {
                  const indices = selection.rows.toArray();
                  const targetRow = indices.length > 0 ? (filteredRows[indices[0]] as LeadRecord) : null;
                  if (targetRow) handleConvertLeadToOrder(targetRow);
                }}
                disabled={selection.rows.length === 0}
                className="gap-2 text-emerald-600"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Buyurtmaga aylantirish</span>
              </ContextMenuItem>
            </>
          )}
          <ContextMenuSeparator />
          <ContextMenuItem
            onClick={requestDeleteSelected}
            disabled={selection.rows.length === 0 && !selection.current}
            className="gap-2 text-destructive focus:text-destructive"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>O&apos;chirish (Del)</span>
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      <AlertDialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setDeleteOpen(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {type === "leads" ? "Lidni o'chirish" : type === "suppliers" ? "Ta'minotchini o'chirish" : "Mijozni o'chirish"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTargets.length === 1
                ? `${rowLabel(deleteTargets[0])} butunlay o'chiriladi. Qaytarib bo'lmaydi.`
                : `${deleteTargets.length} ta yozuv butunlay o'chiriladi. Qaytarib bo'lmaydi.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Bekor qilish</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="bg-destructive hover:bg-destructive/90 text-white gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>O&apos;chirish</span>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Separate Compact Modal Window for Viewing and Managing Leads */}
      <LeadDetailModal
        open={leadModalOpen}
        onOpenChange={setLeadModalOpen}
        lead={selectedLead}
        onSave={handleSaveLead}
        onConvertToOrder={handleConvertLeadToOrder}
        onDelete={handleDeleteLead}
      />

      {/* Supplier & Partner Detail Modal */}
      <SupplierDetailModal
        open={supplierModalOpen}
        onOpenChange={setSupplierModalOpen}
        supplier={selectedSupplier}
        onSave={handleSaveSupplier}
        onDelete={handleDeleteSupplier}
      />
    </>
  );
}
