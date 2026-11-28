"use client";

import React from "react";
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { useWorkspaceStore } from "@/store/workspaceStore";
import { useShallow } from "zustand/react/shallow";
import { MODULE_NAV } from "@/lib/modules";
import { getNextWorkOrderNo } from "@/components/documents/work-order/utils/workOrderNumbering";
import { toggleAppFullscreen } from "@/lib/fullscreen";
import { 
  Sun, 
  Moon, 
  Maximize, 
  Plus, 
  FileText, 
  Table, 
  Layers, 
  X,
  Sparkles,
  ArrowRight,
  RefreshCw,
  LogOut,
  Bell,
  Globe,
  Terminal,
  Crosshair,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/routing";
import { LANGUAGES } from "@/components/layout/LanguageSwitcher";

/**
 * cmdk's default scorer is a loose subsequence match: "orders" matches
 * "Toggle Inspect Element … DisabledCtrl+Shift+C" because o-r-d-e-r-s appear
 * in that order somewhere in the text. Require every typed word to appear as
 * a real substring instead, ranking word-start hits above mid-word ones.
 */
function paletteFilter(value: string, search: string, keywords?: string[]): number {
  const terms = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return 1;
  const haystack = `${value} ${(keywords ?? []).join(" ")}`.toLowerCase();
  let score = 0;
  for (const term of terms) {
    const idx = haystack.indexOf(term);
    if (idx === -1) return 0;
    const atWordStart = idx === 0 || /[^\p{L}\p{N}]/u.test(haystack[idx - 1]);
    score += atWordStart ? 1 : 0.5;
  }
  return score / terms.length;
}

export function CommandPalette() {
  const [isMac, setIsMac] = React.useState(false);

  React.useEffect(() => {
    setIsMac(typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/.test(navigator.userAgent));
  }, []);

  const tCmd = useTranslations("CommandPalette");
  const tMod = useTranslations("Modules");
  const tCommon = useTranslations("Common");
  const tLang = useTranslations("LanguageSwitcher");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  const handleSelectLanguage = (nextLocale: string) => {
    setCommandOpen(false);
    if (nextLocale !== locale) {
      router.replace(pathname, { locale: nextLocale });
    }
  };

  const {
    isCommandOpen,
    setCommandOpen,
    activeModule,
    setActiveModule,
    setModule,
    tabs,
    activeTabId,
    setActiveTab,
    closeTab,
    openTab,
    theme,
    toggleTheme,
    logout,
    notifications,
    setNotifPanelOpen,
    setAiChatOpen,
    showStatusBar,
    toggleStatusBar,
    isInspectorActive,
    toggleInspectorMode,
  } = useWorkspaceStore(
    useShallow((s) => ({ isCommandOpen: s.isCommandOpen, setCommandOpen: s.setCommandOpen, activeModule: s.activeModule, setActiveModule: s.setActiveModule, setModule: s.setModule, tabs: s.tabs, activeTabId: s.activeTabId, setActiveTab: s.setActiveTab, closeTab: s.closeTab, openTab: s.openTab, theme: s.theme, toggleTheme: s.toggleTheme, logout: s.logout, notifications: s.notifications, setNotifPanelOpen: s.setNotifPanelOpen, setAiChatOpen: s.setAiChatOpen, showStatusBar: s.showStatusBar, toggleStatusBar: s.toggleStatusBar, isInspectorActive: s.isInspectorActive, toggleInspectorMode: s.toggleInspectorMode }))
  );

  const handleSelectModule = (modId: string) => {
    const mod = MODULE_NAV.find((m) => m.id === modId);
    const firstItem = mod?.sections[0]?.items[0];
    setActiveModule(modId);
    if (firstItem) {
      setModule(modId, firstItem.id);
    }
    setCommandOpen(false);
  };

  const handleSelectSubItem = (modId: string, subId: string) => {
    setActiveModule(modId);
    setModule(modId, subId);
    setCommandOpen(false);
  };

  const handleSelectTab = (tabId: string) => {
    setActiveTab(tabId);
    setCommandOpen(false);
  };

  const handleNewOrder = () => {
    const newId = `draft-wo-${Date.now()}`;
    openTab({
      id: newId,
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
        status: "Draft",
        priority: "Normal",
        department: "Offset",
        pressMachine: "",
        startDate: new Date().toISOString().split("T")[0],
        deadline: new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
        paperStock: "",
        coating: "None",
        priceTotal: 0,
        currency: "USD",
        recipe: "",
        materials: [],
        operations: [],
      },
    });
    setCommandOpen(false);
  };

  const handleToggleTheme = () => {
    toggleTheme();
    setCommandOpen(false);
  };

  const handleToggleFullscreen = () => {
    toggleAppFullscreen();
    setCommandOpen(false);
  };

  const handleCloseActiveTab = () => {
    if (activeTabId) {
      closeTab(activeTabId);
    }
    setCommandOpen(false);
  };

  return (
    <CommandDialog
      open={isCommandOpen}
      onOpenChange={setCommandOpen}
      filter={paletteFilter}
      title="PrintGoo ERP Command Palette"
      description="Fast travel across modules, menus, documents, and system actions"
    >
      <CommandInput placeholder={tCmd("placeholder")} />
      <CommandList className="max-h-[380px] overflow-y-auto">
        <CommandEmpty>{tCmd("emptyMessage")}</CommandEmpty>

        {/* 1. Quick System Actions */}
        <CommandGroup heading={tCmd("groupActions")}>
          <CommandItem onSelect={handleNewOrder} className="gap-2.5">
            <Plus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="font-medium">{tCmd("newWorkOrder")}</span>
            <CommandShortcut className="text-[10px]">Ins</CommandShortcut>
          </CommandItem>
          <CommandItem
            onSelect={() => {
              setCommandOpen(false);
              setTimeout(() => setNotifPanelOpen(true), 80);
            }}
            className="gap-2.5"
          >
            <Bell className="w-4 h-4 text-primary" />
            <span>Show Notifications</span>
            {notifications.filter((n) => !n.read).length > 0 && (
              <span className="ml-auto text-[10px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded">
                {notifications.filter((n) => !n.read).length} unread
              </span>
            )}
          </CommandItem>

          <CommandItem
            onSelect={() => {
              setCommandOpen(false);
              setTimeout(() => setAiChatOpen(true), 80);
            }}
            className="gap-2.5"
          >
            <Sparkles className="w-4 h-4 text-purple-500 dark:text-purple-400" />
            <span className="font-medium">{tCmd("openAiCopilot")}</span>
            <CommandShortcut className="text-[10px]">Ctrl+J</CommandShortcut>
          </CommandItem>

          <CommandItem onSelect={handleToggleTheme} className="gap-2.5">
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-amber-500" />
            ) : (
              <Moon className="w-4 h-4 text-blue-500" />
            )}
            <span>{tCmd("toggleTheme")}</span>
          </CommandItem>
          <CommandItem onSelect={handleToggleFullscreen} className="gap-2.5">
            <Maximize className="w-4 h-4 text-primary" />
            <span>Toggle Fullscreen Mode</span>
            <CommandShortcut className="text-[10px]">F11</CommandShortcut>
          </CommandItem>
          <CommandItem 
            onSelect={() => {
              setCommandOpen(false);
              window.dispatchEvent(new CustomEvent("app:sync-data"));
            }} 
            className="gap-2.5"
          >
            <RefreshCw className="w-4 h-4 text-blue-500" />
            <span>{tCmd("refreshAllData")}</span>
            <CommandShortcut className="text-[10px]">F5</CommandShortcut>
          </CommandItem>
          <CommandItem
            keywords={["dev", "dev mode", "developer", "status bar", "debug"]}
            onSelect={() => {
              toggleStatusBar();
              setCommandOpen(false);
            }}
            className="gap-2.5"
          >
            <Terminal className="w-4 h-4 text-primary" />
            <span>{tCmd("toggleDevMode")}</span>
            <span className="ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
              {showStatusBar ? tCmd("enabled") : tCmd("disabled")}
            </span>
          </CommandItem>
          <CommandItem
            keywords={["inspect", "inspector", "dev", "element", "ai", "crosshair"]}
            onSelect={() => {
              setCommandOpen(false);
              setTimeout(() => toggleInspectorMode(), 80);
            }}
            className="gap-2.5"
          >
            <Crosshair className="w-4 h-4 text-cyan-500 dark:text-cyan-400" />
            <span>{tCmd("toggleInspector")}</span>
            <span className="ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
              {isInspectorActive ? tCmd("enabled") : tCmd("disabled")}
            </span>
            <CommandShortcut className="ml-1 text-[10px]">Ctrl+Shift+C</CommandShortcut>
          </CommandItem>
          {activeTabId && (
            <CommandItem onSelect={handleCloseActiveTab} className="gap-2.5 text-destructive">
              <X className="w-4 h-4" />
              <span>{tCommon("close")}</span>
              <CommandShortcut className="text-[10px]">Ctrl+W</CommandShortcut>
            </CommandItem>
          )}
          <CommandItem 
            onSelect={() => {
              setCommandOpen(false);
              logout();
            }} 
            className="gap-2.5 text-destructive"
          >
            <LogOut className="w-4 h-4" />
            <span>{tCmd("signOut")}</span>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        {/* Language Switcher */}
        <CommandGroup heading={tLang("title")}>
          {LANGUAGES.map((lang) => {
            const isCurrent = locale === lang.code;
            return (
              <CommandItem
                key={`lang-${lang.code}`}
                value={`${tLang("title")} ${tLang(lang.code)} ${lang.label} ${lang.short}`}
                keywords={["language", "til", "язык", "dil", lang.code, lang.label, lang.short]}
                data-checked={isCurrent}
                onSelect={() => handleSelectLanguage(lang.code)}
                className="gap-2.5"
              >
                <Globe className={`w-4 h-4 ${isCurrent ? "text-primary" : "text-muted-foreground"}`} />
                <span className={isCurrent ? "font-medium" : undefined}>
                  {tLang(lang.code) || lang.label}
                </span>
                <span className="text-[10px] font-mono text-muted-foreground uppercase">
                  {lang.short}
                </span>
              </CommandItem>
            );
          })}
        </CommandGroup>

        <CommandSeparator />

        {/* 2. Open Document Tabs */}
        {tabs.length > 0 && (
          <>
            <CommandGroup heading={tCmd("groupOpenTabs")}>
              {tabs.map((tab) => {
                const isActive = tab.id === activeTabId;
                const isRegistry = tab.type === "registry";
                return (
                  <CommandItem
                    key={tab.id}
                    onSelect={() => handleSelectTab(tab.id)}
                    className="gap-2.5"
                  >
                    {isRegistry ? (
                      <Table className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    ) : (
                      <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    )}
                    <span className="flex-1 truncate">{tab.title}</span>
                    {isActive && (
                      <span className="text-[10px] uppercase font-bold text-primary tracking-wider bg-primary/10 px-1.5 py-0.5 rounded">
                        Active
                      </span>
                    )}
                  </CommandItem>
                );
              })}
            </CommandGroup>
            <CommandSeparator />
          </>
        )}

        {/* 3. ERP Modules (Fast Travel) */}
        <CommandGroup heading={tCmd("groupNavigation")}>
          {MODULE_NAV.map((mod, index) => {
            const Icon = mod.icon;
            const isCurrent = activeModule === mod.id;
            const modLabel = tMod.has(mod.id) ? tMod(mod.id) : mod.label;
            return (
              <CommandItem
                key={mod.id}
                onSelect={() => handleSelectModule(mod.id)}
                className="gap-2.5"
              >
                <Icon className="w-4 h-4 text-primary" />
                <span className="flex-1 font-medium">{modLabel}</span>
                {isCurrent ? (
                  <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded font-mono">
                    Current
                  </span>
                ) : (
                  <CommandShortcut className="text-[10px]">{isMac ? `⌥${index + 1}` : `Alt+${index + 1}`}</CommandShortcut>
                )}
              </CommandItem>
            );
          })}
        </CommandGroup>

        <CommandSeparator />

        {/* 4. Sub-Menus & Registries across all Modules */}
        <CommandGroup heading={tCmd("groupNavigation")}>
          {MODULE_NAV.flatMap((mod) =>
            mod.sections.flatMap((sec) =>
              sec.items.map((item) => {
                const ItemIcon = item.icon || Layers;
                const modLabel = tMod.has(mod.id) ? tMod(mod.id) : mod.label;
                const itemLabel = tMod.has(item.id) ? tMod(item.id) : item.label;
                return (
                  <CommandItem
                    key={`${mod.id}-${sec.id}-${item.id}`}
                    onSelect={() => handleSelectSubItem(mod.id, item.id)}
                    className="gap-2.5"
                  >
                    <ItemIcon className="w-4 h-4 text-muted-foreground" />
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <span className="text-muted-foreground text-xs">{modLabel}</span>
                      <ArrowRight className="w-3 h-3 text-muted-foreground/50 shrink-0" />
                      <span className="font-medium truncate">{itemLabel}</span>
                    </div>
                  </CommandItem>
                );
              })
            )
          )}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
