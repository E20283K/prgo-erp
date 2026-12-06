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
import { useTranslations } from "next-intl";
import { useWorkspaceStore } from "@/store/workspaceStore";
import { useShallow } from "zustand/react/shallow";
import { PlantRecord } from "@/components/documents/plant/types";
import { SystemUserRecord } from "@/components/documents/user/types";
import { TariffRecord } from "@/components/documents/tariff/types";
import { createEmptyUser } from "@/components/documents/user/data";
import { GLIDE_LIGHT_THEME, GLIDE_DARK_THEME } from "./DataGrid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFindShortcut } from "@/hooks/use-find-shortcut";
import { MoneyInput } from "@/components/ui/money-input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ContextMenu, ContextMenuTrigger } from "@/components/ui/context-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Search,
  Download,
  Printer,
  ExternalLink,
  Plus,
  Building,
  Shield,
  Coins,
  Save,
} from "lucide-react";

interface SettingsGridProps {
  type: "plants" | "users" | "tariffs" | "companies";
}

interface SettingsRow {
  id: string;
  code?: string;
  name?: string;
  fullName?: string;
  operationName?: string;
  branchType?: string;
  tin?: string;
  director?: string;
  shiftRegime?: string;
  machinesCount?: number;
  address?: string;
  email?: string;
  role?: string;
  department?: string;
  accessLevel?: string;
  category?: string;
  machineOrDept?: string;
  unit?: string;
  rateUsd?: number;
  setupFeeUsd?: number;
  pieceworkRateUsd?: number;
  vatRate?: number;
  status?: string;
  [key: string]: unknown;
}

export function SettingsGrid({ type }: SettingsGridProps) {
  const tCommon = useTranslations("Common");
  const tMod = useTranslations("Modules");
  const {
    updateGridStats,
    theme,
    openTab,
    plants,
    upsertPlant,
    openNewPlantTab,
    fetchPlants,
    savePlantToDb,
    users,
    upsertUser,
    fetchUsers,
    tariffs,
    fetchTariffs,
    companiesList,
    loadCompanies,
    openNewCompanyTab,
    openNewTariffTab,
    saveTariffToDb,
    upsertTariff,
  } = useWorkspaceStore(
    useShallow((s) => ({ updateGridStats: s.updateGridStats, theme: s.theme, openTab: s.openTab, plants: s.plants, upsertPlant: s.upsertPlant, openNewPlantTab: s.openNewPlantTab, fetchPlants: s.fetchPlants, savePlantToDb: s.savePlantToDb, users: s.users, upsertUser: s.upsertUser, fetchUsers: s.fetchUsers, tariffs: s.tariffs, fetchTariffs: s.fetchTariffs, companiesList: s.companiesList, loadCompanies: s.loadCompanies, openNewCompanyTab: s.openNewCompanyTab, openNewTariffTab: s.openNewTariffTab, saveTariffToDb: s.saveTariffToDb, upsertTariff: s.upsertTariff }))
  );
  const isDark = theme === "dark";

  useEffect(() => {
    if (type === "users") {
      fetchUsers();
    } else if (type === "plants") {
      fetchPlants();
    } else if (type === "tariffs") {
      fetchTariffs();
    } else if (type === "companies") {
      loadCompanies();
    }
  }, [type, fetchUsers, fetchPlants, fetchTariffs, loadCompanies]);

  const [searchFilter, setSearchFilter] = useRegistryState("searchFilter", "");
  const searchInputRef = useFindShortcut();
  const [statusFilter, setStatusFilter] = useRegistryState<string>("statusFilter", "ALL");
  const [selection, setSelection] = useState<GridSelection>({
    columns: CompactSelection.empty(),
    rows: CompactSelection.empty(),
  });

  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Editable draft state inside drawer
  const [editRateUsd, setEditRateUsd] = useState<string>("");
  const [editSetupUsd, setEditSetupUsd] = useState<string>("");
  const [editName, setEditName] = useState<string>("");

  const { columns, rows } = useMemo(() => {
    let cols: GridColumn[] = [];
    let dataRows: SettingsRow[] = [];

    if (type === "companies") {
      cols = [
        { id: "code", title: "Kodi", width: 110, icon: GridColumnIcon.HeaderReference },
        { id: "name", title: "Kompaniya Nomi", width: 230, icon: GridColumnIcon.HeaderString },
        { id: "legalType", title: "Yuridik Turi", width: 115, icon: GridColumnIcon.HeaderSingleValue },
        { id: "inn", title: "STIR (INN)", width: 115, icon: GridColumnIcon.HeaderReference },
        { id: "bankAccount", title: "Hisob-raqam", width: 180, icon: GridColumnIcon.HeaderReference },
        { id: "status", title: "Holati", width: 100, icon: GridColumnIcon.HeaderSingleValue },
      ];
      dataRows = (companiesList || []) as unknown as SettingsRow[];
    } else if (type === "plants") {
      cols = [
        { id: "code", title: "Kodi", width: 95, icon: GridColumnIcon.HeaderReference },
        { id: "name", title: "Tashkilot / Korxona / Sex nomi", width: 280, icon: GridColumnIcon.HeaderString },
        { id: "branchType", title: "Tashkiliy maqomi / Yo'nalishi", width: 230, icon: GridColumnIcon.HeaderLookup },
        { id: "tin", title: "STIR / INN", width: 110, icon: GridColumnIcon.HeaderReference },
        { id: "director", title: "Rahbar / Mas'ul", width: 160, icon: GridColumnIcon.HeaderString },
        { id: "shiftRegime", title: "Ish tartibi", width: 160, icon: GridColumnIcon.HeaderString },
        { id: "machinesCount", title: "Uskunalar", width: 85, icon: GridColumnIcon.HeaderNumber },
        { id: "address", title: "Manzil / Joylashuv", width: 240, icon: GridColumnIcon.HeaderString },
        { id: "status", title: "Holati", width: 100, icon: GridColumnIcon.HeaderSingleValue },
      ];
      dataRows = plants as unknown as SettingsRow[];
    } else if (type === "users") {
      cols = [
        { id: "avatar", title: "Avatar", width: 64, icon: GridColumnIcon.HeaderImage },
        { id: "fullName", title: "Employee Name", width: 220, icon: GridColumnIcon.HeaderString },
        { id: "email", title: "Login / Email", width: 200, icon: GridColumnIcon.HeaderString },
        { id: "role", title: "Position / Role", width: 200, icon: GridColumnIcon.HeaderLookup },
        { id: "department", title: "Department", width: 165, icon: GridColumnIcon.HeaderString },
        { id: "accessLevel", title: "1C Access Profile", width: 220, icon: GridColumnIcon.HeaderString },
        { id: "plant", title: "Assigned Branch", width: 240, icon: GridColumnIcon.HeaderString },
        { id: "status", title: "Status", width: 105, icon: GridColumnIcon.HeaderSingleValue },
      ];
      dataRows = users.map((u) => ({
        ...u,
        accessLevel: u.role || "Operator",
      })) as unknown as SettingsRow[];
    } else {
      cols = [
        { id: "code", title: "Tariff Code", width: 105, icon: GridColumnIcon.HeaderReference },
        { id: "category", title: "Process Group", width: 165, icon: GridColumnIcon.HeaderLookup },
        { id: "operationName", title: "Operation / Normative Tariff", width: 280, icon: GridColumnIcon.HeaderString },
        { id: "machineOrDept", title: "Equipment / Line", width: 200, icon: GridColumnIcon.HeaderString },
        { id: "unit", title: "Calc Unit", width: 145, icon: GridColumnIcon.HeaderString },
        { id: "rateUsd", title: "Rate ($ USD)", width: 110, icon: GridColumnIcon.HeaderNumber },
        { id: "setupFeeUsd", title: "Make-Ready ($)", width: 115, icon: GridColumnIcon.HeaderNumber },
        { id: "pieceworkRateUsd", title: "Sdelka ($)", width: 105, icon: GridColumnIcon.HeaderNumber },
        { id: "vatRate", title: "VAT (%)", width: 85, icon: GridColumnIcon.HeaderNumber },
        { id: "status", title: "Status", width: 105, icon: GridColumnIcon.HeaderSingleValue },
      ];
      dataRows = tariffs as unknown as SettingsRow[];
    }

    return { columns: cols, rows: dataRows };
  }, [type, plants, users, tariffs, companiesList]);

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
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

  const availableStatuses = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => {
      if (r.status) s.add(r.status);
    });
    return Array.from(s);
  }, [rows]);

  // Avatar ustiga sichqoncha olib borilganda katta rasm (Work Orders jadvalidagi kabi)
  const mouseCoordsRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoveredPreview, setHoveredPreview] = useState<{ url: string; x: number; y: number } | null>(null);

  const getPreviewPosition = useCallback((clientX: number, clientY: number) => {
    const size = 320;
    let x = clientX + 16;
    let y = clientY + 12;
    if (typeof window !== "undefined") {
      if (x + size > window.innerWidth - 16) x = clientX - size - 16;
      if (x < 16) x = 16;
      if (y + size > window.innerHeight - 16) y = clientY - size - 12;
      if (y < 16) y = 16;
    }
    return { x, y };
  }, []);

  const onItemHovered = useCallback(
    (args: GridMouseEventArgs) => {
      if (type === "users" && args.kind === "cell") {
        const [col, row] = args.location;
        if (columns[col]?.id === "avatar") {
          const url = (filteredRows[row] as any)?.avatar;
          if (typeof url === "string" && url) {
            const { x, y } = getPreviewPosition(mouseCoordsRef.current.x, mouseCoordsRef.current.y);
            setHoveredPreview({ url, x, y });
            return;
          }
        }
      }
      setHoveredPreview(null);
    },
    [type, columns, filteredRows, getPreviewPosition]
  );

  const getContent = useCallback(
    (cell: Item): GridCell => {
      const [col, row] = cell;
      const rowData = filteredRows[row];
      if (!rowData) {
        return { kind: GridCellKind.Text, data: "", displayData: "", allowOverlay: false };
      }

      const column = columns[col];
      const val = rowData[column.id as keyof typeof rowData];

      if (column.id === "code") {
        const codeVal = (rowData as any).code || rowData.id;
        return {
          kind: GridCellKind.Text,
          data: String(codeVal),
          displayData: String(codeVal),
          allowOverlay: false,
          themeOverride: {
            baseFontStyle: "600 12px monospace",
          },
        };
      }

      if (column.id === "avatar") {
        const avatarUrl = typeof val === "string" ? val : "";
        if (avatarUrl) {
          return {
            kind: GridCellKind.Image,
            data: [avatarUrl],
            displayData: [avatarUrl],
            rounding: 3,
            allowOverlay: false,
            readonly: true,
          };
        }
        // Rasm yo'q: bosh harflar
        const initials = String((rowData as any).initials || "");
        return {
          kind: GridCellKind.Text,
          data: initials,
          displayData: initials,
          allowOverlay: false,
          contentAlign: "center",
          themeOverride: {
            textDark: isDark ? "#a1a1aa" : "#71717a",
            baseFontStyle: "600 11px sans-serif",
          },
        };
      }

      if (column.id === "status") {
        const isOk = val === "Active";
        return {
          kind: GridCellKind.Text,
          data: String(val),
          displayData: String(val),
          allowOverlay: false,
          themeOverride: {
            textDark: isOk
              ? isDark
                ? "#4ade80"
                : "#15803d"
              : isDark
              ? "#facc15"
              : "#a16207",
            baseFontStyle: "600 12px sans-serif",
          },
        };
      }

      if (typeof val === "number") {
        const numVal = val as number;
        const isMoney = column.id === "rateUsd" || column.id === "setupFeeUsd";
        return {
          kind: GridCellKind.Number,
          data: numVal,
          displayData: isMoney
            ? `$${numVal.toFixed(2)}`
            : column.id === "vatRate"
            ? `${numVal}%`
            : String(numVal),
          allowOverlay: false,
          contentAlign: "right",
          themeOverride: isMoney
            ? { baseFontStyle: "600 12px monospace" }
            : undefined,
        };
      }

      return {
        kind: GridCellKind.Text,
        data: String(val ?? ""),
        displayData: String(val ?? ""),
        allowOverlay: false,
      };
    },
    [filteredRows, columns, isDark]
  );

  const selectedRecord = useMemo(() => {
    if (!selectedRowId) return null;
    return rows.find((r) => r.id === selectedRowId) || null;
  }, [rows, selectedRowId]);

  const handleOpenRow = (rowIndex: number) => {
    const row = filteredRows[rowIndex];
    if (!row) return;

    if (type === "companies") {
      openTab({
        id: `tab-company-${row.id}`,
        title: `${row.code || row.name}`,
        type: "company-detail",
        module: "settings",
        documentData: row,
      });
      return;
    }

    if (type === "plants") {
      openTab({
        id: `plant-${row.id}`,
        title: row.name || "",
        type: "plant-detail",
        module: "settings",
        documentData: row,
      });
      return;
    }

    if (type === "users") {
      openTab({
        id: `user-${row.id}`,
        title: row.fullName || row.email || "Foydalanuvchi",
        type: "user-detail",
        module: "settings",
        documentData: row,
      });
      return;
    }

    if (type === "tariffs") {
      openTab({
        id: `tariff-${row.id}`,
        title: `${row.code || row.id}: ${row.operationName || "Tarif"}`,
        type: "tariff-detail",
        module: "settings",
        documentData: row,
      });
      return;
    }

    setSelectedRowId(row.id);
    setEditName(row.fullName || "");
    setIsDrawerOpen(true);
  };

  const handleCreateNew = () => {
    if (type === "companies") {
      openNewCompanyTab();
      return;
    }
    if (type === "tariffs") {
      openNewTariffTab();
      return;
    } else if (type === "plants") {
      openNewPlantTab();
    } else {
      const nextNum = (users?.length || 0) + 1;
      const newUserId = `USR-${String(nextNum).padStart(3, "0")}`;
      const emptyUser = createEmptyUser(newUserId);
      openTab({
        id: `user-new-${Date.now()}`,
        title: "Yangi foydalanuvchi *",
        type: "user-detail",
        module: "settings",
        documentData: emptyUser,
        isUnsaved: false,
      });
    }
  };

  const handleSaveRecord = () => {
    if (!selectedRecord) return;
    if (type === "tariffs") {
      const tariff = tariffs.find((t) => t.id === selectedRecord.id);
      if (tariff) {
        const updated = {
          ...tariff,
          operationName: editName || tariff.operationName,
          rateUsd: Number(editRateUsd) || tariff.rateUsd,
          setupFeeUsd: Number(editSetupUsd) || 0,
        };
        upsertTariff(updated);
        saveTariffToDb(updated);
      }
    } else if (type === "plants") {
      const plant = selectedRecord as unknown as PlantRecord;
      const updated = { ...plant, name: editName || plant.name };
      upsertPlant(updated);
      savePlantToDb(updated);
    } else if (type === "users") {
      const user = selectedRecord as unknown as SystemUserRecord;
      upsertUser({ ...user, fullName: editName || user.fullName });
    }
    setIsDrawerOpen(false);
  };

  return (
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
                <span>{tCommon("create")}</span>
              </Button>
              <Separator orientation="vertical" className="h-4 mx-1" />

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
                  {availableStatuses.map((st) => (
                    <button
                      key={st}
                      onClick={() => setStatusFilter(st)}
                      className={`px-2 py-0.5 rounded transition-colors ${
                        statusFilter === st
                          ? "bg-background text-foreground font-semibold shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {st}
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
                  placeholder={`${tCommon("search")}...`}
                  className="pl-7 h-7 text-xs bg-background border-input rounded"
                />
              </div>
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
            onMouseMove={(e) => {
              mouseCoordsRef.current = { x: e.clientX, y: e.clientY };
              if (hoveredPreview) {
                const { x, y } = getPreviewPosition(e.clientX, e.clientY);
                setHoveredPreview((prev) => (prev ? { ...prev, x, y } : null));
              }
            }}
            onMouseLeave={() => setHoveredPreview(null)}
          >
            <GridEditor
              onItemHovered={onItemHovered}
              getCellContent={getContent}
              columns={columns}
              rows={filteredRows.length}
              rowMarkers="both"
              freezeColumns={type === "users" ? 2 : 1}
              smoothScrollX={true}
              smoothScrollY={true}
              width="100%"
              height="100%"
              gridSelection={selection}
              onGridSelectionChange={setSelection}
              onCellActivated={(cell) => handleOpenRow(cell[1])}
              headerHeight={28}
              rowHeight={32}
              theme={isDark ? GLIDE_DARK_THEME : GLIDE_LIGHT_THEME}
            />

            {hoveredPreview && (
              <div
                style={{ left: `${hoveredPreview.x}px`, top: `${hoveredPreview.y}px` }}
                className="fixed z-50 pointer-events-none rounded-md bg-popover border border-border shadow-lg p-1 flex items-center justify-center"
              >
                <img
                  src={hoveredPreview.url}
                  alt="Avatar"
                  className="max-w-[300px] max-h-[300px] w-auto h-auto object-contain rounded-sm select-none"
                />
              </div>
            )}
          </div>

          {/* Inspector Drawer */}
          <Sheet open={isDrawerOpen} onOpenChange={setIsDrawerOpen}>
            <SheetContent className="w-[420px] sm:w-[480px] p-0 flex flex-col">
              <SheetHeader className="p-4 border-b border-border bg-muted/30">
                <div className="flex items-center gap-2">
                  {type === "plants" ? (
                    <Building className="w-4 h-4 text-blue-600" />
                  ) : type === "users" ? (
                    <Shield className="w-4 h-4 text-blue-600" />
                  ) : (
                    <Coins className="w-4 h-4 text-blue-600" />
                  )}
                  <SheetTitle className="text-sm font-semibold font-mono">
                    {selectedRecord?.id}
                  </SheetTitle>
                  <Badge variant="outline" className="ml-auto text-[10px]">
                    {selectedRecord?.status}
                  </Badge>
                </div>
                <SheetDescription className="text-xs">
                  {type === "plants"
                    ? tMod("plants")
                    : type === "users"
                    ? tMod("users")
                    : tMod("tariffs")}
                </SheetDescription>
              </SheetHeader>

              {selectedRecord && (
                <div className="p-4 space-y-4 flex-1 overflow-y-auto text-xs">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">
                      {type === "tariffs"
                        ? "Operation / Normative Name"
                        : type === "plants"
                        ? "Branch / Workshop Name"
                        : "Employee Full Name"}
                    </Label>
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>

                  {type === "tariffs" && (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-medium">
                            Unit Rate ($ USD)
                          </Label>
                          <MoneyInput
                            thousandSeparator=" "
                            decimalScale={2}
                            value={editRateUsd}
                            onValueChange={(values) => setEditRateUsd(values.value)}
                            className="h-8 text-xs font-mono"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs font-medium">
                            Setup / Make-Ready ($ USD)
                          </Label>
                          <MoneyInput
                            thousandSeparator=" "
                            decimalScale={2}
                            value={editSetupUsd}
                            onValueChange={(values) => setEditSetupUsd(values.value)}
                            className="h-8 text-xs font-mono"
                          />
                        </div>
                      </div>
                      <div className="rounded-md border border-border bg-muted/40 p-3 space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Category:</span>
                          <span className="font-medium">{selectedRecord.category}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Equipment:</span>
                          <span className="font-medium">{selectedRecord.machineOrDept}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Calculation Unit:</span>
                          <span className="font-mono">{selectedRecord.unit}</span>
                        </div>
                      </div>
                    </>
                  )}

                  {type === "plants" && (
                    <div className="rounded-md border border-border bg-muted/40 p-3 space-y-2">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Specialization:</span>
                        <span className="font-medium">{selectedRecord.branchType}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">STIR / INN:</span>
                        <span className="font-mono">{selectedRecord.tin}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Director:</span>
                        <span className="font-medium">{selectedRecord.director}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Shift Regime:</span>
                        <span className="font-mono">{selectedRecord.shiftRegime}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Address:</span>
                        <span className="font-medium">{selectedRecord.address}</span>
                      </div>
                    </div>
                  )}

                  {type === "users" && (
                    <div className="rounded-md border border-border bg-muted/40 p-3 space-y-2">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Email / Login:</span>
                        <span className="font-mono">{selectedRecord.email}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Role:</span>
                        <span className="font-medium">{selectedRecord.role}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Department:</span>
                        <span className="font-medium">{selectedRecord.department}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Access Profile:</span>
                        <span className="font-medium">{selectedRecord.accessLevel}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="p-4 border-t border-border bg-card flex items-center justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => setIsDrawerOpen(false)}
                >
                  {tCommon("cancel")}
                </Button>
                <Button
                  size="sm"
                  className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
                  onClick={handleSaveRecord}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{tCommon("save")}</span>
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </ContextMenuTrigger>
    </ContextMenu>
  );
}
