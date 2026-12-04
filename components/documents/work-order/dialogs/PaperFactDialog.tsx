"use client";

import React, { useMemo, useState } from "react";
import { Plus, ScanBarcode, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldCombobox } from "@/components/ui/field-combobox";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { RouteStep, ShiftEvent } from "../types";
import { plantClock, type ShiftInterval } from "@/lib/shiftSchedule";
import { getStepTimeline } from "../utils/stepTimeline";

/** One row of the passport's production sheet: what one shift did on one step. */
export interface PaperFactRow {
  key: string;
  opId: string;
  /** Plant-clock day of the shift the row was written in, YYYY-MM-DD. */
  day: string;
  shift: NonNullable<ShiftEvent["shift"]>;
  input: string;
  makeReady: string;
  defect: string;
  /** Typed output; empty means input − make-ready − defect. */
  good: string;
  start: string;
  end: string;
  operator: string;
}

export interface PaperFactSubmit {
  /** The sheet's default day and shift (rows carry their own). */
  day: string;
  shift: NonNullable<ShiftEvent["shift"]>;
  rows: Array<PaperFactRow & { inputQty: number; makeReadyQty: number; defectQty: number; goodQty: number }>;
  /** Steps the manager closes with this sheet. */
  finish: string[];
}

interface PaperFactDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  workOrderNo: string;
  operations: RouteStep[];
  events: ShiftEvent[];
  schedule: ShiftInterval[];
  operatorNames: string[];
  planOf: (op: RouteStep) => number;
  unitOf: (op: RouteStep) => string;
  onSubmit: (data: PaperFactSubmit) => Promise<boolean>;
}

const num = (v: string) => {
  const n = Number(String(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n) : 0;
};
const filled = (v: string) => String(v).trim() !== "";
const TIME_RE = /^\d{1,2}:\d{2}$/;
const fmt = (n: number) => n.toLocaleString("ru-RU");

let rowSeq = 0;
type Shift = NonNullable<ShiftEvent["shift"]>;
const blankRow = (opId: string, day: string, shift: Shift, operator = ""): PaperFactRow => ({
  key: `r${++rowSeq}`,
  opId,
  day,
  shift,
  input: "",
  makeReady: "",
  defect: "",
  good: "",
  start: "",
  end: "",
  operator,
});

/**
 * Manager or shop master copies the work order passport (page 2) into the shift journal:
 * one row per step and shift, in the sheet's own column order. Input follows the previous
 * step's output and output is input − make-ready − defect unless typed over.
 * Render it only while open: its state is the sheet being filled in.
 */
export function PaperFactDialog({
  isOpen,
  onOpenChange,
  workOrderNo,
  operations,
  events,
  schedule,
  operatorNames,
  planOf,
  unitOf,
  onSubmit,
}: PaperFactDialogProps) {
  const steps = useMemo(() => operations.filter((op) => op.kind !== "packaging"), [operations]);
  const operatorOptions = useMemo(() => operatorNames.map((n) => ({ value: n, label: n })), [operatorNames]);
  const today = plantClock(new Date()).day;
  const [day, setDay] = useState(today);
  const [shift, setShift] = useState<Shift>("1-smena");
  const shiftNames = (schedule.length > 0 ? schedule.map((s) => s.name) : ["1-smena"]) as Shift[];
  const [finish, setFinish] = useState<Record<string, boolean>>({});
  const [finishTouched, setFinishTouched] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const eventsOf = (opId: string) => events.filter((ev) => ev.opId === opId);
  const savedGood = (opId: string) =>
    eventsOf(opId).filter((ev) => ev.type === "Run").reduce((s, ev) => s + (Number(ev.goodQty) || 0), 0);
  const savedInput = (opId: string) =>
    eventsOf(opId).filter((ev) => ev.type === "Run").reduce((s, ev) => s + (Number(ev.inputQty) || 0), 0);
  const isFinished = (op: RouteStep) => {
    const tl = getStepTimeline(eventsOf(op.id));
    return tl.hasTransitions ? tl.phase === "finished" : op.status === "Finished";
  };

  // Mounted only while open, so every open starts a fresh sheet: one empty row per open step.
  const [rows, setRows] = useState<PaperFactRow[]>(() =>
    steps.filter((op) => !isFinished(op)).map((op) => blankRow(op.id, today, "1-smena", op.operator || ""))
  );

  const rowGood = (r: PaperFactRow) =>
    filled(r.good) ? num(r.good) : Math.max(0, num(r.input) - num(r.makeReady) - num(r.defect));
  const rowTouched = (r: PaperFactRow) =>
    [r.makeReady, r.defect, r.good, r.start, r.end].some(filled) || (filled(r.input) && num(r.input) > 0);

  /** What the previous step handed over and this step has not taken in yet. */
  const suggestedInput = (opId: string, upTo: PaperFactRow[]) => {
    const idx = steps.findIndex((op) => op.id === opId);
    if (idx <= 0) return 0;
    const prev = steps[idx - 1];
    const prevOut = savedGood(prev.id) + upTo.filter((r) => r.opId === prev.id).reduce((s, r) => s + rowGood(r), 0);
    const taken = savedInput(opId) + upTo.filter((r) => r.opId === opId).reduce((s, r) => s + num(r.input), 0);
    return Math.max(0, prevOut - taken);
  };

  /**
   * Rows in sheet order with their input resolved: an empty Kirish takes the suggestion, which is what
   * the sheet's column would say. Only filled-in rows count as taken from the previous step.
   */
  const resolved = (() => {
    const acc: PaperFactRow[] = [];
    const byKey = new Map<string, { row: PaperFactRow; suggestion: number }>();
    for (const r of rows) {
      const suggestion = suggestedInput(r.opId, acc);
      const row = filled(r.input) || suggestion <= 0 ? r : { ...r, input: String(suggestion) };
      byKey.set(r.key, { row, suggestion });
      if (rowTouched(r)) acc.push(row);
    }
    return { touched: acc, byKey };
  })();

  const totalGood = (opId: string) =>
    savedGood(opId) + resolved.touched.filter((r) => r.opId === opId).reduce((s, r) => s + rowGood(r), 0);

  const finishChecked = (op: RouteStep) => {
    if (finishTouched[op.id]) return Boolean(finish[op.id]);
    const plan = planOf(op);
    const hasNew = rows.some((r) => r.opId === op.id && rowTouched(r));
    return hasNew && plan > 0 && totalGood(op.id) >= plan;
  };

  const update = (key: string, patch: Partial<PaperFactRow>) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const addRow = (op: RouteStep) =>
    setRows((prev) => {
      const last = [...prev].reverse().find((r) => r.opId === op.id);
      // The next shift's row: the shift after the step's last row (never past today).
      const row = blankRow(op.id, day, shift, last?.operator || op.operator || "");
      if (last) {
        const idx = shiftNames.indexOf(last.shift);
        if (idx >= 0 && idx < shiftNames.length - 1) row.shift = shiftNames[idx + 1];
        else {
          const next = new Date(`${last.day}T00:00:00Z`);
          next.setUTCDate(next.getUTCDate() + 1);
          const nextDay = next.toISOString().slice(0, 10);
          row.day = nextDay > today ? last.day : nextDay;
          row.shift = shiftNames[0];
        }
      }
      const at = prev.lastIndexOf(last as PaperFactRow);
      if (at < 0) return [...prev, row];
      return [...prev.slice(0, at + 1), row, ...prev.slice(at + 1)];
    });

  const removeRow = (key: string) => setRows((prev) => prev.filter((r) => r.key !== key));

  const handleSubmit = async () => {
    setError("");
    const withInput = resolved.touched.map((r) => ({ ...r, input: String(num(r.input)) }));
    for (const r of withInput) {
      const op = steps.find((o) => o.id === r.opId);
      const label = op ? `#${op.stepNumber} ${op.name}` : "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r.day) || r.day > today) return setError(`${label}: sana noto'g'ri.`);
      if ((filled(r.start) && !TIME_RE.test(r.start)) || (filled(r.end) && !TIME_RE.test(r.end)))
        return setError(`${label}: vaqt SS:DD ko'rinishida bo'lsin.`);
      if (rowGood(r) <= 0 && num(r.makeReady) + num(r.defect) <= 0) return setError(`${label}: chiqish kiritilmagan.`);
      if (!r.operator.trim()) return setError(`${label}: operator tanlanmagan.`);
    }
    const finishIds = steps.filter((op) => !isFinished(op) && finishChecked(op)).map((op) => op.id);
    for (const id of finishIds) {
      if (totalGood(id) <= 0) {
        const op = steps.find((o) => o.id === id);
        return setError(`#${op?.stepNumber} ${op?.name}: chiqishsiz yakunlab bo'lmaydi.`);
      }
    }
    if (withInput.length === 0 && finishIds.length === 0) return setError("Hech qanday qator to'ldirilmagan.");

    setSaving(true);
    const ok = await onSubmit({
      day,
      shift,
      rows: withInput.map((r) => ({
        ...r,
        inputQty: num(r.input),
        makeReadyQty: num(r.makeReady),
        defectQty: num(r.defect),
        goodQty: rowGood(r),
      })),
      finish: finishIds,
    });
    setSaving(false);
    if (ok) onOpenChange(false);
  };

  const cellInput = "h-7 px-1.5 text-xs font-mono text-right";

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[1080px]! w-[96vw] p-0 gap-0 grid-cols-[minmax(0,1fr)]">
        <DialogHeader className="px-4 py-2.5 border-b border-border flex-row items-center gap-2 space-y-0">
          <ScanBarcode className="size-4 text-muted-foreground" />
          <DialogTitle className="text-sm font-semibold">Pasport fakti</DialogTitle>
          <Badge variant="outline" className="font-mono text-xs">
            {workOrderNo}
          </Badge>
          <div className="ml-auto flex items-center gap-2 pr-8">
            <span className="text-xs text-muted-foreground">Sana</span>
            <Input
              type="date"
              value={day}
              max={today}
              onChange={(e) => {
                const next = e.target.value;
                setRows((prev) => prev.map((r) => (r.day === day ? { ...r, day: next } : r)));
                setDay(next);
              }}
              className="h-7 w-36 text-xs"
            />
            <Select
              value={shift}
              onValueChange={(v) => {
                if (!v) return;
                setRows((prev) => prev.map((r) => (r.day === day && r.shift === shift ? { ...r, shift: v as Shift } : r)));
                setShift(v as Shift);
              }}
            >
              <SelectTrigger className="h-7 w-44 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(schedule.length > 0 ? schedule : [{ name: "1-smena", start: "", end: "" }]).map((s) => (
                  <SelectItem key={s.name} value={s.name} className="text-xs">
                    {s.name}
                    {s.start ? ` · ${s.start}–${s.end}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </DialogHeader>

        <div className="max-h-[65vh] overflow-auto">
          <table className="w-full min-w-[1040px] text-xs border-collapse">
            <thead className="sticky top-0 bg-muted/60 backdrop-blur-none z-10">
              <tr className="text-[11px] text-muted-foreground">
                <th className="text-left font-medium px-3 py-1.5">Operatsiya</th>
                <th className="text-right font-medium px-1.5 w-24">Reja</th>
                <th className="text-right font-medium px-1.5 w-24">Kirish</th>
                <th className="text-right font-medium px-1.5 w-20">Priladka</th>
                <th className="text-right font-medium px-1.5 w-20">Brak</th>
                <th className="text-right font-medium px-1.5 w-24">Chiqish</th>
                <th className="text-right font-medium px-1.5 w-[72px]">Boshlash</th>
                <th className="text-right font-medium px-1.5 w-[72px]">Tugash</th>
                <th className="text-left font-medium px-1.5 w-44">Operator</th>
                <th className="font-medium px-2 w-20 text-center">Yakunlandi</th>
              </tr>
            </thead>
            <tbody>
              {steps.map((op) => {
                const done = isFinished(op);
                const plan = planOf(op);
                const unit = unitOf(op);
                const opRows = rows.filter((r) => r.opId === op.id);
                const saved = eventsOf(op.id).filter((ev) => ev.type === "Run");
                return (
                  <React.Fragment key={op.id}>
                    <tr className="bg-muted/30 border-t border-border">
                      <td className="px-3 py-1.5 font-semibold text-foreground">
                        <span className="font-mono text-muted-foreground mr-1.5">#{op.stepNumber}</span>
                        {op.name}
                      </td>
                      <td className="px-1.5 text-right font-mono">
                        {plan > 0 ? fmt(plan) : "—"} <span className="text-muted-foreground">{unit}</span>
                      </td>
                      <td colSpan={7} className="px-1.5 text-muted-foreground">
                        Jami chiqish:{" "}
                        <span className="font-mono text-foreground">
                          {fmt(totalGood(op.id))}
                          {plan > 0 ? ` / ${fmt(plan)}` : ""}
                        </span>
                      </td>
                      <td className="text-center">
                        <Checkbox
                          aria-label="Yakunlandi"
                          checked={done || finishChecked(op)}
                          disabled={done}
                          onCheckedChange={(v) => {
                            setFinishTouched((p) => ({ ...p, [op.id]: true }));
                            setFinish((p) => ({ ...p, [op.id]: Boolean(v) }));
                          }}
                          className="mx-auto"
                        />
                      </td>
                    </tr>
                    {saved.map((ev) => (
                      <tr key={ev.id} className="text-muted-foreground border-t border-border/50">
                        <td className="px-3 py-1 pl-8 font-mono whitespace-nowrap">
                          {ev.occurredAt ? plantClock(new Date(ev.occurredAt)).day.slice(5).split("-").reverse().join(".") : ""}
                          {ev.shift ? ` · ${ev.shift}` : ""}
                        </td>
                        <td />
                        <td className="px-1.5 text-right font-mono">{ev.inputQty != null ? fmt(ev.inputQty) : "—"}</td>
                        <td className="px-1.5 text-right font-mono">{fmt(ev.makeReadyQty || 0)}</td>
                        <td className="px-1.5 text-right font-mono">{fmt(ev.defectQty || 0)}</td>
                        <td className="px-1.5 text-right font-mono">{fmt(ev.goodQty || 0)}</td>
                        <td colSpan={2} />
                        <td className="px-1.5 truncate max-w-44">{ev.operator}</td>
                        <td />
                      </tr>
                    ))}
                    {!done &&
                      opRows.map((r) => {
                        const { row: effective, suggestion } = resolved.byKey.get(r.key) || { row: r, suggestion: 0 };
                        const auto = Math.max(0, num(effective.input) - num(r.makeReady) - num(r.defect));
                        const mismatch = filled(r.good) && filled(effective.input) && num(r.good) !== auto;
                        return (
                          <tr key={r.key} className="border-t border-border/50">
                            <td className="px-3 py-1 pl-8 text-muted-foreground whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 align-middle">
                                <Input
                                  type="date"
                                  value={r.day}
                                  max={today}
                                  onChange={(e) => update(r.key, { day: e.target.value })}
                                  aria-label="Smena sanasi"
                                  className="h-7 w-[118px] px-1.5 text-xs"
                                />
                                <Select value={r.shift} onValueChange={(v) => v && update(r.key, { shift: v as Shift })}>
                                  <SelectTrigger className="h-7 w-[96px] text-xs" aria-label="Smena">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {shiftNames.map((n) => (
                                      <SelectItem key={n} value={n} className="text-xs">
                                        {n}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </span>
                              {opRows.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeRow(r.key)}
                                  className="ml-1.5 inline-flex align-middle text-muted-foreground hover:text-foreground"
                                  aria-label="Qatorni olib tashlash"
                                >
                                  <X className="size-3" />
                                </button>
                              )}
                            </td>
                            <td />
                            <td className="px-1 py-1">
                              <Input
                                inputMode="numeric"
                                value={r.input}
                                placeholder={suggestion > 0 ? fmt(suggestion) : "0"}
                                onChange={(e) => update(r.key, { input: e.target.value })}
                                className={cellInput}
                              />
                            </td>
                            <td className="px-1 py-1">
                              <Input
                                inputMode="numeric"
                                value={r.makeReady}
                                placeholder="0"
                                onChange={(e) => update(r.key, { makeReady: e.target.value })}
                                className={cellInput}
                              />
                            </td>
                            <td className="px-1 py-1">
                              <Input
                                inputMode="numeric"
                                value={r.defect}
                                placeholder="0"
                                onChange={(e) => update(r.key, { defect: e.target.value })}
                                className={cellInput}
                              />
                            </td>
                            <td className="px-1 py-1">
                              <Input
                                inputMode="numeric"
                                value={r.good}
                                placeholder={auto > 0 ? fmt(auto) : "0"}
                                onChange={(e) => update(r.key, { good: e.target.value })}
                                title={mismatch ? `Kirish − priladka − brak = ${fmt(auto)}` : undefined}
                                className={cn(cellInput, mismatch && "border-amber-500/60 bg-amber-500/10")}
                              />
                            </td>
                            <td className="px-1 py-1">
                              <Input
                                value={r.start}
                                placeholder="--:--"
                                onChange={(e) => update(r.key, { start: e.target.value })}
                                className={cellInput}
                              />
                            </td>
                            <td className="px-1 py-1">
                              <Input
                                value={r.end}
                                placeholder="--:--"
                                onChange={(e) => update(r.key, { end: e.target.value })}
                                className={cellInput}
                              />
                            </td>
                            <td className="px-1 py-1">
                              <FieldCombobox
                                value={r.operator}
                                onChange={(val) => update(r.key, { operator: val })}
                                options={operatorOptions}
                                allowCustom
                                placeholder="Operator"
                                searchPlaceholder="Qidirish..."
                                className="h-7 text-xs"
                                popoverClassName="w-64"
                              />
                            </td>
                            <td />
                          </tr>
                        );
                      })}
                    {!done && (
                      <tr>
                        <td colSpan={10} className="px-3 pl-8 pb-1.5">
                          <button
                            type="button"
                            onClick={() => addRow(op)}
                            className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                          >
                            <Plus className="size-3" />
                            Smena qatori
                          </button>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        <DialogFooter className="m-0 px-4 py-2.5 border-t border-border flex-row items-center sm:justify-between gap-2">
          <span className={cn("text-xs pl-1", error ? "text-destructive" : "text-muted-foreground")}>
            {error || "Kulrang raqam — avto hisob"}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => onOpenChange(false)}>
              Bekor qilish
            </Button>
            <Button size="sm" className="h-7 text-xs" onClick={handleSubmit} disabled={saving}>
              {saving ? "Saqlanmoqda..." : "Saqlash"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
