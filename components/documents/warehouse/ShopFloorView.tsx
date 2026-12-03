"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Crop,
  Factory,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useWorkspaceStore } from "@/store/workspaceStore";
import { useShallow } from "zustand/react/shallow";
import { CutSheetsDialog } from "@/components/grid/CutSheetsDialog";
import { SHOP_LOCATION } from "@/lib/shopFloor";
import type { ShopFloorJob, ShopFloorLine } from "@/lib/server/workOrderMaterialService";

const fmt = (n: number) => n.toLocaleString("ru-RU", { maximumFractionDigits: 3 });

const STAGE_LABEL: Record<string, string> = {
  Queue: "Navbatda",
  "Ready to Print": "Tayyor",
  "In Production": "Ishda",
  "Post-press": "Pardozlash",
  Packaging: "Qadoqlash",
  Completed: "Tugagan",
  "On Hold": "To'xtatilgan",
};

const UNIT_LABEL: Record<string, string> = { sheets: "varaq", m: "m", kg: "kg", pcs: "dona", rolls: "rulon" };

/** Sex bo'limi: sexda turgan xomashyo va u qaysi ishlar uchun turgani (band / ishda). */
export function ShopFloorView() {
  const { openTab, warehouseStock } = useWorkspaceStore(
    useShallow((s) => ({ openTab: s.openTab, warehouseStock: s.warehouseStock }))
  );
  const [lines, setLines] = useState<ShopFloorLine[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [cutOpen, setCutOpen] = useState(false);

  const fetchView = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/warehouse/shop-floor", { cache: "no-store" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Xatolik");
      setLines(json.data.lines);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  // Ombor qoldig'i o'zgarganda (ko'chirish, rezka, berish) — qayta yuklash
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set when the response arrives
    void fetchView();
  }, [fetchView, warehouseStock]);

  const refresh = async () => {
    setLoading(true);
    await fetchView();
    setLoading(false);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!lines || !q) return lines || [];
    return lines.filter((l) =>
      [l.name, l.sku, l.sheetFormat, l.ownerClientName, ...l.reservedBy.map((j) => j.docNo), ...l.inWork.map((j) => j.docNo)]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [lines, query]);

  const jobsReserved = useMemo(() => new Set((lines || []).flatMap((l) => l.reservedBy.map((j) => j.docNo))).size, [lines]);
  const jobsInWork = useMemo(() => new Set((lines || []).flatMap((l) => l.inWork.map((j) => j.docNo))).size, [lines]);

  const openWorkOrder = (docNo: string) =>
    openTab({ id: docNo, title: docNo, type: "work-order", module: "production", isUnsaved: false, activeLevel3Tab: "overview", documentData: { docNo } });

  const newTransfer = () => {
    const id = `draft-mov-${Date.now()}`;
    openTab({
      id,
      title: "Sexga ko'chirish",
      type: "warehouse-movement",
      module: "warehouse",
      isUnsaved: false,
      documentData: { id, date: new Date().toISOString().split("T")[0], status: "Pending", movementType: "Transfer", to: SHOP_LOCATION, items: [] },
    });
  };

  const newCount = () => {
    const id = `draft-ic-${Date.now()}`;
    openTab({
      id,
      title: "Sex inventarizatsiyasi",
      type: "warehouse-inventory",
      module: "warehouse",
      isUnsaved: false,
      documentData: { id, date: new Date().toISOString().split("T")[0], status: "Draft", warehouse: SHOP_LOCATION, items: [] },
    });
  };

  return (
    <div className="w-full h-full bg-background flex flex-col overflow-hidden text-xs">
      <div className="h-10 shrink-0 border-b border-border bg-card px-3 flex items-center gap-2">
        <Factory className="size-4 text-muted-foreground shrink-0" />
        <span className="font-semibold text-foreground">Sex</span>
        {lines && (
          <span className="text-muted-foreground tabular-nums whitespace-nowrap">
            {lines.length} pozitsiya · band {jobsReserved} ish · ishda {jobsInWork} ish
          </span>
        )}
        <div className="ml-3 flex items-center gap-1.5 h-7 px-2 rounded border border-border bg-background w-56">
          <Search className="size-3.5 text-muted-foreground shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Material yoki buyurtma"
            className="w-full bg-transparent outline-none text-xs placeholder:text-muted-foreground"
          />
        </div>
        <div className="ml-auto flex items-center gap-1">
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={newTransfer}>
            <ArrowLeftRight className="size-3.5" />
            Ko&apos;chirish
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => setCutOpen(true)}>
            <Crop className="size-3.5" />
            Rezka
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={newCount}>
            <ClipboardList className="size-3.5" />
            Inventarizatsiya
          </Button>
          <Button type="button" variant="ghost" size="icon" className="size-7" title="Yangilash" onClick={() => void refresh()}>
            {loading ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
          </Button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-auto">
        {error ? (
          <div className="px-3 py-2 text-destructive">{error}</div>
        ) : !lines ? (
          <div className="px-3 py-2 text-muted-foreground">Yuklanmoqda</div>
        ) : filtered.length === 0 ? (
          <div className="px-3 py-2 text-muted-foreground">{lines.length === 0 ? "Sexda material yo'q" : "Topilmadi"}</div>
        ) : (
          <table className="w-full min-w-[900px]">
            <thead className="sticky top-0 z-10 bg-muted text-[11px] text-muted-foreground">
              <tr className="h-7 border-b border-border">
                <th className="w-7" />
                <th className="text-left px-2 font-medium">Material</th>
                <th className="text-left px-2 font-medium">Format</th>
                <th className="text-left px-2 font-medium">Egasi</th>
                <th className="text-right px-2 font-medium">Qoldiq</th>
                <th className="text-right px-2 font-medium">Band</th>
                <th className="text-right px-2 font-medium">Bo&apos;sh</th>
                <th className="text-right px-2 font-medium" title="Sexdan berilgan, sarfi hali yakunlanmagan">Ishda</th>
                <th className="text-right px-2 font-medium" title="Ombordagi bo'sh qoldiq">Omborda</th>
                <th className="text-left px-2 font-medium">Birlik</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((l) => {
                const expandable = l.reservedBy.length + l.inWork.length > 0;
                const isOpen = !!open[l.sku];
                return (
                  <React.Fragment key={l.sku}>
                    <tr
                      className={cn("h-7 border-b border-border/60", expandable && "cursor-pointer hover:bg-muted/40")}
                      onClick={() => expandable && setOpen((p) => ({ ...p, [l.sku]: !p[l.sku] }))}
                    >
                      <td className="text-center text-muted-foreground">
                        {expandable && (isOpen ? <ChevronDown className="size-3.5 inline" /> : <ChevronRight className="size-3.5 inline" />)}
                      </td>
                      <td className="px-2 truncate max-w-[320px]" title={l.sku}>
                        {l.name}
                      </td>
                      <td className="px-2 font-mono text-muted-foreground">{l.sheetFormat || "—"}</td>
                      <td className="px-2 truncate max-w-[160px] text-violet-700 dark:text-violet-300">{l.ownerClientName}</td>
                      <td className="px-2 text-right tabular-nums">{fmt(l.stock)}</td>
                      <td className="px-2 text-right tabular-nums">{l.reserved > 0 ? fmt(l.reserved) : "—"}</td>
                      <td className={cn("px-2 text-right tabular-nums font-medium", l.free <= 0 && "text-muted-foreground font-normal")}>
                        {fmt(l.free)}
                      </td>
                      <td className="px-2 text-right tabular-nums">{l.inWorkQty > 0 ? fmt(l.inWorkQty) : "—"}</td>
                      <td className="px-2 text-right tabular-nums text-muted-foreground">{fmt(l.warehouseFree)}</td>
                      <td className="px-2 text-muted-foreground">{UNIT_LABEL[l.unit] || l.unit}</td>
                    </tr>
                    {isOpen && (
                      <>
                        {l.reservedBy.map((j) => (
                          <JobRow key={`r-${j.docNo}`} kind="Band" job={j} unit={l.unit} onOpen={openWorkOrder} />
                        ))}
                        {l.inWork.map((j) => (
                          <JobRow key={`w-${j.docNo}`} kind="Ishda" job={j} unit={l.unit} onOpen={openWorkOrder} />
                        ))}
                      </>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <CutSheetsDialog open={cutOpen} onOpenChange={setCutOpen} />
    </div>
  );
}

function JobRow({ kind, job, unit, onOpen }: { kind: "Band" | "Ishda"; job: ShopFloorJob; unit: string; onOpen: (docNo: string) => void }) {
  return (
    <tr className="h-[26px] border-b border-border/40 bg-muted/20 text-[11px]">
      <td />
      <td className="px-2" colSpan={3}>
        <span
          className={cn(
            "inline-flex items-center px-1.5 h-[18px] rounded border mr-2 font-medium",
            kind === "Band" ? "border-blue-500/40 text-blue-700 dark:text-blue-300" : "border-amber-500/40 text-amber-700 dark:text-amber-300"
          )}
        >
          {kind}
        </span>
        <button
          type="button"
          onClick={() => onOpen(job.docNo)}
          className="font-mono text-primary hover:underline cursor-pointer mr-2"
        >
          {job.docNo}
        </button>
        <span className="text-foreground">{job.productName}</span>
        <span className="text-muted-foreground"> · {job.customerName}</span>
      </td>
      <td className="px-2 text-muted-foreground" colSpan={2}>
        {STAGE_LABEL[job.stage] || job.stage}
      </td>
      <td className="px-2 text-right tabular-nums" colSpan={2}>
        {fmt(job.qty)}
      </td>
      <td />
      <td className="px-2 text-muted-foreground">{UNIT_LABEL[unit] || unit}</td>
    </tr>
  );
}
