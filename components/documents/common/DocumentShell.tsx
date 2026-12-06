"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { Check, PanelLeftClose, PanelLeftOpen, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { DocumentPresence } from "./DocumentPresence";

/* ───────────────────────── Status / priority badges ───────────────────────── */

const STATUS_STYLES: Record<string, string> = {
  success:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800",
  info: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border-blue-300 dark:border-blue-800",
  warning:
    "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300 dark:border-amber-800",
  danger: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 border-red-300 dark:border-red-800",
  neutral:
    "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 border-zinc-300 dark:border-zinc-700",
};

export function getStatusTone(status?: string): keyof typeof STATUS_STYLES {
  switch (status) {
    case "Active":
    case "In Production":
    case "Qadoqlangan":
    case "Faol":
      return "success";
    case "Ta'tilda":
      return "info";
    case "Sinovda":
      return "warning";
    case "Bo'shatilgan":
      return "danger";
    case "Approved":
    case "Completed":
    case "Chiqim qilingan":
      return "info";
    case "Calculating":
    case "Sample Sent":
      return "warning";
    case "Cancelled":
      return "danger";
    default:
      return "neutral";
  }
}

export function StatusBadge({ status }: { status?: string }) {
  if (!status) return null;
  return (
    <Badge variant="outline" className={cn("h-5 shrink-0 text-[11px]", STATUS_STYLES[getStatusTone(status)])}>
      {status}
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority?: string }) {
  if (!priority) return null;
  const isHot = priority === "Urgent" || priority === "High";
  return (
    <Badge
      variant="outline"
      className={cn("h-5 shrink-0 text-[11px]", isHot ? STATUS_STYLES.warning : "text-muted-foreground")}
    >
      {priority}
    </Badge>
  );
}

/* ───────────────────────── Header bar ───────────────────────── */

export function DocumentHeader({
  icon: Icon,
  title,
  docNo,
  date,
  status,
  priority,
  parentDocRef,
  avatar,
  actions,
}: {
  icon: LucideIcon;
  title: string;
  docNo: string;
  date?: string;
  status?: string;
  priority?: string;
  avatar?: React.ReactNode;
  parentDocRef?: {
    docNo: string;
    label?: string;
    onClick?: () => void;
  };
  actions: React.ReactNode;
}) {
  return (
    <div className="h-9 shrink-0 px-3 flex items-center justify-between gap-2 border-b border-border bg-muted/60">
      <div className="flex items-center gap-2 min-w-0">
        {avatar ? (
          <div className="shrink-0">{avatar}</div>
        ) : Icon ? (
          <Icon className="w-4 h-4 text-primary shrink-0" />
        ) : null}
        <span className="font-semibold text-xs text-foreground truncate" title={title}>
          {title}
        </span>
        <Separator orientation="vertical" className="h-4 mx-0.5 shrink-0" />
        <Badge variant="outline" className="h-5 font-mono text-[11px] shrink-0">
          {docNo}
        </Badge>
        {date && (
          <span className="text-[11px] font-mono text-muted-foreground shrink-0 hidden sm:inline">
            {date}
          </span>
        )}
        {parentDocRef && (
          <button
            type="button"
            onClick={parentDocRef.onClick}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 hover:bg-blue-500/25 transition-colors cursor-pointer shrink-0"
            title={`Asos hujjat: ${parentDocRef.docNo} (Ko'rish uchun bosing)`}
          >
            <span>{parentDocRef.label || `Asos: ${parentDocRef.docNo}`}</span>
          </button>
        )}
        <StatusBadge status={status} />
        <span className="hidden md:contents">
          <PriorityBadge priority={priority} />
        </span>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        <DocumentPresence />
        {actions}
      </div>
    </div>
  );
}

export function HeaderIconAction({
  icon: Icon,
  label,
  onClick,
  variant = "ghost",
  className,
  disabled,
  marked,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  variant?: "ghost" | "outline";
  className?: string;
  disabled?: boolean;
  /** Shows a small check at the corner: the action was already done */
  marked?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            onClick={onClick}
            variant={variant}
            size="icon-sm"
            aria-label={label}
            disabled={disabled}
            className={cn("relative h-7 w-7 cursor-pointer", disabled && "opacity-50 cursor-not-allowed pointer-events-none", className)}
          >
            <Icon className="w-3.5 h-3.5" />
            {marked && (
              <span className="absolute -top-1 -right-1 flex size-3 items-center justify-center rounded-full bg-emerald-600 text-white ring-2 ring-background">
                <Check className="size-2" strokeWidth={4} />
              </span>
            )}
          </Button>
        }
      />
      <TooltipContent side="bottom" sideOffset={6} className="text-xs">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

/* ───────────────────────── Sidebar ───────────────────────── */

export interface DocumentNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: string | number | null;
  badgeClassName?: string;
}

/*
 * Collapsed state is one preference shared by every document view and
 * persisted in localStorage. With no stored choice, narrow screens start
 * collapsed. "[" toggles it while no text field has focus.
 */
const SIDEBAR_STORAGE_KEY = "document-sidebar-collapsed";
const SIDEBAR_AUTO_COLLAPSE_WIDTH = 1280;

const sidebarListeners = new Set<() => void>();
let sidebarCollapsed: boolean | null = null;

function readSidebarCollapsed(): boolean {
  if (sidebarCollapsed !== null) return sidebarCollapsed;
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
  } catch {
    stored = null;
  }
  sidebarCollapsed =
    stored === null ? window.innerWidth < SIDEBAR_AUTO_COLLAPSE_WIDTH : stored === "1";
  return sidebarCollapsed;
}

function setSidebarCollapsed(next: boolean) {
  sidebarCollapsed = next;
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
  } catch {
    // Storage unavailable: keep the in-memory value only.
  }
  sidebarListeners.forEach((listener) => listener());
}

function toggleSidebarCollapsed() {
  setSidebarCollapsed(!readSidebarCollapsed());
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function handleSidebarShortcut(event: KeyboardEvent) {
  if (event.key !== "[" || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.defaultPrevented || isTypingTarget(event.target)) return;
  event.preventDefault();
  toggleSidebarCollapsed();
}

function subscribeSidebar(listener: () => void) {
  if (sidebarListeners.size === 0) window.addEventListener("keydown", handleSidebarShortcut);
  sidebarListeners.add(listener);
  return () => {
    sidebarListeners.delete(listener);
    if (sidebarListeners.size === 0) window.removeEventListener("keydown", handleSidebarShortcut);
  };
}

function useSidebarCollapsed(): boolean {
  return React.useSyncExternalStore(subscribeSidebar, readSidebarCollapsed, () => false);
}

function hasBadge(badge: DocumentNavItem["badge"]): boolean {
  return badge !== null && badge !== undefined && badge !== "";
}

export function DocumentSidebar({
  summary,
  sectionsLabel,
  items,
  activeId,
  onSelect,
  footer,
}: {
  summary: React.ReactNode;
  sectionsLabel: string;
  items: DocumentNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  footer?: React.ReactNode;
}) {
  const t = useTranslations("DocumentShell");
  const collapsed = useSidebarCollapsed();
  const toggleLabel = collapsed ? t("expandPanel") : t("collapsePanel");
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  if (collapsed) {
    return (
      <aside className="flex w-11 shrink-0 flex-col bg-card border-r border-border select-none">
        <nav
          className="flex-1 min-h-0 overflow-y-auto py-2.5 flex flex-col items-center gap-0.5"
          aria-label={sectionsLabel}
        >
          {items.map((item) => {
            const isActive = activeId === item.id;
            const Icon = item.icon;
            const tooltip = hasBadge(item.badge) ? `${item.label} · ${item.badge}` : item.label;
            return (
              <Tooltip key={item.id}>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={item.label}
                      aria-current={isActive ? "page" : undefined}
                      onClick={() => onSelect(item.id)}
                      className={cn(
                        "relative h-8 w-8 cursor-pointer",
                        isActive
                          ? "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary before:absolute before:-left-1.5 before:top-1.5 before:bottom-1.5 before:w-0.5 before:rounded-full before:bg-primary"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Icon className="w-4 h-4" />
                    </Button>
                  }
                />
                <TooltipContent side="right" sideOffset={8} className="text-xs">
                  {tooltip}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </nav>

        <div className="shrink-0 flex justify-center py-1.5 border-t border-border">
          <HeaderIconAction icon={ToggleIcon} label={toggleLabel} onClick={toggleSidebarCollapsed} />
        </div>
      </aside>
    );
  }

  return (
    <aside className="flex w-52 lg:w-60 shrink-0 flex-col bg-card border-r border-border select-none">
      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-3">
        {summary}

        <nav className="space-y-0.5" aria-label={sectionsLabel}>
          <div className="px-2 pb-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
            {sectionsLabel}
          </div>
          {items.map((item) => {
            const isActive = activeId === item.id;
            const Icon = item.icon;
            return (
              <Button
                key={item.id}
                type="button"
                variant="ghost"
                size="sm"
                aria-current={isActive ? "page" : undefined}
                onClick={() => onSelect(item.id)}
                className={cn(
                  "relative w-full h-8 justify-between gap-2 px-2 text-xs font-medium cursor-pointer",
                  isActive
                    ? "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-0.5 before:rounded-full before:bg-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {hasBadge(item.badge) && (
                  <Badge
                    variant="secondary"
                    className={cn(
                      "h-4.5 px-1.5 text-[10px] font-mono shrink-0",
                      isActive ? "bg-primary/15 text-primary" : item.badgeClassName || "text-muted-foreground"
                    )}
                  >
                    {item.badge}
                  </Badge>
                )}
              </Button>
            );
          })}
        </nav>
      </div>

      {footer && <div className="shrink-0 p-2.5 border-t border-border bg-muted/30 space-y-2">{footer}</div>}

      <div className="shrink-0 flex justify-end px-1.5 py-1.5 border-t border-border">
        <HeaderIconAction icon={ToggleIcon} label={toggleLabel} onClick={toggleSidebarCollapsed} />
      </div>
    </aside>
  );
}

export function SidebarSummaryCard({
  icon: Icon,
  avatar,
  media,
  title,
  subtitle,
  children,
}: {
  icon?: LucideIcon;
  avatar?: React.ReactNode;
  /** Full-width block above the title (e.g. a document photo) */
  media?: React.ReactNode;
  title: string;
  subtitle: React.ReactNode;
  children?: React.ReactNode;
}) {
  const hasRows = React.Children.toArray(children).length > 0;
  return (
    <div className="rounded-lg border border-border bg-muted/40 p-2.5 space-y-2">
      {media}
      <div className="flex items-start gap-2">
        {avatar ? (
          <div className="shrink-0">{avatar}</div>
        ) : Icon ? (
          <div className="w-7 h-7 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Icon className="w-4 h-4" />
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-xs text-foreground truncate" title={title}>
            {title}
          </div>
          <div className="mt-0.5 text-[10px] text-muted-foreground truncate">{subtitle}</div>
        </div>
      </div>
      {hasRows && (
        <div className="rounded-md border border-border bg-background px-2 py-1.5 divide-y divide-border/60">
          {children}
        </div>
      )}
    </div>
  );
}

export function SidebarSectionTitle({ label, icon: Icon }: { label: string; icon: LucideIcon }) {
  return (
    <div className="flex items-center justify-between text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
      <span>{label}</span>
      <Icon className="w-3 h-3 text-primary" />
    </div>
  );
}

/** Label/value row that never overflows the sidebar. */
export function InfoRow({
  label,
  children,
  title,
  className,
}: {
  label: string;
  children: React.ReactNode;
  title?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-2 py-1 text-[11px] first:pt-0 last:pb-0", className)}>
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className="min-w-0 truncate text-right font-medium text-foreground" title={title}>
        {children}
      </span>
    </div>
  );
}

export function getCurrencySymbol(currency: string = "USD"): string {
  switch (currency?.toUpperCase()) {
    case "UZS":
      return "so'm";
    case "EUR":
      return "€";
    case "RUB":
      return "₽";
    case "USD":
    default:
      return "$";
  }
}

export function formatNumberWithSpaces(val: number | string | undefined, decimals = 0): string {
  if (val === undefined || val === null || val === "") return "0";
  const num = typeof val === "string" ? parseFloat(val) : Number(val);
  if (isNaN(num)) return "0";
  const fixed = decimals > 0 ? num.toFixed(decimals) : Math.round(num).toString();
  const [intPart, decPart] = fixed.split(".");
  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return decPart ? `${groupedInt}.${decPart}` : groupedInt;
}

export function formatMoney(value: number | undefined, currency = "USD", fractionDigits = 2): string {
  const num = Number(value) || 0;
  const curr = (currency || "USD").toUpperCase();
  const decimals = curr === "UZS" ? 0 : fractionDigits;
  const numStr = formatNumberWithSpaces(num, decimals);

  switch (curr) {
    case "UZS":
      return `${numStr} so'm`;
    case "EUR":
      return `€${numStr}`;
    case "RUB":
      return `${numStr} ₽`;
    case "USD":
    default:
      return `$${numStr}`;
  }
}
