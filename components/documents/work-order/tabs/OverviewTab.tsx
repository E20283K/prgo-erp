"use client";

export function getDisplayImageUrl(src?: string | null): string {
  if (!src) return "";
  if (src.startsWith("/api/v1/storage/file") || src.startsWith("blob:") || src.startsWith("data:") || src.startsWith("/")) {
    return src;
  }
  if (src.includes(":9000/") || src.includes("X-Amz-Signature") || src.includes("printgoo-prepress")) {
    try {
      const parsed = new URL(src.startsWith("http") ? src : `http://localhost:9000${src.startsWith("/") ? "" : "/"}${src}`);
      let key = parsed.pathname.replace(/^\/+/, "");
      if (key.startsWith("printgoo-prepress/")) {
        key = key.replace(/^printgoo-prepress\//, "");
      }
      return `/api/v1/storage/file?path=${encodeURIComponent(key)}`;
    } catch (_) {}
    return `/api/v1/storage/file?path=${encodeURIComponent(src.split("?")[0])}`;
  }
  return src;
}

import React, { useState, useMemo, useEffect } from "react";
import { useTranslations } from "next-intl";
import {
  Tag,
  Factory,
  Boxes,
  Layers,
  DollarSign,
  Camera,
  Paperclip,
  Plus,
  Trash2,
  ExternalLink,
  Check,
  Building2,
  Cpu,
  ChevronsUpDown,
  Download,
  Image as ImageIcon,
  Maximize2,
  UploadCloud,
  FolderOpen,
  Loader2,
  AlertCircle,
  FileText,
  Ruler,
  ChevronLeft,
  ChevronRight,
  X,
  Printer,
  MessageSquare,
  Sparkles,
  Palette,
  CircleDot,
  ArrowRight,
  Calculator,
  Scissors,
  ShieldCheck,
  FlaskConical,
  Lock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useWorkspaceStore, type CrmCustomerRecord, type MaterialStatus } from "@/store/workspaceStore";
import { OrgUnitSelect } from "@/components/common/OrgUnitSelect";
import { useShallow } from "zustand/react/shallow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselPrevious,
  CarouselNext,
  type CarouselApi,
} from "@/components/ui/carousel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ComboboxSelect, type ComboboxOption } from "@/components/ui/combobox";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableFooter,
} from "@/components/ui/table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Attachment,
  AttachmentMedia,
  AttachmentContent,
  AttachmentTitle,
  AttachmentDescription,
  AttachmentActions,
  AttachmentAction,
} from "@/components/ui/attachment";
import {
  WorkOrderFormData,
  SizeDistribution,
  parseModelAndSize,
  MasterSpecification,
  SiteOption,
  TechOption,
  MachineOption,
  OrderAttachment,
  ProductionMilestone,
  ShiftNote,
  SpotColorItem,
  SideColorConfig,
  SITE_OPTIONS,
  TECHNOLOGY_OPTIONS,
  MACHINE_OPTIONS,
  MASTER_SPECIFICATIONS,
  calculateKashirovkaTotals,
  getDefaultKashirovkaLayers,
  kashirovkaPlatesPerForm,
  syncKashirovkaLayerColors,
  WorkOrderSampleData,
  generateSuggestedProductName,
  ProductNameNamingPreset,
  RouteStep,
} from "../types";
import { ProductTypeSelect } from "../ProductTypeSelect";
import { toolingItemTotalCost } from "../toolingItems";
import { BomItem } from "../../BomMaterialsGrid";
import { formatMoney, getCurrencySymbol } from "../../common/DocumentShell";

interface OverviewTabProps {
  onSelectProductTemplate?: (spec: MasterSpecification) => void;
  formData: WorkOrderFormData;
  handleFieldChange: (field: string, val: any) => void;
  handleSizesChange?: (newSizes: SizeDistribution[]) => void;
  handleDepartmentChange: (dept: string) => void;
  data: any;
  tabId: string;
  activeSpec: MasterSpecification | undefined;
  activeSite: SiteOption;
  activeTech: TechOption;
  activeMachine: MachineOption | undefined;
  currentDeptMachines: MachineOption[];
  currentRecipeMaterials: { name: string; req: number; unit: string; stock: number }[];
  materials?: BomItem[];
  operations?: RouteStep[];
  hasShortage: boolean;
  orderAttachments: OrderAttachment[];
  setOrderAttachments: React.Dispatch<React.SetStateAction<OrderAttachment[]>>;
  sampleData?: WorkOrderSampleData;
  onSampleChange?: (field: keyof WorkOrderSampleData, val: any) => void;
  onApproveAndReleaseMassRun?: () => void;
  onRejectSample?: (reasonCategory: SampleRevisionRecord["reasonCategory"], notes: string) => void;
  onOpenLightbox: () => void;
  onOpenTab: (tab: any) => void;
  onSwitchTab: (tabKey: string) => void;
  onMarkUnsaved: () => void;
  isOperator?: boolean;
  errors?: Record<string, string>;
  setErrors?: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  tOrder: (key: string) => string;
}

import { OrderReadinessRouteCard } from "../OrderReadinessRouteCard";
import { SampleCard } from "../cards/SampleCard";
import type { SampleRevisionRecord } from "../types";
import { FilePreviewDialog } from "@/components/file-viewer/FilePreviewDialog";
import { FILE_KIND_ICON, getFileKind, isPreviewable, downloadFile, ViewableFile } from "@/components/file-viewer/file-utils";
import { useLookupStore } from "@/store/lookupStore";
import { calculatePrintPlanning } from "../planningEngine";
import { calculateWorkOrderFinancials } from "../utils/financialsEngine";
import { currentProductiveTimePercent } from "../utils/useProductiveTimePercent";
import { deriveWorkOrderStatus } from "@/lib/workOrderStatus";

const FOLD_TYPE_LABELS: Record<string, string> = {
  center_fold: "Markazdan buklama (Center fold)",
  end_fold: "Ikki chekkadan (End fold)",
  straight_cut: "To'g'ri kesim (Straight cut)",
  manhattan_fold: "Kitobcha (Manhattan fold)",
  mitre_fold: "Manjetli (Mitre fold)",
  roll: "Rulonda (Continuous roll)",
};

const CUT_TYPE_LABELS: Record<string, string> = {
  none: "Kesilmaydi",
  ultrasonic: "Ultrasonik (Soft edge)",
  laser: "Lazerli kesim",
  hot_knife: "Issiq pichoq (Hot cut)",
  cold_knife: "Sovuq pichoq (Cold cut)",
};

const WEAVE_QUALITY_LABELS: Record<string, string> = {
  damask_50d: "Damask 50D (High Density)",
  damask_100d: "Damask 100D (Standart)",
  woven_satin: "To'qima satin (Satin)",
  taffeta: "Taffeta (Yupqa asos)",
  hd_microfiber: "HD Microfiber",
};

const RIBBON_MATERIAL_LABELS: Record<string, string> = {
  nylon_taffeta: "Neylon Taffeta (Oq)",
  polyester_satin_white: "Poliester Satin (Oq)",
  polyester_satin_black: "Poliester Satin (Qora)",
  cotton_tape: "Paxta lentasi (100% Cotton)",
  recycled_poly: "Qayta ishlangan poliester (Eco)",
};

const WASH_RESISTANCE_LABELS: Record<string, string> = {
  "40c": "40°C Standart",
  "60c": "60°C Yuqori harorat",
  "90c_boil": "90°C Qaynatish / Toshli",
  dry_clean: "Kimyoviy tozalash (Dry clean)",
};

const UNIT_OPTIONS: ComboboxOption[] = [
  { value: "dona", label: "dona" },
  { value: "to'plam", label: "to'plam" },
  { value: "rulon", label: "rulon" },
  { value: "m", label: "m" },
  { value: "kg", label: "kg" },
  { value: "bobo", label: "bobo" },
  { value: "pachka", label: "pachka" },
  { value: "pcs", label: "dona" },
  { value: "sets", label: "to'plam" },
  { value: "rolls", label: "rulon" },
];

const CURRENCY_OPTIONS: ComboboxOption[] = [
  { value: "USD", label: "USD ($)" },
  { value: "UZS", label: "UZS (so'm)" },
  { value: "EUR", label: "EUR (€)" },
  { value: "RUB", label: "RUB (₽)" },
];

export function OverviewTab({
  onSelectProductTemplate,
  formData,
  handleFieldChange,
  handleSizesChange,
  handleDepartmentChange,
  data,
  tabId,
  activeSpec,
  activeSite,
  activeTech,
  activeMachine,
  currentDeptMachines,
  currentRecipeMaterials,
  materials = [],
  operations = [],
  hasShortage,
  orderAttachments,
  setOrderAttachments,
  sampleData,
  onSampleChange,
  onApproveAndReleaseMassRun,
  onRejectSample,
  onOpenLightbox,
  onOpenTab,
  onSwitchTab,
  onMarkUnsaved,
  isOperator = false,
  errors = {},
  setErrors,
  tOrder,
}: OverviewTabProps) {
  const {
    customers,
    sites,
    addCustomer,
    addSite,
    syncWithServer,
  } = useLookupStore(
    useShallow((s) => ({ customers: s.customers, sites: s.sites, addCustomer: s.addCustomer, addSite: s.addSite, syncWithServer: s.syncWithServer }))
  );
  const {
    masterSpecifications,
    crmCustomers,
    plants,
    machines,
    employees,
    companiesList,
  } = useWorkspaceStore(
    useShallow((s) => ({
      masterSpecifications: s.masterSpecifications,
      crmCustomers: s.crmCustomers,
      plants: s.plants,
      machines: s.machines,
      employees: s.employees,
      companiesList: s.companiesList,
    }))
  );
  // Xomashyo holati serverdan (ro'yxat yuklanganda hisoblanadi)
  const queueMaterial = useWorkspaceStore(
    useShallow((s) => {
      const no = data?.docNo || tabId;
      const q = s.productionQueue.find((x) => x.id === no || x.docNo === no) as any;
      return { status: q?.materialStatus as MaterialStatus | undefined, issueDocNo: q?.materialIssueDocNo as string | undefined };
    })
  );
  const materialStatus: MaterialStatus | undefined =
    formData.materialsConsumed ? "closed" : queueMaterial.status;
  const materialIssueDocNo = formData.materialIssueDocNo || queueMaterial.issueDocNo;
  const {
    loadCrmCustomers,
    upsertCustomerAsync,
    openTab,
    openNewPlantTab,
    fetchPlants,
  } = useWorkspaceStore.getState();

  useEffect(() => {
    const s = useWorkspaceStore.getState();
    if (s.crmCustomers.length === 0 && s.loadCrmCustomers) {
      s.loadCrmCustomers();
    }
    syncWithServer();
    if (!s.plants || s.plants.length === 0) {
      if (s.fetchPlants) s.fetchPlants();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real customer options from CRM database (PostgreSQL)
  const customerOptions = useMemo(() => {
    const list: { value: string; label: string }[] = [];
    const seen = new Set<string>();

    // 1. Database CRM Clients
    for (const c of crmCustomers) {
      const name = c.name?.trim();
      if (!name) continue;
      const lower = name.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        list.push({ value: c.name, label: c.name });
      }
    }

    // 2. Locally cached/synced customers
    for (const name of customers) {
      const clean = name?.trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        list.push({ value: clean, label: clean });
      }
    }

    // 3. Ensure current formData.customer is present
    if (formData.customer) {
      const current = formData.customer.trim();
      if (current && !seen.has(current.toLowerCase())) {
        list.unshift({ value: current, label: current });
      }
    }

    return list;
  }, [crmCustomers, customers, formData.customer]);


  const handleOpenNewCustomer = (initialName?: string) => {
    const clean = (initialName || "").trim();
    const existingIds = crmCustomers
      .map((c) => parseInt(c.id.replace(/\D/g, ""), 10))
      .filter((n) => !isNaN(n));
    const nextNum = existingIds.length > 0 ? Math.max(...existingIds) + 1 : Math.floor(100 + Math.random() * 899);
    const newId = `CUST-${nextNum}`;

    const newRecord: CrmCustomerRecord = {
      id: newId,
      name: clean,
      tin: "",
      industry: "General",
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

    if (clean) {
      addCustomer(clean);
      upsertCustomerAsync(newRecord).catch((e) =>
        console.error("Failed to persist customer to database:", e)
      );
      handleFieldChange("customer", clean);
      onMarkUnsaved();
    }

    // Open CustomerDetail tab
    openTab({
      id: newRecord.id,
      title: clean ? `${newRecord.id}: ${clean}` : `${newRecord.id}: ${tOrder("newCustomer") || "Yangi mijoz"}`,
      type: "customer",
      module: "crm",
      isUnsaved: false,
      activeLevel3Tab: "overview",
      documentData: newRecord,
    });
  };

  const handleOpenCurrentCustomer = () => {
    if (!formData.customer) return;
    const clean = formData.customer.trim().toLowerCase();
    const matched = crmCustomers.find(
      (c) =>
        c.name.toLowerCase() === clean ||
        c.name.toLowerCase().includes(clean) ||
        clean.includes(c.name.toLowerCase())
    );

    const custId = matched?.id || `CUST-${Math.floor(100 + Math.random() * 899)}`;
    const custRecord: CrmCustomerRecord = matched || {
      id: custId,
      name: formData.customer,
      tin: "",
      industry: "General",
      contactPerson: "",
      phone: "",
      email: "",
      contractNo: "",
      paymentTerms: "",
      manager: "",
      status: "Active",
      contacts: [],
      contracts: [],
    };

    openTab({
      id: custRecord.id,
      title: `${custRecord.id}: ${custRecord.name}`,
      type: "customer",
      module: "crm",
      activeLevel3Tab: "overview",
      documentData: custRecord,
    });
  };

  const handleOpenNewMachine = async () => {
    try {
      const res = await fetch("/api/v1/production/machines?nextCode=true");
      const json = await res.json();
      const nextCode = json?.nextCode || "MAC-0001";
      openTab({
        id: `machine-new-${Date.now()}`,
        title: `Yangi Uskuna (${nextCode})`,
        type: "machine-detail",
        module: "production",
        isUnsaved: false,
        activeLevel3Tab: "overview",
        documentData: {
          isNew: true,
          name: "",
          code: nextCode,
          department: formData.department || "Offset",
          category: formData.department === "Flexo" ? "flexo" : formData.department === "Jacquard" ? "jacquard" : "offset",
          status: "Idle",
        },
      });
    } catch (e) {
      console.error("Open new machine error", e);
    }
  };

  const siteOptions = useMemo<ComboboxOption[]>(() => {
    const combined: Array<{ id: string; name: string; label?: string; location?: string; facilities?: string }> = [];
    const seen = new Set<string>();

    if (plants && plants.length > 0) {
      plants.forEach((p) => {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          combined.push({
            id: p.id,
            name: p.name,
            label: p.name,
            location: (p as any).address || (p as any).location || "Asosiy bino",
            facilities: (p as any).description || "Ishlab chiqarish",
          });
        }
      });
    }

    if (sites && sites.length > 0) {
      sites.forEach((s) => {
        if (!seen.has(s.id)) {
          seen.add(s.id);
          combined.push(s);
        }
      });
    }

    if (combined.length === 0) {
      SITE_OPTIONS.forEach((s) => combined.push(s));
    }

    return combined.map((site) => ({
      value: site.id,
      label: site.name,
      description: site.label,
      location: site.location,
      facilities: site.facilities,
    }));
  }, [plants, sites]);

  const displaySiteName = useMemo(() => {
    if (!formData.site) return "Bosh sex";
    if (activeSite?.name && activeSite.name !== formData.site) return activeSite.name;
    const plantMatch = plants?.find((p) => p.id === formData.site || p.name === formData.site);
    if (plantMatch) return plantMatch.name;
    const siteMatch = sites?.find((s) => s.id === formData.site || s.name === formData.site);
    if (siteMatch) return siteMatch.name || siteMatch.label;
    const defaultMatch = SITE_OPTIONS.find((s) => s.id === formData.site || s.name === formData.site);
    if (defaultMatch) return defaultMatch.name;
    // Ishlab chiqarish maydoni OrgUnitSelect orqali tashkilot ID si sifatida saqlanadi
    const companyMatch = companiesList?.find((c) => c.id === formData.site);
    if (companyMatch) return companyMatch.name;
    // Topilmagan ID ni xom UUID ko'rinishida chiqarmaymiz
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(formData.site)) return "—";
    return formData.site;
  }, [formData.site, plants, sites, activeSite, companiesList]);

  const techOptions = useMemo<ComboboxOption[]>(() => {
    return TECHNOLOGY_OPTIONS.map((tech) => {
      const matchCount = (machines || []).filter((m: any) => {
        const dept = (m.department || "").toLowerCase();
        const tid = tech.id.toLowerCase();
        if (tid === "offset") return dept.includes("offset") || dept.includes("ofset");
        if (tid === "flexo") return dept.includes("flexo") || dept.includes("flekso");
        if (tid === "jacquard") return dept.includes("jacquard") || dept.includes("jakkard") || dept.includes("to'quv");
        if (tid === "termo") return dept.includes("termo") || dept.includes("post") || dept.includes("pardoz") || dept.includes("kesish");
        if (tid === "post-press") return dept.includes("post") || dept.includes("pardoz") || dept.includes("kesish") || dept.includes("packag") || dept.includes("qadoq");
        return dept.includes(tid);
      }).length;
      return {
        value: tech.id,
        label: tech.name,
        description: tech.description,
        equipmentCount: matchCount,
      };
    });
  }, [machines]);

  const machineOptions = useMemo<ComboboxOption[]>(() => {
    return currentDeptMachines.map((mach: any) => ({
      value: mach.code || mach.name,
      label: mach.code ? `[${mach.code}] ${mach.name}` : mach.name,
      code: mach.code,
      name: mach.name,
      department: mach.department,
      features: mach.features,
      format: mach.format,
      speed: mach.speed,
      status: mach.status || "Idle",
      hourlyRate: mach.hourlyRate,
    }));
  }, [currentDeptMachines]);

  const readinessFallbackData = useMemo(() => ({
    customer: formData.customer,
    product: formData.product,
    machine: formData.pressMachine,
    department: formData.department,
    quantity: formData.quantity,
    deadline: formData.deadline,
  }), [
    formData.customer,
    formData.product,
    formData.pressMachine,
    formData.department,
    formData.quantity,
    formData.deadline,
  ]);

  const [previewFile, setPreviewFile] = useState<ViewableFile | null>(null);
  const [carouselApi, setCarouselApi] = useState<CarouselApi>();
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  const tEnhance = useTranslations("OverviewEnhancements");
  const tFileViewer = useTranslations("FileViewer");

  // Department technology flags
  const isTermo = formData.department === "Termo";
  const isFlexo = !isTermo && (formData.department === "Flexo" || (formData.recipe ? formData.recipe.startsWith("FLEXO_") : false));
  const isJacquard = !isTermo && (formData.department === "Jacquard" || (formData.recipe ? formData.recipe.startsWith("JACQ_") : false));
  const isOffset = !isFlexo && !isJacquard && !isTermo;

  // Dynamic Inks & Printing Stations (Read-only summary derived from Specs & Drawing)
  const frontColors: SideColorConfig = formData.frontColors || { c: false, m: false, y: false, k: false };
  const backColors: SideColorConfig = formData.backColors || { c: false, m: false, y: false, k: false };
  const spotColorItems: SpotColorItem[] = formData.spotColorItems || (
    formData.spotColors && formData.spotColors.length > 0
      ? formData.spotColors.map((name, i) => ({
          id: `spot-${i}`,
          name,
          code: name.split(" ")[1] || "PMS",
          hex: name.includes("021") ? "#fe5000" : name.includes("871") ? "#84754e" : "#2563eb",
          side: "front" as const,
        }))
      : []
  );

  const frontProcessCount = (frontColors.c ? 1 : 0) + (frontColors.m ? 1 : 0) + (frontColors.y ? 1 : 0) + (frontColors.k ? 1 : 0);
  const frontSpots = spotColorItems.filter((s) => s.side === "front" || s.side === "both");
  const frontTotal = frontProcessCount + frontSpots.length;

  const backProcessCount = (backColors.c ? 1 : 0) + (backColors.m ? 1 : 0) + (backColors.y ? 1 : 0) + (backColors.k ? 1 : 0);
  const backSpots = spotColorItems.filter((s) => s.side === "back" || s.side === "both");
  const backTotal = backProcessCount + backSpots.length;

  const dynamicColorNotation = `${frontTotal}+${backTotal}`;

  // Effective Hole Parameters
  const effectiveHoleSize = formData.holeSize !== undefined
    ? formData.holeSize
    : (formData.itemCategory === "Hangtag" ? 4 : 0);
  const effectiveHolePos = (formData.holePosition || (formData.itemCategory === "Hangtag" ? "top-center" : "none")) as "top-center" | "top-left" | "top-right" | "left-center" | "right-center" | "both-sides-fold" | "none";
  const effectiveHoleOffset = formData.holeOffset ?? 6;

  // Multi-Layer Mounting (Kashirovka) Calculations
  const kashirovkaMode = formData.kashirovkaMode || "none";
  const kashirovkaLayers = useMemo(() => {
    if (kashirovkaMode === "none") return [];
    if (formData.kashirovkaLayers && formData.kashirovkaLayers.length > 0) {
      return formData.kashirovkaLayers;
    }
    return syncKashirovkaLayerColors(
      getDefaultKashirovkaLayers(kashirovkaMode, formData.paperStock, formData.coating, formData.paperDensity),
      formData.frontColors,
      formData.backColors,
      formData.spotColorItems,
      formData.colorsConfig
    );
  }, [
    kashirovkaMode,
    formData.kashirovkaLayers,
    formData.paperStock,
    formData.coating,
    formData.paperDensity,
    formData.frontColors,
    formData.backColors,
    formData.spotColorItems,
    formData.colorsConfig,
  ]);

  const kashirovkaTotals = useMemo(
    () => calculateKashirovkaTotals(kashirovkaMode, kashirovkaLayers, formData.kashirovkaGlueGsm),
    [kashirovkaMode, kashirovkaLayers, formData.kashirovkaGlueGsm]
  );

  // Size Breakdown Calculations
  const hasSizes = Boolean(formData.sizes && formData.sizes.length > 0);
  const totalSizesQty = formData.sizes?.reduce((sum, s) => sum + (Number(s.quantity) || 0), 0) ?? 0;

  // Print Planning Engine calculation (Front/Back printing, CTP plates, sheets, impressions)
  const printPlan = useMemo(() => {
    return calculatePrintPlanning({
      targetQuantity: formData.quantity || 0,
      piecesPerSheet: hasSizes && formData.sizes ? formData.sizes.length : 10,
      frontColors: formData.frontColors || { c: false, m: false, y: false, k: false },
      backColors: formData.backColors || { c: false, m: false, y: false, k: false },
      spotColors: spotColorItems,
      printMethod: formData.printMethod,
      parentSheetW: formData.parentSheetW || 1000,
      parentSheetH: formData.parentSheetH || 700,
      pressSheetW: formData.pressSheetW || 500,
      pressSheetH: formData.pressSheetH || 700,
      paperGsm: 300,
      kashirovkaPlates: kashirovkaPlatesPerForm(kashirovkaMode, kashirovkaLayers, formData.kashirovkaStrategy),
    });
  }, [
    kashirovkaMode,
    kashirovkaLayers,
    formData.kashirovkaStrategy,
    formData.quantity,
    hasSizes,
    formData.sizes,
    formData.frontColors,
    formData.backColors,
    spotColorItems,
    formData.printMethod,
    formData.parentSheetW,
    formData.parentSheetH,
    formData.pressSheetW,
    formData.pressSheetH,
  ]);

  // Array of proof photos (defaults to photoUrls array or single photoUrl)
  const photos = React.useMemo(() => {
    if (formData.photoUrls && formData.photoUrls.length > 0) {
      return formData.photoUrls;
    }
    return formData.photoUrl ? [formData.photoUrl] : [];
  }, [formData.photoUrls, formData.photoUrl]);

  // Front/back artwork previews already uploaded for the order (SKU table or the
  // single artwork pair). Offered as proof photos so nobody re-uploads them.
  const artworkProofCandidates = React.useMemo(() => {
    const isImageUrl = (u?: string) =>
      !!u && (u.startsWith("data:image/") || /\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(u));
    const out: string[] = [];
    const seen = new Set<string>();
    const push = (thumb?: string, url?: string, dedupeKey?: string) => {
      const src = thumb || (isImageUrl(url) ? url : undefined);
      if (!src) return;
      const key = dedupeKey || src;
      if (seen.has(key) || seen.has(src)) return;
      seen.add(key);
      seen.add(src);
      out.push(src);
    };
    for (const a of formData.skuArtworks ?? []) {
      push(a.frontArtworkThumb, a.frontArtworkUrl, a.frontArtworkName && `front:${a.frontArtworkName}`);
      push(a.backArtworkThumb, a.backArtworkUrl, a.backArtworkName && `back:${a.backArtworkName}`);
    }
    push(undefined, formData.artworkFront);
    push(undefined, formData.artworkBack);
    return out;
  }, [formData.skuArtworks, formData.artworkFront, formData.artworkBack]);

  // The artwork set is offered once as a single combined sheet. Its signature is
  // remembered per order, so a new or replaced artwork brings the offer back.
  const artworkProofSignature = React.useMemo(() => {
    let h = 5381;
    const s = artworkProofCandidates.join("|");
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return `${artworkProofCandidates.length}-${(h >>> 0).toString(36)}`;
  }, [artworkProofCandidates]);
  const artworkProofStorageKey = `wo-artwork-proof:${data?.docNo || tabId}`;
  const [handledArtworkSignature, setHandledArtworkSignature] = useState<string | null>(() => {
    try {
      return typeof window !== "undefined" ? window.localStorage.getItem(artworkProofStorageKey) : null;
    } catch {
      return null;
    }
  });
  const [isComposingArtworkProof, setIsComposingArtworkProof] = useState(false);

  const showArtworkProofOffer =
    artworkProofCandidates.length > 0 &&
    handledArtworkSignature !== artworkProofSignature &&
    !artworkProofCandidates.every((src) => photos.includes(src));

  const markArtworkProofHandled = () => {
    setHandledArtworkSignature(artworkProofSignature);
    try {
      window.localStorage.setItem(artworkProofStorageKey, artworkProofSignature);
    } catch {
      // storage unavailable: the offer just hides for this session
    }
  };

  const composeArtworkSheet = async (sources: string[]): Promise<File | null> => {
    const loaded = await Promise.all(
      sources.map(
        (src) =>
          new Promise<HTMLImageElement | null>((resolve) => {
            const img = new Image();
            const url = getDisplayImageUrl(src);
            if (/^https?:/i.test(url)) img.crossOrigin = "anonymous";
            img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
            img.onerror = () => resolve(null);
            img.src = url;
          })
      )
    );
    const imgs = loaded.filter((i): i is HTMLImageElement => !!i);
    if (imgs.length === 0) return null;

    // Keep previews at their own resolution (no upscaling blur), capped for size
    const cellH = Math.min(1200, Math.max(...imgs.map((i) => i.naturalHeight)));
    const gap = Math.max(12, Math.round(cellH * 0.04));
    const pad = gap;
    const cols = imgs.length <= 4 ? imgs.length : Math.ceil(Math.sqrt(imgs.length));
    const rows: { img: HTMLImageElement; w: number }[][] = [];
    imgs.forEach((img, i) => {
      if (i % cols === 0) rows.push([]);
      rows[rows.length - 1].push({ img, w: Math.round((img.naturalWidth / img.naturalHeight) * cellH) });
    });
    const rowWidths = rows.map((r) => r.reduce((sum, c) => sum + c.w, 0) + gap * (r.length - 1));
    const width = Math.max(...rowWidths) + pad * 2;
    const height = rows.length * cellH + gap * (rows.length - 1) + pad * 2;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    rows.forEach((row, r) => {
      let x = pad + (width - pad * 2 - rowWidths[r]) / 2;
      const y = pad + r * (cellH + gap);
      for (const c of row) {
        ctx.drawImage(c.img, x, y, c.w, cellH);
        ctx.strokeStyle = "#e5e7eb";
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, c.w, cellH);
        x += c.w + gap;
      }
    });

    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) return null;
      return new File([blob], `artwork-proof-${data?.docNo || tabId}.png`, { type: "image/png" });
    } catch {
      // Canvas tainted by a cross-origin image
      return null;
    }
  };

  const handleAddArtworkProofs = async () => {
    if (artworkProofCandidates.length === 0 || isComposingArtworkProof) return;
    setIsComposingArtworkProof(true);
    try {
      const sheet = await composeArtworkSheet(artworkProofCandidates);
      if (!sheet) return;
      markArtworkProofHandled();
      await uploadProofFiles([sheet]);
    } finally {
      setIsComposingArtworkProof(false);
    }
  };

  const handleDismissArtworkProofs = () => markArtworkProofHandled();

  // Sync active photo index with carousel API selection
  React.useEffect(() => {
    if (!carouselApi) return;
    const onSelect = () => {
      setActivePhotoIndex(carouselApi.selectedScrollSnap());
    };
    carouselApi.on("select", onSelect);
    return () => {
      carouselApi.off("select", onSelect);
    };
  }, [carouselApi]);

  const [isPhotoAddOpen, setIsPhotoAddOpen] = useState(false);
  const [isPhotoDragOver, setIsPhotoDragOver] = useState(false);

  const [proofUploads, setProofUploads] = useState<
    { id: string; name: string; size: number; loaded: number; state: "uploading" | "done" | "error" }[]
  >([]);

  const setProofUploadState = (id: string, patch: Partial<(typeof proofUploads)[number]>) =>
    setProofUploads((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));

  const putWithProgress = (url: string, file: File, onProgress: (loaded: number) => void) =>
    new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", url);
      xhr.setRequestHeader("Content-Type", file.type);
      xhr.upload.onprogress = (ev) => onProgress(ev.loaded);
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`HTTP ${xhr.status}`)));
      xhr.onerror = () => reject(new Error("network"));
      xhr.onabort = () => reject(new Error("aborted"));
      xhr.send(file);
    });

  const uploadProofFiles = async (files: File[]) => {
    if (files.length === 0) return;
    const batchId = Date.now();
    const uploadIds = files.map((_, i) => `proof-up-${batchId}-${i}`);
    setProofUploads((prev) => [
      ...prev,
      ...files.map((f, i) => ({ id: uploadIds[i], name: f.name, size: f.size, loaded: 0, state: "uploading" as const })),
    ]);
    const uploadedUrls: string[] = [];
    const newAttachments: OrderAttachment[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const uploadId = uploadIds[i];
      let finalUrl = "";
      try {
        const res = await fetch(`/api/v1/production/work-orders/${data?.docNo || tabId}/files`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            docNo: data?.docNo || tabId,
            fileName: file.name,
            fileType: file.type,
            fileSize: `${(file.size / 1024).toFixed(1)} KB`,
            category: "proofs",
          }),
        });
        const resData = await res.json();
        if (resData.success && resData.uploadUrl) {
          await putWithProgress(resData.uploadUrl, file, (loaded) => setProofUploadState(uploadId, { loaded }));
          finalUrl = resData.downloadUrl;
          uploadedUrls.push(finalUrl);
        } else {
          finalUrl = URL.createObjectURL(file);
          uploadedUrls.push(finalUrl);
        }
      } catch {
        // Fallback to durable base64 DataURL if S3/network is unreachable
        finalUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = (ev) => resolve(ev.target?.result as string || "");
          reader.onerror = () => resolve("");
          reader.onprogress = (ev) => setProofUploadState(uploadId, { loaded: ev.loaded });
          reader.readAsDataURL(file);
        });
        if (!finalUrl) {
          setProofUploadState(uploadId, { state: "error" });
          continue;
        }
        uploadedUrls.push(finalUrl);
      }
      setProofUploadState(uploadId, { loaded: file.size, state: "done" });

      newAttachments.push({
        id: `att-proof-${Date.now()}-${i}`,
        name: file.name,
        size: `${(file.size / 1024).toFixed(1)} KB`,
        type: file.type || "image/jpeg",
        date: new Date().toISOString().slice(0, 16).replace("T", " "),
        isImage: true,
        url: finalUrl,
      });
    }

    // 1. Yangilangan rasmlar galereyasi
    const updatedPhotos = [...photos, ...uploadedUrls];
    handleFieldChange("photoUrls", updatedPhotos);
    if (!formData.photoUrl && uploadedUrls[0]) {
      handleFieldChange("photoUrl", uploadedUrls[0]);
    }

    // 2. "Fayllar va hujjatlar" (FilesTab) bo'limiga biriktirish
    if (setOrderAttachments) {
      setOrderAttachments((prev) => [...newAttachments, ...prev]);
    }

    onMarkUnsaved();

    // Keep finished rows visible briefly, failed ones a bit longer
    const doneIds = new Set(uploadIds);
    setTimeout(() => {
      setProofUploads((prev) => prev.filter((u) => !(doneIds.has(u.id) && u.state === "done")));
    }, 1200);
    setTimeout(() => {
      setProofUploads((prev) => prev.filter((u) => !doneIds.has(u.id)));
    }, 5000);
  };

  const pickImageFiles = (list: FileList | DataTransferItemList | null | undefined): File[] => {
    if (!list) return [];
    const out: File[] = [];
    for (let i = 0; i < list.length; i++) {
      const entry = list[i];
      const file = entry instanceof File ? entry : entry.kind === "file" ? entry.getAsFile() : null;
      if (file && file.type.startsWith("image/")) {
        out.push(
          file.name && file.name !== "image.png"
            ? file
            : new File([file], `paste-${Date.now()}-${i}.${file.type.split("/")[1] || "png"}`, { type: file.type })
        );
      }
    }
    return out;
  };

  const handlePhotoDrop = (e: React.DragEvent) => {
    if (isOperator) return;
    e.preventDefault();
    e.stopPropagation();
    setIsPhotoDragOver(false);
    const files = pickImageFiles(e.dataTransfer.files);
    if (files.length > 0) {
      setIsPhotoAddOpen(false);
      void uploadProofFiles(files);
    }
  };

  const photoDragProps = isOperator
    ? {}
    : {
        onDragOver: (e: React.DragEvent) => {
          if (!Array.from(e.dataTransfer.types).includes("Files")) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = "copy";
          if (!isPhotoDragOver) setIsPhotoDragOver(true);
        },
        onDragLeave: (e: React.DragEvent) => {
          e.stopPropagation();
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setIsPhotoDragOver(false);
        },
        onDrop: handlePhotoDrop,
      };

  // Ctrl+V while the add-photo popover is open pastes images from the clipboard
  useEffect(() => {
    if (!isPhotoAddOpen || isOperator) return;
    const onPaste = (e: ClipboardEvent) => {
      const files = pickImageFiles(e.clipboardData?.items);
      if (files.length === 0) return;
      e.preventDefault();
      setIsPhotoAddOpen(false);
      void uploadProofFiles(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  const handleRemovePhoto = (indexToRemove: number) => {
    const removedUrl = photos[indexToRemove];
    const updated = photos.filter((_, idx) => idx !== indexToRemove);
    handleFieldChange("photoUrls", updated);
    handleFieldChange("photoUrl", updated[0] || "");
    // An artwork preview stays an artwork file; keep its attachment
    if (removedUrl && setOrderAttachments && !artworkProofCandidates.includes(removedUrl)) {
      setOrderAttachments((prev) => prev.filter((a) => a.url !== removedUrl));
    }
    onMarkUnsaved();
  };

  // Auto-suggested product name calculations based on ERP order parameters
  const suggestedNames = useMemo(
    () =>
      ({
        standard: generateSuggestedProductName(formData, "standard"),
        compact: generateSuggestedProductName(formData, "compact"),
        client: generateSuggestedProductName(formData, "client"),
        code: generateSuggestedProductName(formData, "code"),
      }) satisfies Record<ProductNameNamingPreset, string>,
    [formData]
  );
  const suggestedProductName = suggestedNames.standard;

  const namingPresetOptions: { preset: ProductNameNamingPreset; label: string; mono?: boolean }[] = [
    { preset: "standard", label: tOrder("namingStandard") },
    { preset: "compact", label: tOrder("namingCompact") },
    { preset: "client", label: tOrder("namingClient") },
    { preset: "code", label: tOrder("namingCode"), mono: true },
  ];

  const [isNamingPopoverOpen, setIsNamingPopoverOpen] = useState(false);

  const handleApplySuggestedName = (preset: ProductNameNamingPreset = "standard") => {
    let chosen = suggestedNames[preset];

    // Retain custom quote suffix if present, e.g. — "Brand / Notes"
    const currentName = formData.product || "";
    const quoteMatch = currentName.match(/(?:—|-)\s*"([^"]+)"\s*$/);
    if (quoteMatch && quoteMatch[1]) {
      chosen = generateSuggestedProductName(formData, preset, quoteMatch[1]);
    }

    handleFieldChange("product", chosen);
    onMarkUnsaved();
    setIsNamingPopoverOpen(false);
  };


  return (
    <TabsContent value="overview" className="@container flex-1 overflow-y-auto p-4 m-0 space-y-4">
      <FilePreviewDialog 
        isOpen={!!previewFile} 
        onOpenChange={(open) => !open && setPreviewFile(null)} 
        file={previewFile} 
      />
      {/* Document Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 px-3.5 bg-card border border-border rounded-lg shadow-2xs">
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {/* Status selector (Disabled for Operator) */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground font-medium">{tOrder("status")}:</span>
            <Select 
              value={formData.status} 
              onValueChange={(val: any) => {
                if (!val) return;
                // In Production / Completed come from the route steps, not from this select.
                handleFieldChange("status", deriveWorkOrderStatus(val, formData.stage));
              }}
              disabled={isOperator}
            >
              <SelectTrigger
                className={cn(
                  "h-7 text-xs font-semibold rounded-full px-3 border shadow-2xs transition-colors",
                  isOperator ? "cursor-default opacity-85" : "cursor-pointer",
                  formData.status === "Draft" && "bg-muted text-muted-foreground border-border",
                  (formData.status === "Active" || formData.status === "In Production") && "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
                  formData.status === "Completed" && "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30",
                  formData.status === "Cancelled" && "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30"
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Draft">Draft</SelectItem>
                <SelectItem value="Active">Active</SelectItem>
                <SelectItem value="In Production" disabled>In Production</SelectItem>
                <SelectItem value="Completed" disabled>Completed</SelectItem>
                <SelectItem value="Cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Priority selector (Disabled for Operator) */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground font-medium">{tOrder("priority")}:</span>
            <Select 
              value={formData.priority} 
              onValueChange={(val: any) => val && handleFieldChange("priority", val)}
              disabled={isOperator}
            >
              <SelectTrigger
                className={cn(
                  "h-7 text-xs font-semibold rounded-full px-3 border shadow-2xs transition-colors",
                  isOperator ? "cursor-default opacity-85" : "cursor-pointer",
                  formData.priority === "Urgent" && "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30",
                  formData.priority === "High" && "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30",
                  formData.priority === "Normal" && "bg-muted text-muted-foreground border-border"
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Normal">Normal</SelectItem>
                <SelectItem value="High">High</SelectItem>
                <SelectItem value="Urgent">Urgent</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="hidden sm:block h-4 w-px bg-border" />

          {/* Site & Order Type (Clean text, no badge clutter) */}
          <div className="hidden lg:flex items-center gap-1.5 text-xs text-muted-foreground">
            <Building2 className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <span className="font-medium text-foreground">{displaySiteName}</span>
            <span className="text-border mx-0.5">•</span>
            <span>{data.orderType === "Sample" ? "Sample Order" : "Production Order"}</span>
          </div>

          {/* Material Spisanie & Reservation Status */}
          {materialStatus === "closed" && materialIssueDocNo ? (
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 gap-1 font-mono">
              <Boxes className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              <span>Chiqim: {materialIssueDocNo}</span>
            </Badge>
          ) : materialStatus === "issued" ? (
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 gap-1">
              <Boxes className="w-3 h-3" />
              <span>Xomashyo sexda</span>
            </Badge>
          ) : materialStatus === "reserved" ? (
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30 gap-1">
              <Boxes className="w-3 h-3" />
              <span>Xomashyo band</span>
            </Badge>
          ) : materialStatus === "planned" ? (
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30 gap-1">
              <Boxes className="w-3 h-3" />
              <span>Xomashyo berilmagan</span>
            </Badge>
          ) : null}
        </div>
      </div>


      <div className="grid grid-cols-1 @7xl:grid-cols-3 gap-4">
        {/* Left Column (2/3 width on xl screens) */}
        <div className="@container @7xl:col-span-2 space-y-4">
          <div className="grid grid-cols-1 @3xl:grid-cols-2 gap-4 items-start @3xl:items-stretch">
        {/* Card 1: Order Photo & Sample Reference — square when stacked, matches Requisites height side by side */}
        <div
          className={cn(
            "@container relative p-4 bg-card border rounded-lg flex flex-col w-full aspect-square @3xl:aspect-auto @3xl:h-0 @3xl:min-h-full transition-colors",
            isPhotoDragOver && !isPhotoAddOpen ? "border-primary" : "border-border"
          )}
          {...photoDragProps}
        >
          {isPhotoDragOver && !isPhotoAddOpen && (
            <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-1.5 rounded-lg bg-background/85">
              <UploadCloud className="w-5 h-5 text-primary" />
              <span className="text-xs font-medium text-foreground">{tOrder("dropPhotoHint")}</span>
            </div>
          )}
          <div className="flex items-center justify-between pb-2 border-b border-border shrink-0">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-primary shrink-0" />
              <span className="font-semibold text-sm text-foreground truncate">{tOrder("sampleProofTitle")}</span>
              {photos.length > 0 && (
                <span className="text-[11px] font-mono text-muted-foreground">
                  {activePhotoIndex + 1}/{photos.length}
                </span>
              )}
            </div>
            {!isOperator && (
              <Popover open={isPhotoAddOpen} onOpenChange={setIsPhotoAddOpen}>
                <PopoverTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-foreground"
                      title={tOrder("addPhoto")}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </Button>
                  }
                />
                <PopoverContent align="end" className="w-64 p-2">
                  <div
                    className={cn(
                      "flex flex-col items-center justify-center gap-1.5 rounded border border-dashed px-3 py-5 text-center transition-colors",
                      isPhotoDragOver ? "border-primary bg-primary/5" : "border-border bg-muted/20"
                    )}
                    {...photoDragProps}
                  >
                    <UploadCloud className="w-5 h-5 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground">{tOrder("dropPhotoHint")}</span>
                    <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      Ctrl+V
                    </kbd>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-2 h-7 w-full text-xs"
                    onClick={() => document.getElementById("wo-photo-add-input")?.click()}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    {tOrder("choosePhotoFile")}
                  </Button>
                </PopoverContent>
              </Popover>
            )}
          </div>

          {!isOperator && showArtworkProofOffer && (
            <div className="shrink-0 mt-2 flex items-center gap-2 rounded border border-border bg-muted/30 px-2 py-1">
              <div className="flex h-7 shrink-0 items-center gap-px overflow-hidden rounded-[3px] border border-border bg-white p-0.5">
                {artworkProofCandidates.slice(0, 6).map((src, idx) => (
                  <img
                    key={`art-sug-${idx}`}
                    src={getDisplayImageUrl(src)}
                    alt=""
                    className="h-full w-auto max-w-5 object-contain"
                  />
                ))}
              </div>
              <span className="flex-1 min-w-0 truncate text-xs text-muted-foreground">
                {tEnhance("proofFromArtwork")}
                {artworkProofCandidates.length > 1 && (
                  <span className="ml-1 font-mono tabular-nums">×{artworkProofCandidates.length}</span>
                )}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-6 px-2 text-xs shrink-0"
                disabled={isComposingArtworkProof}
                onClick={() => void handleAddArtworkProofs()}
              >
                {isComposingArtworkProof ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                {tEnhance("proofAddArtwork")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6 shrink-0 text-muted-foreground hover:text-foreground"
                title={tEnhance("proofDismiss")}
                onClick={handleDismissArtworkProofs}
              >
                <X className="w-3 h-3" />
              </Button>
            </div>
          )}

          <div className="flex-1 min-h-0 flex flex-col pt-2">
            {photos.length > 0 ? (
              <div className="relative group w-full h-full flex-1 min-h-0 rounded overflow-hidden bg-muted/30 border border-border/80">
                <Carousel
                  setApi={setCarouselApi}
                  className="w-full h-full"
                  opts={{ loop: true }}
                >
                  <CarouselContent className="h-full ml-0">
                    {photos.map((src, index) => (
                      <CarouselItem key={`${src}-${index}`} className="pl-0 h-full relative flex items-center justify-center">
                        <img
                          src={getDisplayImageUrl(src)}
                          alt={`${tOrder("sampleProofTitle")} ${index + 1}`}
                          className="w-full h-full object-cover select-none cursor-pointer"
                          onError={(e) => {
                            const target = e.currentTarget as HTMLImageElement;
                            if (target.src !== "/sample-proof.jpg" && !target.src.endsWith("/sample-proof.jpg")) {
                              target.src = "/sample-proof.jpg";
                            }
                          }}
                          onClick={() => {
                            handleFieldChange("photoUrl", photos[activePhotoIndex] || photos[0]);
                            onOpenLightbox();
                          }}
                        />
                      </CarouselItem>
                    ))}
                  </CarouselContent>

                  {photos.length > 1 && (
                    <>
                      <CarouselPrevious
                        variant="secondary"
                        size="icon-xs"
                        className="absolute left-1.5 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-background/90 hover:bg-background shadow-xs border-border opacity-0 group-hover:opacity-100 transition-opacity z-10"
                      />
                      <CarouselNext
                        variant="secondary"
                        size="icon-xs"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-background/90 hover:bg-background shadow-xs border-border opacity-0 group-hover:opacity-100 transition-opacity z-10"
                      />
                    </>
                  )}
                </Carousel>

                {/* Hover Actions */}
                <div className="absolute top-1.5 right-1.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    className="h-6 w-6 rounded bg-background/90 hover:bg-background shadow-xs text-foreground cursor-pointer"
                    title={tOrder("fullScreenView")}
                    onClick={() => {
                      handleFieldChange("photoUrl", photos[activePhotoIndex] || photos[0]);
                      onOpenLightbox();
                    }}
                  >
                    <Maximize2 className="w-3 h-3" />
                  </Button>
                  {!isOperator && (
                    <Button
                      type="button"
                      size="icon"
                      variant="secondary"
                      className="h-6 w-6 rounded bg-background/90 hover:bg-background shadow-xs text-muted-foreground hover:text-destructive cursor-pointer"
                      title={tOrder("removePhoto")}
                      onClick={() => handleRemovePhoto(activePhotoIndex)}
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  )}
                </div>

                {/* Minimalist Floating Thumbnails */}
                {photos.length > 1 && (
                  <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 flex items-center gap-1 px-1 py-0.5 rounded bg-background/80 backdrop-blur-xs border border-border/60 shadow-2xs max-w-[90%] overflow-x-auto z-10">
                    {photos.map((src, idx) => (
                      <button
                        type="button"
                        key={`thumb-${idx}`}
                        onClick={() => carouselApi?.scrollTo(idx)}
                        className={cn(
                          "relative shrink-0 w-6 h-6 rounded-[3px] overflow-hidden border transition-all cursor-pointer",
                          activePhotoIndex === idx
                            ? "border-primary opacity-100"
                            : "border-transparent opacity-50 hover:opacity-90"
                        )}
                      >
                        <img
                          src={getDisplayImageUrl(src)}
                          alt=""
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            const target = e.currentTarget as HTMLImageElement;
                            if (target.src !== "/sample-proof.jpg" && !target.src.endsWith("/sample-proof.jpg")) {
                              target.src = "/sample-proof.jpg";
                            }
                          }}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div
                className={cn(
                  "border border-dashed border-border rounded p-4 flex flex-col items-center justify-center text-center bg-muted/20 transition-colors w-full h-full flex-1",
                  !isOperator && "hover:border-border/80 cursor-pointer"
                )}
                onClick={!isOperator ? () => setIsPhotoAddOpen(true) : undefined}
              >
                <ImageIcon className="w-5 h-5 text-muted-foreground mb-1.5" />
                <p className="text-xs text-muted-foreground">{tOrder("attachSamplePhoto")}</p>
              </div>
            )}

            {proofUploads.length > 0 && (
              <div className="shrink-0 mt-2 space-y-1">
                {proofUploads.map((u) => {
                  const pct = u.size > 0 ? Math.min(100, Math.round((u.loaded / u.size) * 100)) : 0;
                  return (
                    <div key={u.id} className="rounded border border-border bg-muted/20 px-2 py-1">
                      <div className="flex items-center gap-1.5 text-[11px]">
                        {u.state === "uploading" ? (
                          <Loader2 className="w-3 h-3 shrink-0 animate-spin text-muted-foreground" />
                        ) : u.state === "done" ? (
                          <Check className="w-3 h-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <AlertCircle className="w-3 h-3 shrink-0 text-destructive" />
                        )}
                        <span className="flex-1 min-w-0 truncate text-foreground">{u.name}</span>
                        <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                          {u.state === "error" ? tOrder("uploadFailed") : `${pct}%`}
                        </span>
                      </div>
                      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn(
                            "h-full rounded-full transition-[width] duration-150",
                            u.state === "error" ? "bg-destructive" : u.state === "done" ? "bg-emerald-500" : "bg-primary"
                          )}
                          style={{ width: `${u.state === "error" ? 100 : pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {!isOperator && (
              <input
                type="file"
                id="wo-photo-add-input"
                className="hidden"
                accept="image/*"
                multiple
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  setIsPhotoAddOpen(false);
                  void uploadProofFiles(files);
                }}
              />
            )}
          </div>
        </div>

        {/* Card 2: General Requisites & Customer */}
        <div className="@container p-4 bg-card border border-border rounded-lg space-y-3 min-w-0 @3xl:self-start">
          <div className="flex items-center justify-between pb-2 border-b border-border">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-primary shrink-0" />
              <span className="font-semibold text-sm text-foreground truncate">{tOrder("docRequisites")}</span>
            </div>
            {isOperator && (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <Lock className="size-3" />
                {tFileViewer("readOnly")}
              </span>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1">
                {tOrder("customerLabel")} <span className="text-destructive font-bold">*</span>
              </label>
              <div className="flex items-center gap-1.5">
                <div
                  id="wo-input-customer"
                  tabIndex={-1}
                  className={cn(
                    "flex-1 min-w-0 rounded-md transition-colors",
                    errors?.customer && "ring-1 ring-destructive border border-destructive"
                  )}
                >
                  <ComboboxSelect
                    items={customerOptions}
                    value={formData.customer}
                    onValueChange={(val) => {
                      handleFieldChange("customer", val);
                      if (errors?.customer && setErrors) {
                        setErrors((prev) => {
                          const next = { ...prev };
                          delete next.customer;
                          return next;
                        });
                      }
                      onMarkUnsaved();
                    }}
                    disabled={isOperator}
                    actionLabel={!isOperator ? (tOrder("addCustomer") || "Yangi mijoz qo'shish...") : undefined}
                    onAction={!isOperator ? (search) => handleOpenNewCustomer(search) : undefined}
                    placeholder={tOrder("selectCustomer") || "Select customer..."}
                    className="h-8 text-xs bg-muted/30 w-full"
                    contentClassName="w-[320px]"
                  />
                </div>
                {formData.customer && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={handleOpenCurrentCustomer}
                    title={tOrder("openCustomerCard")}
                    className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
              {errors?.customer && (
                <p className="text-[11px] text-destructive mt-1 font-medium">{errors.customer}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-muted-foreground">
                  {tOrder("productLabel")} <span className="text-destructive font-bold">*</span>
                </label>
                {!isOperator && (
                  <Popover open={isNamingPopoverOpen} onOpenChange={setIsNamingPopoverOpen}>
                    <PopoverTrigger
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          className="h-5 px-1.5 text-[11px] text-primary hover:text-primary hover:bg-primary/10 gap-1 font-medium transition-colors cursor-pointer"
                          title={tOrder("autoNamingTooltip")}
                        >
                          <Sparkles className="w-3 h-3 text-amber-500" />
                          <span>{tOrder("autoNaming")}</span>
                          <ChevronsUpDown className="w-2.5 h-2.5 opacity-60" />
                        </Button>
                      }
                    />
                    <PopoverContent align="end" className="w-80 p-2 text-xs space-y-2 bg-popover border border-border shadow-lg z-50">
                      <div className="flex items-center justify-between pb-1.5 border-b border-border">
                        <div className="flex items-center gap-1.5 font-semibold text-foreground text-xs">
                          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                          <span>{tOrder("namingFormats")}</span>
                        </div>
                      </div>
                      <div className="space-y-0.5">
                        {namingPresetOptions.map(({ preset, label, mono }) => {
                          const value = suggestedNames[preset];
                          const isCurrent = value === formData.product;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => handleApplySuggestedName(preset)}
                              className="w-full text-left px-2 py-1.5 rounded-md hover:bg-muted text-xs transition-colors cursor-pointer group border border-transparent hover:border-border"
                            >
                              <div className="flex items-center justify-between gap-2 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                                <span>{label}</span>
                                {isCurrent && <Check className="size-3 text-primary" />}
                              </div>
                              <div
                                className={cn(
                                  "text-xs text-foreground group-hover:text-primary line-clamp-2 mt-0.5",
                                  mono && "font-mono"
                                )}
                              >
                                {value}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </PopoverContent>
                  </Popover>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <Input 
                    value={formData.product} 
                    id="wo-input-product"
                    onChange={(e) => {
                      handleFieldChange("product", e.target.value);
                      if (errors?.product && setErrors) {
                        setErrors((prev) => {
                          const next = { ...prev };
                          delete next.product;
                          return next;
                        });
                      }
                    }}
                    disabled={isOperator}
                    className={cn(
                      "h-8 text-xs bg-muted/30 font-medium disabled:opacity-85 pr-8",
                      errors?.product && "border-destructive focus-visible:ring-destructive ring-1 ring-destructive"
                    )} 
                    placeholder={tOrder("selectProductOrRecipe")}
                  />
                  {!isOperator && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleApplySuggestedName("standard")}
                      title={tOrder("autoNamingTooltip")}
                      className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6 text-muted-foreground hover:text-amber-500 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>

                {!isOperator && onSelectProductTemplate && (
                  <Popover>
                    <PopoverTrigger
                      render={
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 px-2.5 text-xs gap-1.5 bg-card hover:bg-muted font-normal border-border shrink-0 cursor-pointer"
                          title={tOrder("selectRecipeTemplate")}
                        >
                          <Layers className="w-3.5 h-3.5 text-primary" />
                          <span className="hidden sm:inline font-medium">{tOrder("templateBom")}</span>
                        </Button>
                      }
                    />
                    <PopoverContent className="w-[380px] p-0 shadow-xl border border-border bg-popover" align="end">
                      <Command className="w-full">
                        <CommandInput placeholder={tOrder("searchProductOrRecipe")} className="h-8 text-xs" />
                        <CommandList className="max-h-72">
                          <CommandEmpty className="py-4 text-center text-xs text-muted-foreground">
                            Mos shablon topilmadi.
                          </CommandEmpty>

                          {(["Offset", "Flexo", "Jacquard"] as const).map((dept) => {
                            const deptSpecs = (masterSpecifications || []).filter((s) => s.department === dept);
                            if (deptSpecs.length === 0) return null;

                            return (
                              <CommandGroup key={dept} heading={`${dept} Texkartalari`}>
                                {deptSpecs.map((spec) => {
                                  const isSelected = formData.recipe === spec.code;
                                  return (
                                    <CommandItem
                                      key={spec.code}
                                      value={`${spec.code} ${spec.name} ${spec.department} ${spec.description}`}
                                      onSelect={() => onSelectProductTemplate && onSelectProductTemplate(spec as any)}
                                      className="py-2 px-2.5 cursor-pointer text-xs flex items-start gap-2.5"
                                    >
                                      <div className="mt-0.5 shrink-0">
                                        <Check className={cn("h-4 w-4 text-primary", isSelected ? "opacity-100" : "opacity-0")} />
                                      </div>
                                      <div className="flex-1 min-w-0 space-y-0.5">
                                        <div className="flex items-center gap-2">
                                          <span className="font-mono font-semibold text-[11px] text-primary">
                                            {spec.code}
                                          </span>
                                          <span className="font-medium text-foreground truncate">
                                            {spec.name}
                                          </span>
                                          <Badge variant="outline" className="ml-auto text-[10px] px-1 py-0 shrink-0 font-normal">
                                            {spec.department}
                                          </Badge>
                                        </div>
                                        <p className="text-[11px] text-muted-foreground line-clamp-1">
                                          {spec.description}
                                        </p>
                                        <div className="flex items-center gap-2 text-[10px] text-muted-foreground pt-0.5 font-mono">
                                          <span>{spec.materialsCount} xomashyo</span>
                                          <span>•</span>
                                          <span>{spec.estimatedCost}</span>
                                        </div>
                                      </div>
                                    </CommandItem>
                                  );
                                })}
                              </CommandGroup>
                            );
                          })}
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                )}
              </div>

              {errors?.product && (
                <p className="text-[11px] text-destructive mt-1 font-medium">{errors.product}</p>
              )}

              {/* Recommendation pill if current product name is empty or differs from standard suggestion */}
              {!isOperator && suggestedProductName && suggestedProductName !== formData.product && (
                <div className="flex items-center justify-between gap-2 mt-1.5 p-1.5 px-2 rounded-md bg-amber-500/10 border border-amber-500/25 text-[11px]">
                  <div className="flex items-center gap-1.5 min-w-0 truncate">
                    <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
                    <span className="text-muted-foreground shrink-0">{tOrder("namingSuggestion")}</span>
                    <span className="font-mono font-medium text-foreground truncate">{suggestedProductName}</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => handleApplySuggestedName("standard")}
                    className="h-5 px-1.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/20 shrink-0 cursor-pointer"
                  >
                    {tOrder("namingApply")}
                  </Button>
                </div>
              )}
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1">Mahsulot turi</label>
              <ProductTypeSelect
                value={formData.productType || ""}
                onChange={(val) => {
                  handleFieldChange("productType", val);
                  onMarkUnsaved();
                }}
                disabled={isOperator}
                className="h-8 text-xs bg-muted/30 disabled:opacity-85"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">
                  {tOrder("quantityLabel")} <span className="text-destructive font-bold">*</span>
                </label>
                <MoneyInput 
                  id="wo-input-quantity"
                  thousandSeparator=" "
                  allowNegative={false}
                  value={hasSizes && totalSizesQty > 0 ? totalSizesQty : (formData.quantity || "")}
                  onValueChange={(values, sourceInfo) => {
                    if (!sourceInfo || sourceInfo.source === "event") {
                      handleFieldChange("quantity", values.floatValue ?? 0);
                      onMarkUnsaved();
                      if (errors?.quantity && setErrors) {
                        setErrors((prev) => {
                          const next = { ...prev };
                          delete next.quantity;
                          return next;
                        });
                      }
                    }
                  }}
                  disabled={isOperator || (hasSizes && totalSizesQty > 0)}
                  title={
                    hasSizes && totalSizesQty > 0
                      ? "Miqdor o'lchamlar matritsasi orqali avtomatik hisoblanadi"
                      : undefined
                  }
                  placeholder="0"
                  className={cn(
                    "h-8 text-xs bg-muted/30 font-mono font-semibold disabled:opacity-85",
                    errors?.quantity && "border-destructive focus-visible:ring-destructive ring-1 ring-destructive"
                  )}
                />
                {errors?.quantity && (
                  <p className="text-[11px] text-destructive mt-1 font-medium">{errors.quantity}</p>
                )}
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">{tOrder("unitLabel")}</label>
                <ComboboxSelect 
                  items={UNIT_OPTIONS}
                  value={formData.unit || "pcs"} 
                  onValueChange={(val) => {
                    handleFieldChange("unit", val);
                    onMarkUnsaved();
                  }}
                  disabled={isOperator}
                  className="h-8 text-xs bg-muted/30 font-mono disabled:opacity-85"
                  placeholder="pcs"
                />
              </div>
            </div>

            {/* Matritsa Button directly after Quantity & Unit */}
            <div>
              <Button
                type="button"
                variant={hasSizes ? "secondary" : "outline"}
                onClick={() => onSwitchTab("specs")}
                className={cn(
                  "w-full h-8.5 text-xs px-3 font-medium cursor-pointer transition-colors shadow-2xs flex items-center justify-between",
                  hasSizes
                    ? "bg-primary/10 hover:bg-primary/15 text-primary border border-primary/25"
                    : "border-dashed border-border hover:border-primary/50 hover:bg-muted/50 text-muted-foreground hover:text-foreground"
                )}
                title={tOrder("goToSizeMatrix")}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Tag className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span className="font-semibold text-foreground truncate">
                    {hasSizes ? "O'lchamlar matritsasi" : "O'lchamlar matritsasini kiritish"}
                  </span>
                  {hasSizes && (
                    <Badge variant="outline" className="h-4.5 px-1.5 text-[10px] font-mono bg-background text-primary border-primary/30">
                      {formData.sizes!.length} razmer
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-xs shrink-0">
                  {hasSizes ? (
                    <span className="font-semibold text-[11px] font-mono text-foreground">
                      {totalSizesQty.toLocaleString()} {formData.unit}
                    </span>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">{tOrder("addEntry")}</span>
                  )}
                  <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
              </Button>
            </div>

            {!isOperator && (
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="col-span-2">
                  <label className="text-xs font-medium text-muted-foreground block mb-1">
                    {tOrder("totalAmount")} ({getCurrencySymbol(formData.currency)})
                  </label>
                  <div className="relative">
                    <MoneyInput
                      thousandSeparator=" "
                      decimalScale={formData.currency === "UZS" ? 0 : 2}
                      allowNegative={false}
                      value={formData.priceTotal || ""}
                      onValueChange={(values) => handleFieldChange("priceTotal", values.floatValue ?? 0)}
                      className="h-8 text-xs bg-muted/30 font-mono font-semibold pr-14"
                      placeholder="0"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-muted-foreground pointer-events-none">
                      {getCurrencySymbol(formData.currency)}
                    </span>
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">{tOrder("currencyLabel")}</label>
                  <ComboboxSelect
                    items={CURRENCY_OPTIONS}
                    value={formData.currency || "USD"}
                    onValueChange={(val) => {
                      handleFieldChange("currency", val);
                      onMarkUnsaved();
                    }}
                    className="h-8 text-xs bg-muted/30 font-mono font-semibold"
                    placeholder="USD"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Card 3: High-Level Technical Specifications Snapshot (Read-Only SSOT from Specs & Drawing) */}
        <div className="@container p-4 bg-card border border-border rounded-lg space-y-3 min-w-0 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <div className="flex items-center gap-2">
                <Ruler className="w-4 h-4 text-primary shrink-0" />
                <span className="font-semibold text-sm text-foreground truncate">
                  Technical specs
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {isFlexo && (
                  <Badge variant="outline" className="font-mono text-[10px] bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30">
                    Flexo Label
                  </Badge>
                )}
                {isJacquard && (
                  <Badge variant="outline" className="font-mono text-[10px] bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30">
                    Jacquard Woven
                  </Badge>
                )}
                {isOffset && (
                  <Badge variant="outline" className="font-mono text-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30">
                    Offset Print
                  </Badge>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onSwitchTab("specs")}
                  className="h-6 px-1.5 text-[11px] text-primary hover:text-primary/90 hover:bg-primary/10 gap-0.5 cursor-pointer"
                >
                  <span>Edit in Specs</span>
                  <ArrowRight className="w-3 h-3" />
                </Button>
              </div>
            </div>

            {/* ─── 1. FLEXO TEXTILE & CARE LABEL SPECS ─── */}
            {isFlexo && (
              <>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {/* Ribbon Dimensions & Fold Type */}
                  <div className="p-2.5 rounded-md bg-muted/30 border border-border space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground block">
                      Lenta o&apos;lchami (Ribbon)
                    </span>
                    <p className="font-mono font-bold text-foreground text-sm">
                      {formData.width || 30} × {formData.height || 70}{" "}
                      <span className="text-xs font-normal text-muted-foreground">mm</span>
                    </p>
                    <p className="text-[10px] text-muted-foreground truncate font-medium">
                      {FOLD_TYPE_LABELS[formData.labelFoldType || "center_fold"] || "Markazdan buklama"}
                    </p>
                  </div>

                  {/* Ribbon Substrate Material */}
                  <div className="p-2.5 rounded-md bg-muted/30 border border-border space-y-1 min-w-0">
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground block">
                      Tasma materiali (Substrate)
                    </span>
                    <p className="font-semibold text-foreground text-xs truncate" title={formData.labelMaterialType || formData.paperStock}>
                      {RIBBON_MATERIAL_LABELS[formData.labelMaterialType || ""] || formData.paperStock || "Polyester Satin (Oq)"}
                    </p>
                    <p className="text-[10px] text-muted-foreground truncate">
                      Tekstil lentasi · Flexobosma
                    </p>
                  </div>

                  {/* Wash Resistance & Cut Technology */}
                  <div className="p-2.5 rounded-md bg-muted/30 border border-border space-y-1 min-w-0">
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-blue-500 shrink-0" />
                      <span>{tOrder("washAndCut")}</span>
                    </span>
                    <p className="font-semibold text-foreground text-xs truncate">
                      {WASH_RESISTANCE_LABELS[formData.labelWashResistance || "60c"] || "60°C Chidamli"}
                    </p>
                    <div className="flex items-center gap-1 text-[10px] text-muted-foreground truncate">
                      <Badge variant="secondary" className="h-4 px-1 text-[9px] font-mono">
                        {CUT_TYPE_LABELS[formData.labelCutType || "ultrasonic"] || "Ultrasonik"}
                      </Badge>
                      <span className="truncate">{tOrder("seamlessEdges")}</span>
                    </div>
                  </div>

                  {/* Rotary Flexo Inks & Printing Sides */}
                  <div className="p-2.5 rounded-md bg-muted/30 border border-border space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground block">
                      Flexo ranglar (Inks)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-foreground text-sm">
                        {dynamicColorNotation}
                      </span>
                      <Badge variant="outline" className="text-[9px] h-4 px-1">
                        {formData.labelPrintSides === "2s" ? "2-tomonlama" : "1-tomonlama"}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-0.5">
                        {frontColors.k && <span className="w-2 h-2 rounded-full bg-zinc-950 dark:bg-zinc-100 inline-block shadow-2xs" title="Black" />}
                        {frontSpots.length > 0 && (
                          <span className="w-2 h-2 rounded-full bg-orange-500 inline-block shadow-2xs" title={`+${frontSpots.length} Spot Pantone`} />
                        )}
                        {frontColors.c && <span className="w-2 h-2 rounded-full bg-cyan-500 inline-block shadow-2xs" title="Cyan" />}
                        {frontColors.m && <span className="w-2 h-2 rounded-full bg-pink-500 inline-block shadow-2xs" title="Magenta" />}
                      </div>
                      <span className="text-[10px] text-muted-foreground truncate">
                        {frontSpots.length > 0 ? `+${frontSpots.length} Pantone` : "Tekstil siyohi"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Flexo Sub-row */}
                <div className="space-y-1.5 p-2 rounded-md bg-muted/20 border border-border text-xs">
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <Scissors className="w-3.5 h-3.5 shrink-0 text-blue-500" />
                      <span>{tOrder("seamAllowance")}</span>
                    </div>
                    <span className="font-medium text-foreground">
                      <Badge variant="outline" className="text-[10px] h-4.5 bg-background border-border font-mono">
                        {formData.labelSewingMarginMm ?? 7}mm yuqori/pastki chet
                      </Badge>
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <Tag className="w-3.5 h-3.5 shrink-0" />
                      <span>{tOrder("skuDistribution")}</span>
                    </div>
                    <span className="font-medium text-foreground truncate">
                      {hasSizes ? (
                        <span className="font-mono text-primary font-semibold text-[11px]">
                          {formData.sizes!.length} SKU ({totalSizesQty.toLocaleString()} {formData.unit || "pcs"})
                        </span>
                      ) : (
                        <span className="text-muted-foreground font-mono">{(formData.quantity || 0).toLocaleString()} {formData.unit || "pcs"}</span>
                      )}
                    </span>
                  </div>
                </div>
              </>
            )}

            {/* ─── 2. JACQUARD WOVEN LABEL SPECS ─── */}
            {isJacquard && (
              <>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {/* Woven Dimensions & Fold Type */}
                  <div className="p-2.5 rounded-md bg-muted/30 border border-border space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground block">
                      To&apos;qima o&apos;lchami (Woven)
                    </span>
                    <p className="font-mono font-bold text-foreground text-sm">
                      {formData.width || 35} × {formData.height || 65}{" "}
                      <span className="text-xs font-normal text-muted-foreground">mm</span>
                    </p>
                    <p className="text-[10px] text-muted-foreground truncate font-medium">
                      {FOLD_TYPE_LABELS[formData.labelFoldType || "end_fold"] || "Ikki chekkadan buklama"}
                    </p>
                  </div>

                  {/* Weave Quality & Ground Color */}
                  <div className="p-2.5 rounded-md bg-muted/30 border border-border space-y-1 min-w-0">
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground block">
                      To&apos;qish sifati (Weave)
                    </span>
                    <p className="font-semibold text-foreground text-xs truncate">
                      {WEAVE_QUALITY_LABELS[formData.weaveQuality || "damask_50d"] || "Damask 50D (High Density)"}
                    </p>
                    <p className="text-[10px] text-muted-foreground truncate">
                      Asos: {formData.weaveGroundColor || "Oq/Qora"} · {formData.weaveThreadCount || 52} picks/cm
                    </p>
                  </div>

                  {/* Edge Processing & Lurex */}
                  <div className="p-2.5 rounded-md bg-muted/30 border border-border space-y-1 min-w-0">
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-purple-500 shrink-0" />
                      <span>{tOrder("edgeAndThread")}</span>
                    </span>
                    <p className="font-semibold text-foreground text-xs truncate">
                      {CUT_TYPE_LABELS[formData.labelCutType || "ultrasonic"] || "Ultrasonik yumshoq qirra"}
                    </p>
                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      {formData.hasLurexThread ? (
                        <Badge variant="outline" className="h-4 px-1 text-[9px] bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30">
                          ✨ Lurex ({formData.lurexColor || "Oltin"})
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">{tOrder("standardWeavingThread")}</span>
                      )}
                    </div>
                  </div>

                  {/* Weft Yarn Colors */}
                  <div className="p-2.5 rounded-md bg-muted/30 border border-border space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground block">
                      Arqoq iplari (Yarn Colors)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-foreground text-sm">
                        {Math.max(1, spotColorItems.length + 1)} rang
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        (1 Asos + {Math.max(1, spotColorItems.length)} Naqsh)
                      </span>
                    </div>
                    <div className="flex items-center gap-1 overflow-x-auto py-0.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-zinc-900 border border-border shrink-0" title="Asos ipi" />
                      {spotColorItems.map((s, idx) => (
                        <span
                          key={s.id || idx}
                          className="w-2.5 h-2.5 rounded-full border border-border shrink-0"
                          style={{ backgroundColor: s.hex || "#3b82f6" }}
                          title={s.name}
                        />
                      ))}
                      {spotColorItems.length === 0 && (
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0" title="Logo ipi" />
                      )}
                    </div>
                  </div>
                </div>

                {/* Jacquard Sub-row */}
                <div className="space-y-1.5 p-2 rounded-md bg-muted/20 border border-border text-xs">
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <Scissors className="w-3.5 h-3.5 shrink-0 text-purple-500" />
                      <span>{tOrder("seamAllowance")}</span>
                    </div>
                    <span className="font-medium text-foreground">
                      <Badge variant="outline" className="text-[10px] h-4.5 bg-background border-border font-mono">
                        {formData.labelSewingMarginMm ?? 7}mm kiyim ichiga
                      </Badge>
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <Tag className="w-3.5 h-3.5 shrink-0" />
                      <span>{tOrder("skuDistribution")}</span>
                    </div>
                    <span className="font-medium text-foreground truncate">
                      {hasSizes ? (
                        <span className="font-mono text-primary font-semibold text-[11px]">
                          {formData.sizes!.length} SKU ({totalSizesQty.toLocaleString()} {formData.unit || "pcs"})
                        </span>
                      ) : (
                        <span className="text-muted-foreground font-mono">{(formData.quantity || 0).toLocaleString()} {formData.unit || "pcs"}</span>
                      )}
                    </span>
                  </div>
                </div>
              </>
            )}

            {/* ─── 3. OFFSET PRINTING & PACKAGING SPECS ─── */}
            {isOffset && (
              <>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {/* Dimensions */}
                  <div className="p-2.5 rounded-md bg-muted/30 border border-border space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground block">
                      Size ({formData.dimensionUnit || "mm"})
                    </span>
                    <p className="font-mono font-bold text-foreground text-sm">
                      {formData.width && formData.height ? (
                        <>
                          {formData.width} × {formData.height}{" "}
                          <span className="text-xs font-normal text-muted-foreground">
                            {formData.dimensionUnit || "mm"}
                          </span>
                        </>
                      ) : (
                        <span className="text-muted-foreground text-xs font-normal">{tOrder("notSpecified")}</span>
                      )}
                    </p>
                    <p className="text-[10px] text-muted-foreground truncate">
                      {formData.bleed ? `Bleed ${formData.bleed}mm · ` : ""}{formData.cornerType || "Square"}
                    </p>
                  </div>

                  {/* Substrate / Paper Stock */}
                  <div className="p-2.5 rounded-md bg-muted/30 border border-border space-y-1 min-w-0">
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground block">
                      Material
                    </span>
                    <p className="font-semibold text-foreground text-xs truncate" title={formData.paperStock}>
                      {formData.paperStock || "Kiritilmagan"}
                    </p>
                    <p className="text-[10px] text-muted-foreground truncate">
                      {formData.itemCategory ? `${formData.itemCategory} · ${formData.department}` : formData.department}
                    </p>
                  </div>

                  {/* Lamination & Surface Treatment */}
                  <div className="p-2.5 rounded-md bg-muted/30 border border-border space-y-1 min-w-0">
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground flex items-center gap-1">
                      <Sparkles className="w-3 h-3 shrink-0" />
                      <span>Lamination</span>
                    </span>
                    <p className="font-semibold text-foreground text-xs truncate" title={formData.lamination}>
                      {formData.lamination && formData.lamination !== "none" ? formData.lamination : "None / Uncoated"}
                    </p>
                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <Badge variant="secondary" className="h-4 px-1 text-[9px] font-mono">
                        {formData.laminationSides ? formData.laminationSides.toUpperCase() : "1S"}
                      </Badge>
                      <span>{formData.laminationMicron || 28}µm</span>
                      {formData.embellishment && formData.embellishment !== "none" && (
                        <span className="text-primary truncate font-medium">• {formData.embellishment}</span>
                      )}
                    </div>
                  </div>

                  {/* Colors / Inks */}
                  <div className="p-2.5 rounded-md bg-muted/30 border border-border space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-muted-foreground block">
                      Colors (Inks)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-foreground text-sm">
                        {dynamicColorNotation}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-0.5">
                        {frontColors.c && <span className="w-2 h-2 rounded-full bg-cyan-500 inline-block shadow-2xs" title="Cyan" />}
                        {frontColors.m && <span className="w-2 h-2 rounded-full bg-pink-500 inline-block shadow-2xs" title="Magenta" />}
                        {frontColors.y && <span className="w-2 h-2 rounded-full bg-amber-400 inline-block shadow-2xs" title="Yellow" />}
                        {frontColors.k && <span className="w-2 h-2 rounded-full bg-zinc-950 dark:bg-zinc-100 inline-block shadow-2xs" title="Black" />}
                        {frontSpots.length > 0 && (
                          <span className="w-2 h-2 rounded-full bg-orange-500 inline-block shadow-2xs" title={`+${frontSpots.length} Spot`} />
                        )}
                      </div>
                      <span className="text-[10px] text-muted-foreground truncate">
                        {frontSpots.length > 0 ? `+${frontSpots.length} Pantone` : "CMYK"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Sub-row: Holes, Multi-Layer Mounting & Sizes (Stacked vertically for compact card) */}
                <div className="space-y-1.5 p-2 rounded-md bg-muted/20 border border-border text-xs">
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <CircleDot className="w-3.5 h-3.5 shrink-0" />
                      <span>Hole:</span>
                    </div>
                    <span className="font-medium text-foreground truncate">
                      {effectiveHolePos !== "none" && effectiveHoleSize > 0 ? (
                        <Badge variant="outline" className="text-[10px] h-4.5 bg-background border-border">
                          Ø{effectiveHoleSize}mm · {effectiveHolePos}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">None</span>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <Layers className="w-3.5 h-3.5 shrink-0" />
                      <span>Mounting:</span>
                    </div>
                    <span className="font-medium text-foreground truncate">
                      {kashirovkaMode !== "none" ? (
                        <Badge variant="outline" className="text-[10px] h-4.5 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-300">
                          {kashirovkaMode === "triplex" ? "Triplex" : "Duplex"} · {kashirovkaTotals.totalMountedGsm}g
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">None</span>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <Tag className="w-3.5 h-3.5 shrink-0" />
                      <span>Sizes:</span>
                    </div>
                    <span className="font-medium text-foreground truncate">
                      {hasSizes ? (
                        <span className="font-mono text-primary font-semibold text-[11px]">
                          {formData.sizes!.length} sizes ({totalSizesQty.toLocaleString()} {formData.unit})
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Single batch</span>
                      )}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onSwitchTab("specs")}
            className="w-full mt-2 h-7.5 text-xs gap-1.5 cursor-pointer text-primary border-primary/30 hover:bg-primary/10"
          >
            <Ruler className="w-3.5 h-3.5" />
            <span>Open Specs & Drawing</span>
          </Button>
        </div>


        {/* Card 4: Production Equipment & Scheduling */}
        <div className="@container p-4 bg-card border border-border rounded-lg space-y-3 min-w-0 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <div className="flex items-center gap-2">
                <Factory className="w-4 h-4 text-primary shrink-0" />
                <span className="font-semibold text-sm text-foreground truncate">Production & Tech Route</span>
              </div>
              <span className="font-mono text-[11px] text-muted-foreground">
                {formData.department}
              </span>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 @sm:grid-cols-2 gap-3">
                {/* Production Site Combobox */}
                <div>
                  <label className="text-muted-foreground font-medium text-xs block mb-1">
                    Ishlab chiqarish maydoni
                  </label>
                  <OrgUnitSelect
                    branchId={formData.site}
                    value={formData.site}
                    onValueChange={(val) => {
                      handleFieldChange("site", val.branchId || val.companyId);
                      onMarkUnsaved();
                    }}
                    disabled={isOperator}
                    placeholder="Tashkilotni tanlang..."
                    className="h-8 text-xs bg-muted/30"
                  />
                </div>

                {/* Technology Combobox */}
                <div>
                  <label className="text-muted-foreground font-medium text-xs block mb-1">
                    Technology
                  </label>
                  <ComboboxSelect
                    items={techOptions}
                    value={formData.department || activeTech.id}
                    onValueChange={(val) => {
                      handleDepartmentChange(val);
                      onMarkUnsaved();
                    }}
                    disabled={isOperator}
                    placeholder="Texnologiyani tanlang..."
                    className="h-8 text-xs bg-muted/30"
                    contentClassName="w-[360px]"
                    renderItem={(tech) => (
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-foreground">{tech.label}</span>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            {tech.equipmentCount ?? 0} liniya
                          </span>
                        </div>
                        {tech.description && (
                          <p className="text-[11px] text-muted-foreground line-clamp-1">{tech.description}</p>
                        )}
                      </div>
                    )}
                  />
                </div>
              </div>

              {/* Assigned Press Machine Combobox */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-muted-foreground font-medium text-xs">
                    {tOrder("machineLabel")}
                  </label>
                  {activeMachine && (
                    <span className={cn(
                      "inline-flex items-center gap-1 text-[11px] font-medium font-mono",
                      (activeMachine.status === "Running" || activeMachine.status === "Ready" || activeMachine.status === "Available") && "text-emerald-600 dark:text-emerald-400",
                      activeMachine.status === "Idle" && "text-amber-600 dark:text-amber-400",
                      activeMachine.status === "Maintenance" && "text-rose-600 dark:text-rose-400",
                      activeMachine.status && !["Running", "Ready", "Available", "Idle", "Maintenance"].includes(activeMachine.status) && "text-blue-600 dark:text-blue-400"
                    )}>
                      <span className={cn(
                        "size-1.5 rounded-full shrink-0",
                        (activeMachine.status === "Running" || activeMachine.status === "Ready" || activeMachine.status === "Available") && "bg-emerald-500",
                        activeMachine.status === "Idle" && "bg-amber-500",
                        activeMachine.status === "Maintenance" && "bg-rose-500",
                        activeMachine.status && !["Running", "Ready", "Available", "Idle", "Maintenance"].includes(activeMachine.status) && "bg-blue-500"
                      )} />
                      {activeMachine.status}
                    </span>
                  )}
                </div>
                <ComboboxSelect
                  items={machineOptions}
                  value={formData.pressMachine}
                  onValueChange={(val) => {
                    handleFieldChange("pressMachine", val);
                    onMarkUnsaved();
                  }}
                  disabled={isOperator}
                  placeholder={tOrder("selectMachine")}
                  className="h-8 text-xs bg-muted/30"
                  contentClassName="w-[460px]"
                  actionLabel={!isOperator ? "Yangi uskuna pasportini yaratish (To'liq texnik karta)..." : undefined}
                  onAction={!isOperator ? handleOpenNewMachine : undefined}
                  emptyText={`${formData.department} bo'limida uskuna topilmadi.`}
                  renderItem={(mach) => (
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          {mach.code && (
                            <span className="font-mono text-[10px] font-bold text-primary bg-primary/10 px-1 py-0.5 rounded">
                              {mach.code}
                            </span>
                          )}
                          <span className="font-semibold text-foreground">{mach.name}</span>
                        </div>
                        <span className={cn(
                          "font-medium text-[10px]",
                          (mach.status === "Running" || mach.status === "Ready" || mach.status === "Available") && "text-emerald-600 dark:text-emerald-400",
                          mach.status === "Maintenance" && "text-rose-600 dark:text-rose-400",
                          mach.status === "Idle" && "text-amber-600 dark:text-amber-400"
                        )}>● {mach.status || "Idle"}</span>
                      </div>
                      {mach.features && <p className="text-[11px] text-muted-foreground line-clamp-1">{mach.features}</p>}
                      <div className="flex items-center gap-2 text-[10px] text-muted-foreground pt-0.5 font-mono">
                        {mach.format && <span className="font-medium text-foreground">{mach.format}</span>}
                        {mach.speed && (
                          <>
                            <span>•</span>
                            <span>{mach.speed}</span>
                          </>
                        )}
                        {mach.hourlyRate ? (
                          <>
                            <span>•</span>
                            <span className="text-primary">${mach.hourlyRate}/soat</span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  )}
                />
              </div>
              <div className="grid grid-cols-1 @sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">{tOrder("orderDateLabel")}</label>
                  <DatePicker 
                    value={formData.orderDate} 
                    disabled={isOperator}
                    onChange={(val) => handleFieldChange("orderDate", val)}
                    className="h-8 text-xs bg-muted/30 disabled:opacity-85" 
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">{tOrder("shiftStartLabel")}</label>
                  <DatePicker 
                    value={formData.startDate} 
                    disabled={isOperator}
                    onChange={(val) => handleFieldChange("startDate", val)}
                    className="h-8 text-xs bg-muted/30 disabled:opacity-85" 
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">{tOrder("deadlineLabel")}</label>
                  <DatePicker 
                    value={formData.deadline} 
                    disabled={isOperator}
                    onChange={(val) => handleFieldChange("deadline", val)}
                    className="h-8 text-xs bg-muted/30 disabled:opacity-85" 
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">{tOrder("actualEndDateLabel")}</label>
                  <DatePicker 
                    value={formData.actualEndDate} 
                    disabled={isOperator}
                    onChange={(val) => handleFieldChange("actualEndDate", val)}
                    placeholder="—"
                    className="h-8 text-xs bg-muted/30 disabled:opacity-85" 
                  />
                </div>
              </div>

            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onSwitchTab("operations")}
            className="w-full mt-2 h-7.5 text-xs gap-1.5 cursor-pointer text-muted-foreground hover:text-foreground"
          >
            <Factory className="w-3.5 h-3.5" />
            <span>Open Technological Route</span>
          </Button>
        </div>


          </div>
        </div>

        {/* Right Column (1/3 width on xl screens, stacks gracefully on smaller screens) */}
        <div className="grid grid-cols-1 @3xl:grid-cols-2 @7xl:grid-cols-1 gap-4 content-start">
          {/* Card: Sample & Quality Inspection */}
          <SampleCard
            formData={formData}
            sampleData={sampleData}
            onSampleChange={onSampleChange}
            onFieldChange={handleFieldChange}
            onApproveAndReleaseMassRun={onApproveAndReleaseMassRun}
            onRejectSample={onRejectSample}
          />

          {/* Card 5: Live Materials & Stock Availability Summary (Read-Only Snapshot) */}
        <div className="@container p-4 bg-card border border-border rounded-lg space-y-3 min-w-0 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <div className="flex items-center gap-2">
                <Boxes className="w-4 h-4 text-primary shrink-0" />
                <span className="font-semibold text-sm text-foreground truncate">Materials (BOM)</span>
              </div>
              {hasShortage ? (
                <div className="flex items-center gap-1.5 text-xs text-destructive font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-destructive animate-pulse" />
                  <span>Shortage</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>In stock</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-muted/30 border border-border text-xs">
              <span className="text-muted-foreground text-[11px]">Active Recipe (SSOT: Materials):</span>
              <button
                type="button"
                onClick={() => onSwitchTab("materials")}
                className="font-mono text-[11px] font-semibold text-primary hover:underline truncate max-w-[190px] cursor-pointer"
                title={`${activeSpec?.code || formData.recipe} · ${activeSpec?.name || ""} (Click to change in Materials tab)`}
              >
                {activeSpec?.code || formData.recipe} · {activeSpec?.name}
              </button>
            </div>

            {/* Materials Mini Table using official shadcn Table */}
            <div className="border border-border rounded-md overflow-x-auto bg-card">
              <Table className="text-xs w-full min-w-[280px]">
                <TableHeader className="bg-muted/50 border-b border-border">
                  <TableRow className="hover:bg-transparent border-b border-border">
                    <TableHead className="h-7 px-2.5 text-[11px] font-medium text-muted-foreground">Material</TableHead>
                    <TableHead className="h-7 px-2 text-[11px] font-medium text-muted-foreground text-right">Required</TableHead>
                    <TableHead className="h-7 px-2 text-[11px] font-medium text-muted-foreground text-right">In Stock</TableHead>
                    <TableHead className="h-7 px-2.5 text-[11px] font-medium text-muted-foreground text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {currentRecipeMaterials.map((mat, i) => {
                    const isShortage = mat.req > mat.stock;
                    return (
                      <TableRow 
                        key={i} 
                        className={cn(
                          "border-b border-border/50 last:border-0 hover:bg-muted/40",
                          isShortage && "bg-destructive/5"
                        )}
                      >
                        <TableCell className="p-2 px-2.5 font-medium text-foreground truncate max-w-[140px]" title={mat.name}>
                          {mat.name}
                        </TableCell>
                        <TableCell className="p-2 px-2 text-right text-muted-foreground font-mono text-[11px] whitespace-nowrap">
                          {mat.req.toLocaleString()} {mat.unit}
                        </TableCell>
                        <TableCell className="p-2 px-2 text-right text-muted-foreground font-mono text-[11px] whitespace-nowrap">
                          {mat.stock.toLocaleString()} {mat.unit}
                        </TableCell>
                        <TableCell className="p-2 px-2.5 text-right whitespace-nowrap">
                          {isShortage ? (
                            <span className="inline-flex items-center text-[10px] font-medium text-destructive">
                              Shortage
                            </span>
                          ) : (
                            <span className="inline-flex items-center text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                              Available
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>

          <Button 
            type="button" 
            variant="outline" 
            size="sm" 
            onClick={() => onSwitchTab("materials")}
            className="w-full mt-2 h-8 text-xs gap-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Full BOM & Stock Allocation</span>
          </Button>
        </div>

        {/* Card 4: Financial Calculation */}
        {!isOperator && (() => {
          const revenue = Number(formData.priceTotal) || 0;
          const currency = formData.currency || "USD";
          const qty = Number(formData.quantity) || 0;

          // 1. Real Material Costs (from BOM Materials or PrintPlan estimation)
          const bomMaterialsCost = (materials || []).reduce(
            (sum, item) => sum + (Number(item.totalPrice) || 0),
            0
          );
          const rawMaterialCost = bomMaterialsCost;

          // Real Tooling Costs (Pre-press / CTP / Shtans-forma only if entered)
          const toolingCost = (formData.toolingItems || []).reduce(
            (sum, t) => sum + toolingItemTotalCost(t),
            0
          );

          // 2. Operations cost (machine + labor) from the shared cost engine — same numbers as the Financials tab.
          const opsCosts = calculateWorkOrderFinancials({
            quantity: qty,
            currency,
            exchangeRate: Number(formData.exchangeRate) || undefined,
            toolingItems: formData.toolingItems,
            operations,
            machines,
            employees,
            productiveTimePercent: currentProductiveTimePercent(),
            overheadPercent: 0,
          });
          const operationsCost = opsCosts.machineCost + opsCosts.laborCost + opsCosts.packagingCost;

          // 3. Direct Production Cost
          const directCost = Number((rawMaterialCost + toolingCost + operationsCost).toFixed(2));
          const hasCosts = directCost > 0;
          const costPerUnit = qty > 0 && directCost > 0 ? Number((directCost / qty).toFixed(2)) : 0;

          // 4. Margin Calculation
          let margin = 0;
          let marginLabel = "0%";
          let statusText = "Xarajatlar kiritilmagan";
          let isProfitable = false;

          if (revenue > 0 && hasCosts) {
            margin = Number((((revenue - directCost) / revenue) * 100).toFixed(1));
            marginLabel = `Margin: ${margin}%`;
            isProfitable = margin >= 20;
            statusText = isProfitable
              ? `Foydali (+${formatMoney(revenue - directCost, currency)})`
              : `Past marja (+${formatMoney(revenue - directCost, currency)})`;
          } else if (revenue > 0 && !hasCosts) {
            marginLabel = "Tannarx belgilanmagan";
            statusText = "BOM materiallari kiritilmagan";
          } else {
            marginLabel = "0%";
            statusText = "Xarajatlar kiritilmagan";
          }

          return (
            <div className="@container p-4 bg-card border border-border rounded-lg space-y-3 min-w-0">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <div className="flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-primary shrink-0" />
                  <span className="font-semibold text-sm text-foreground truncate">Cost Structure & Margin</span>
                </div>
                <span
                  className={cn(
                    "text-xs font-mono font-medium px-2 py-0.5 rounded-full border",
                    revenue === 0 || !hasCosts
                      ? "text-muted-foreground bg-muted border-border"
                      : isProfitable
                      ? "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
                      : "text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20"
                  )}
                >
                  {marginLabel}
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="p-2.5 bg-muted/30 rounded-md border border-border font-mono text-xs space-y-1.5">
                  <div className="flex justify-between text-muted-foreground">
                    <span className="font-sans">
                      {isJacquard
                        ? "Xomashyo va To'quv Iplari:"
                        : isFlexo
                        ? "Tekstil Lentasi & Bo'yoqlar:"
                        : bomMaterialsCost > 0
                        ? `BOM Xomashyosi (${materials?.length || 0} xil):`
                        : `Qog'oz va Xomashyo:`}
                    </span>
                    <span className="text-foreground font-medium">
                      {rawMaterialCost > 0 ? formatMoney(rawMaterialCost, currency) : "—"}
                    </span>
                  </div>

                  <div className="flex justify-between text-muted-foreground">
                    <span className="font-sans">
                      {isJacquard
                        ? "To'quv Dasturi & Rapoport Sozlash:"
                        : isFlexo
                        ? "Fotopolimer Klishelar & Formalar:"
                        : "CTP Formalar & Qoliplar:"}
                    </span>
                    <span className="text-foreground font-medium">
                      {toolingCost > 0 ? formatMoney(toolingCost, currency) : "—"}
                    </span>
                  </div>

                  <div className="flex justify-between text-muted-foreground">
                    <span className="font-sans">
                      {isJacquard
                        ? "To'quv Dastgohi va Operatsiyalar:"
                        : isFlexo
                        ? "Flexo Stanok va Operatsiyalar:"
                        : "Stanok Soati va Operatsiyalar:"}
                    </span>
                    <span className="text-foreground font-medium">
                      {operationsCost > 0 ? formatMoney(operationsCost, currency) : "—"}
                    </span>
                  </div>

                  <div className="flex justify-between text-muted-foreground text-[11px] pt-0.5 border-t border-border/50">
                    <span className="font-sans">{tOrder("directProductionCost")}</span>
                    <span className="font-bold text-foreground font-mono">
                      {directCost > 0 ? formatMoney(directCost, currency) : "—"}
                    </span>
                  </div>

                  <Separator className="my-1.5" />

                  <div className="flex justify-between items-baseline font-bold">
                    <span className="text-foreground font-sans">{tOrder("documentTotal")}</span>
                    <span className="text-primary font-semibold text-sm font-mono">
                      {formatMoney(revenue, currency)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] text-muted-foreground bg-muted/20 p-2 rounded-md border border-border">
                  <div>
                    Tannarx / dona:{" "}
                    <span className="font-semibold text-foreground font-mono">
                      {costPerUnit > 0 ? formatMoney(costPerUnit, currency, currency === "UZS" ? 0 : 3) : "—"}
                    </span>
                  </div>
                  <div>
                    Status:{" "}
                    <span
                      className={cn(
                        "font-semibold font-mono",
                        revenue > 0 && hasCosts
                          ? isProfitable
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-amber-600 dark:text-amber-400"
                          : "text-muted-foreground"
                      )}
                    >
                      {statusText}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

          {/* Card: Pre-Flight Readiness & Stage-Gate Route (Vertical List) */}
          <OrderReadinessRouteCard
            variant="full"
            workOrderId={data?.docNo || tabId}
            onOpenFullRoute={() => onSwitchTab("operations")}
            fallbackData={readinessFallbackData}
            onStageChange={(stage) => handleFieldChange("stage", stage)}
          />
        </div>
      </div>
    </TabsContent>
  );
}
