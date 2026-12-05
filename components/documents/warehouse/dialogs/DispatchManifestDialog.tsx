"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Truck,
  Printer,
  MapPin,
  Phone,
  User,
  CheckCircle2,
  Send,
  Plus,
  Ban,
} from "lucide-react";
import { CarrierDialog, type CarrierProfile } from "./CarrierDialog";
import { DispatchRouteSheetDialog } from "./DispatchRouteSheetDialog";
import type { DispatchManifestSheet } from "../DispatchManifestPDF";
import { useWorkspaceStore, type WarehouseShipmentRecord } from "@/store/workspaceStore";
import { useShallow } from "zustand/react/shallow";
import {
  attachBlockReason,
  isLockedManifestStatus,
  isPostedShipmentStatus,
  isPostingManifestStatus,
  manifestChangeBlockReason,
  missingDispatchFields,
  selectableManifestStatuses,
  MANIFEST_STATUS_LABELS,
  SHIPMENT_STATUS_LABELS,
} from "@/lib/dispatchManifestRules";

interface DispatchManifestDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialShipmentId?: string;
  initialShipmentIds?: string[];
  manifest?: any | null;
}

/** Mahalliy sana (YYYY-MM-DD): toISOString() UTC bo'yicha kechagi kunni berishi mumkin */
const todayIso = () => new Date().toLocaleDateString("sv-SE");

const VALID_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Kiritilgan raqamlarni "SS:DD" ko'rinishiga keltiradi (24 soatlik) */
function maskTime(raw: string) {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
}

/** Formaning boshlang'ich qiymatlari: mavjud reysdan yoki bo'sh */
function initialForm(manifest: any) {
  return {
    tripDate: String(manifest?.date || todayIso()),
    vehiclePlate: String(manifest?.vehiclePlate || ""),
    vehicleModel: String(manifest?.vehicleModel || ""),
    driverName: String(manifest?.driverName || ""),
    driverPhone: String(manifest?.driverPhone || ""),
    destinationRoute: String(manifest?.destinationRoute || ""),
    departureTime: String(manifest?.departureTime || ""),
    packagesInput: Number(manifest?.totalPackages) > 0 ? String(Number(manifest.totalPackages)) : "",
    weightInput: Number(manifest?.totalWeightKg) > 0 ? String(Number(manifest.totalWeightKg)) : "",
    status: String(manifest?.status || "Loading"),
    notes: String(manifest?.notes || ""),
  };
}

const selectionSignature = (ids: string[]) => [...ids].sort().join(",");

export function DispatchManifestDialog({
  open,
  onOpenChange,
  initialShipmentId,
  initialShipmentIds,
  manifest,
}: DispatchManifestDialogProps) {
  const {
    warehouseShipments = [],
    upsertDispatchManifestAsync,
    carriersList = [],
    loadCarriers,
    upsertCarrierAsync,
    companiesList = [],
    loadCompanies,
    addNotification,
    activeCompanyId,
  } = useWorkspaceStore(
    useShallow((s) => ({ warehouseShipments: s.warehouseShipments, upsertDispatchManifestAsync: s.upsertDispatchManifestAsync, carriersList: s.carriersList, loadCarriers: s.loadCarriers, upsertCarrierAsync: s.upsertCarrierAsync, companiesList: s.companiesList, loadCompanies: s.loadCompanies, addNotification: s.addNotification, activeCompanyId: s.activeCompanyId }))
  );

  const [selectedShipmentIds, setSelectedShipmentIds] = useState<string[]>([]);
  const [tripDate, setTripDate] = useState(todayIso);
  const [vehiclePlate, setVehiclePlate] = useState("");
  const [vehicleModel, setVehicleModel] = useState("");
  const [driverName, setDriverName] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [destinationRoute, setDestinationRoute] = useState("");
  const [departureTime, setDepartureTime] = useState("");
  const [packagesInput, setPackagesInput] = useState("");
  const [weightInput, setWeightInput] = useState("");
  const [status, setStatus] = useState<string>("Loading");
  const [notes, setNotes] = useState("");
  const [routeSheet, setRouteSheet] = useState<DispatchManifestSheet | null>(null);
  const [newCarrier, setNewCarrier] = useState<Partial<CarrierProfile> | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showRequired, setShowRequired] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const seededSelectionRef = useRef("");
  /** Oyna ochilgandagi holat: yopishda o'zgarish borligini aniqlash uchun */
  const baselineRef = useRef({ form: "", selection: "" });

  // Chiqim raqami (SHP-26-0001) kompaniyalar o'rtasida takrorlanadi — tanlov faqat bazadagi UUID bo'yicha.
  const keyOf = (s: any): string => s.dbId || s.id;
  const resolveKeys = (ids: string[], companyId?: string): string[] => {
    const out: string[] = [];
    for (const raw of ids) {
      const matches = warehouseShipments.filter(
        (s: any) => s.dbId === raw || s.id === raw || s.shipmentNumber === raw
      );
      const pick =
        matches.find((s: any) => s.dbId === raw) ||
        (manifest && matches.find((s: any) => s.manifestId === manifest.dbId || s.manifestId === manifest.id)) ||
        (companyId && matches.find((s: any) => s.companyId === companyId)) ||
        (matches.length === 1 ? matches[0] : undefined);
      if (pick && !out.includes(keyOf(pick))) out.push(keyOf(pick));
    }
    return out;
  };

  const isLinkedHere = (s: WarehouseShipmentRecord): boolean =>
    Boolean(manifest) && (s.manifestId === manifest.dbId || s.manifestId === manifest.id);
  const isSelectable = (s: WarehouseShipmentRecord): boolean => isLinkedHere(s) || !attachBlockReason(s);
  /** Shu reysda qoldiqdan yechilgan chiqim: belgini yechib bo'lmaydi */
  const isPinned = (s: WarehouseShipmentRecord): boolean => isLinkedHere(s) && isPostedShipmentStatus(s.status);

  const currentStatus: string | null = manifest ? manifest.status || "Draft" : null;
  const isLocked = isLockedManifestStatus(currentStatus);

  // Har bir ochilish alohida sessiya: forma faqat sessiya almashganda to'ldiriladi,
  // store qayta yuklanishi kiritilayotgan qiymatlarni o'chirmaydi.
  const sessionKey = open
    ? [manifest?.dbId || manifest?.id || "new", initialShipmentId || "", (initialShipmentIds || []).join(",")].join("|")
    : "";

  useEffect(() => {
    if (!sessionKey) return;
    loadCarriers();
    if (companiesList.length === 0) loadCompanies();
    setRouteSheet(null);
    setNewCarrier(null);
    setShowRequired(false);
    setPendingStatus(null);
    setConfirmCancel(false);
    setConfirmDiscard(false);
    const initial = initialForm(manifest);
    baselineRef.current.form = JSON.stringify(Object.values(initial));
    setTripDate(initial.tripDate);
    setVehiclePlate(initial.vehiclePlate);
    setVehicleModel(initial.vehicleModel);
    setDriverName(initial.driverName);
    setDriverPhone(initial.driverPhone);
    setDestinationRoute(initial.destinationRoute);
    setDepartureTime(initial.departureTime);
    setPackagesInput(initial.packagesInput);
    setWeightInput(initial.weightInput);
    setStatus(initial.status);
    setNotes(initial.notes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionKey]);

  useEffect(() => {
    if (!sessionKey) {
      seededSelectionRef.current = "";
      return;
    }
    if (seededSelectionRef.current === sessionKey) return;
    const seed = (ids: string[]) => {
      baselineRef.current.selection = selectionSignature(ids);
      setSelectedShipmentIds(ids);
    };
    seed([]);
    if (warehouseShipments.length === 0) return;
    seededSelectionRef.current = sessionKey;

    if (manifest) {
      seed(warehouseShipments.filter(isLinkedHere).map(keyOf));
      return;
    }

    // Yangi reys: faqat foydalanuvchi o'zi tanlab kelgan chiqimlar belgilanadi
    const requested = initialShipmentIds?.length ? initialShipmentIds : initialShipmentId ? [initialShipmentId] : [];
    if (requested.length === 0) return;
    const keys = resolveKeys(requested);
    const found = warehouseShipments.filter((s) => keys.includes(keyOf(s)));
    const eligible = found.filter(isSelectable);
    const accepted = eligible.filter((s) => s.companyId === eligible[0]?.companyId);
    seed(accepted.map(keyOf));
    const skipped = requested.length - accepted.length;
    if (skipped > 0) {
      addNotification({
        title: "Yuk qo'shilmadi",
        description: `${skipped} ta chiqim reysga mos emas: boshqa reysda, jo'natilgan, bekor qilingan yoki boshqa tashkilotniki.`,
        severity: "warning",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionKey, warehouseShipments]);

  const selectedShipments = useMemo(() => {
    return warehouseShipments.filter((s) => selectedShipmentIds.includes(keyOf(s)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseShipments, selectedShipmentIds]);

  // Bitta reys — bitta kompaniya: reysning yoki birinchi tanlangan chiqimning kompaniyasi.
  const scopeCompanyId: string | undefined = manifest?.companyId || selectedShipments[0]?.companyId;

  const candidateShipments = useMemo(() => {
    return warehouseShipments.filter((s) =>
      isLocked
        ? isLinkedHere(s)
        : (!scopeCompanyId || !s.companyId || s.companyId === scopeCompanyId) && isSelectable(s)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [warehouseShipments, manifest, scopeCompanyId]);

  // Quti soni va brutto vazn chiqimda saqlanmaydi, shuning uchun reysda qo'lda kiritiladi
  const totalPackages = Math.round(Number(packagesInput) || 0);
  const totalWeightKg = Number(weightInput.replace(",", ".")) || 0;
  const missingFields = missingDispatchFields({ vehiclePlate, driverName });
  // Eski erkin matnli qiymatga tegilmagan bo'lsa saqlashga to'sqinlik qilmaydi
  const timeInvalid =
    departureTime !== "" && !VALID_TIME.test(departureTime) && departureTime !== (manifest?.departureTime || "");
  const plateInvalid = showRequired && !vehiclePlate.trim();
  const driverInvalid = showRequired && !driverName.trim();
  const toBePosted = selectedShipments.filter((s) => !isPostedShipmentStatus(s.status));

  const pinnedKeys = warehouseShipments.filter(isPinned).map(keyOf);
  const hasPosted = pinnedKeys.length > 0;
  const statusOptions = selectableManifestStatuses(currentStatus, hasPosted);
  const cancelBlockReason = currentStatus ? manifestChangeBlockReason(currentStatus, "Cancelled", hasPosted) : null;

  // Raqamni faqat server beradi
  const manifestNumber: string | null = manifest ? manifest.manifestNumber || manifest.id : null;

  const handleToggleShipment = (id: string) => {
    if (isLocked || pinnedKeys.includes(id)) return;
    setSelectedShipmentIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  // Bitta reys — bitta kompaniya, shuning uchun "barchasi" ham shu doirada
  const selectAllCompanyId = scopeCompanyId || candidateShipments[0]?.companyId;
  const selectAllKeys = candidateShipments.filter((s) => s.companyId === selectAllCompanyId).map(keyOf);
  const allSelected = selectAllKeys.length > 0 && selectAllKeys.every((k) => selectedShipmentIds.includes(k));

  const canSelectAll = !isLocked && selectAllKeys.some((k) => !pinnedKeys.includes(k));

  const handleSelectAll = () => {
    if (!canSelectAll) return;
    setSelectedShipmentIds(allSelected ? pinnedKeys : selectAllKeys);
  };

  const activeCarriers = carriersList.filter((c) => c.isActive !== false);
  const selectedCarrierId =
    activeCarriers.find((c) => (c.vehicleNo || "") === vehiclePlate && (c.driverName || "") === driverName)?.id ?? null;

  /** Tanlangan transport maydonlarni to'liq almashtiradi, oldingisidan qiymat qolmaydi */
  const applyCarrier = (c: { name: string; vehicleModel?: string | null; vehicleNo?: string | null; driverName?: string | null; driverPhone?: string | null }) => {
    setVehiclePlate(c.vehicleNo || "");
    setVehicleModel(c.vehicleModel || c.name);
    setDriverName(c.driverName || "");
    setDriverPhone(c.driverPhone || "");
  };

  const handleCarrierPresetSelect = (carrierId: string) => {
    const found = activeCarriers.find((c) => c.id === carrierId);
    if (found) applyCarrier(found);
  };

  /** Qo'lda yozilgan qiymatlar yangi tashuvchiga ko'chiriladi; avtoparkdagisi tanlangan bo'lsa forma bo'sh ochiladi */
  const openNewCarrier = () =>
    setNewCarrier(
      selectedCarrierId
        ? { name: "", type: "fleet", vehicleModel: "", vehicleNo: "", driverName: "", driverPhone: "" }
        : { name: "", type: "fleet", vehicleModel, vehicleNo: vehiclePlate, driverName, driverPhone }
    );

  const handleAddCarrier = async (profile: CarrierProfile) => {
    const saved = await upsertCarrierAsync(
      { ...profile, id: undefined, isActive: true },
      activeCompanyId && activeCompanyId !== "ALL" ? activeCompanyId : scopeCompanyId
    );
    if (!saved) {
      addNotification({ title: "Saqlashda xatolik", description: "Tashuvchi avtoparkka qo'shilmadi.", severity: "error" });
      return;
    }
    applyCarrier(profile);
  };

  const openRouteSheet = () => {
    const companyName: string = manifest?.companyName || selectedShipments[0]?.companyName || "";
    setRouteSheet({
      manifestNumber,
      date: tripDate,
      status,
      company: companiesList.find((c) => c.id === scopeCompanyId || c.name === companyName) || null,
      companyName,
      vehicleModel,
      vehiclePlate,
      driverName,
      driverPhone,
      destinationRoute,
      departureTime,
      totalPackages,
      totalWeightKg,
      notes,
      shipments: selectedShipments,
    });
  };

  /** O'tkazadigan holatlar majburiy maydonlar va tasdiqdan keyin saqlanadi */
  const requestSave = (overrideStatus?: string) => {
    const finalStatus = overrideStatus || status || "Loading";
    if (timeInvalid) {
      addNotification({ title: "Jo'nash vaqti noto'g'ri", description: "Vaqtni 00:00 – 23:59 oralig'ida kiriting.", severity: "warning" });
      return;
    }
    const changesStock = isPostingManifestStatus(finalStatus) && (finalStatus !== currentStatus || toBePosted.length > 0);
    if (isPostingManifestStatus(finalStatus) && missingFields.length > 0) {
      setShowRequired(true);
      addNotification({
        title: "Maydonlar to'ldirilmagan",
        description: `Reysni jo'natish uchun to'ldiring: ${missingFields.join(", ")}.`,
        severity: "warning",
      });
      return;
    }
    if (changesStock && selectedShipmentIds.length > 0) {
      setPendingStatus(finalStatus);
      return;
    }
    handleSaveManifest(overrideStatus);
  };

  const handleSaveManifest = async (overrideStatus?: string) => {
    if (selectedShipmentIds.length === 0) {
      addNotification({
        title: "Yuk tanlanmagan",
        description: "Reysga biriktirish uchun ro'yxatdan kamida bitta yukni (chiqimni) belgilang.",
        severity: "warning",
      });
      return;
    }
    const finalStatus = overrideStatus || status || "Loading";
    await submitManifest(
      {
        id: manifest?.dbId || manifest?.id,
        manifestNumber: manifestNumber || "",
        date: tripDate,
        vehiclePlate,
        vehicleModel,
        driverName,
        driverPhone,
        destinationRoute,
        departureTime,
        status: finalStatus,
        totalShipmentsCount: selectedShipments.length,
        totalPackages,
        totalWeightKg,
        notes,
        shipmentIds: selectedShipmentIds,
        companyId: manifest?.companyId || selectedShipments[0]?.companyId || (activeCompanyId !== "ALL" ? activeCompanyId : undefined),
      },
      "Reys saqlandi",
      (savedNo) => `${savedNo} reysiga ${selectedShipments.length} ta yuk biriktirildi.`
    );
  };

  /** Bekor qilishda formadagi saqlanmagan o'zgarishlar emas, bazadagi qiymatlar qoladi */
  const handleCancelManifest = () =>
    submitManifest(
      {
        id: manifest.dbId || manifest.id,
        manifestNumber: manifestNumber || "",
        date: manifest.date,
        vehiclePlate: manifest.vehiclePlate,
        vehicleModel: manifest.vehicleModel,
        driverName: manifest.driverName,
        driverPhone: manifest.driverPhone,
        destinationRoute: manifest.destinationRoute,
        departureTime: manifest.departureTime,
        status: "Cancelled",
        totalShipmentsCount: 0,
        totalPackages: manifest.totalPackages,
        totalWeightKg: manifest.totalWeightKg,
        notes: manifest.notes,
        shipmentIds: [],
        companyId: manifest.companyId,
      },
      "Reys bekor qilindi",
      (savedNo) => `${savedNo} reysidagi chiqimlar bo'shatildi.`
    );

  const submitManifest = async (payload: Record<string, unknown>, title: string, describe: (savedNo: string) => string) => {
    try {
      setIsSubmitting(true);
      const res = await upsertDispatchManifestAsync(payload);
      const isSuccess = typeof res === "boolean" ? res : Boolean(res?.success);
      if (isSuccess) {
        const savedNo = (typeof res === "object" && res?.manifestNumber) || String(payload.manifestNumber || "");
        addNotification({ title, description: describe(savedNo), severity: "success" });
        onOpenChange(false);
      } else {
        const errDesc = (typeof res === "object" && res?.error) ? res.error : "Reysni saqlashda server xatoligi yuz berdi. Iltimos qayta urinib ko'ring.";
        addNotification({
          title: "Saqlashda xatolik",
          description: errDesc,
          severity: "error",
        });
      }
    } catch (err) {
      console.error(err);
      addNotification({
        title: "Saqlashda xatolik",
        description: err instanceof Error ? err.message : "Reysni saqlashda xatolik yuz berdi.",
        severity: "error",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  /** Yopish: saqlanmagan o'zgarish bo'lsa avval so'raladi */
  const requestClose = () => {
    const form = JSON.stringify([tripDate, vehiclePlate, vehicleModel, driverName, driverPhone, destinationRoute, departureTime, packagesInput, weightInput, status, notes]);
    const dirty =
      !isLocked &&
      (form !== baselineRef.current.form || selectionSignature(selectedShipmentIds) !== baselineRef.current.selection);
    if (dirty) setConfirmDiscard(true);
    else onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : requestClose())}>
      <DialogContent className="sm:max-w-4xl p-0 gap-0 border-border bg-card">
        {/* Header */}
        <DialogHeader className="pl-4 pr-10 py-2.5 border-b border-border bg-muted/30 flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-blue-600/10 flex items-center justify-center shrink-0">
              <Truck className="size-3.5 text-blue-600" />
            </div>
            <DialogTitle className="text-xs font-semibold text-foreground flex items-center gap-2">
              <span>Reys hujjati</span>
              <span className="font-mono text-blue-600 dark:text-blue-400">{manifestNumber || "Yangi"}</span>
            </DialogTitle>
          </div>
          <div className="flex items-center gap-1.5 mr-6">
            <Button
              variant="outline"
              size="sm"
              onClick={openRouteSheet}
              disabled={selectedShipments.length === 0}
              className="h-7 text-xs px-2.5 gap-1.5"
            >
              <Printer className="size-3.5" />
              <span>Marshrut varaqasi</span>
            </Button>
          </div>
        </DialogHeader>

        <div className="p-3.5 space-y-3 max-h-[68vh] overflow-y-auto">
            {/* Quick Carrier Selector + Status */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-muted-foreground">Avtoparkdan tanlash:</span>
                <Select value={selectedCarrierId} onValueChange={(v) => v && handleCarrierPresetSelect(String(v))}>
                  <SelectTrigger className="h-7 w-56 text-xs" disabled={isLocked || activeCarriers.length === 0}>
                    <SelectValue placeholder={activeCarriers.length === 0 ? "Avtopark bo'sh" : "Mashina va haydovchi..."} />
                  </SelectTrigger>
                  <SelectContent className="min-w-96">
                    {activeCarriers.map((c) => (
                      <SelectItem key={c.id} value={c.id} className="text-xs">
                        {[c.name, c.vehicleNo, c.driverName].filter(Boolean).join(" · ")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={openNewCarrier}
                  disabled={isLocked}
                  className="h-7 text-xs px-2 gap-1.5"
                >
                  <Plus className="size-3.5" />
                  <span>Tashuvchi</span>
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-muted-foreground">Reys holati:</span>
                <Select value={status} onValueChange={(v) => v && setStatus(String(v))}>
                  <SelectTrigger className="h-7 w-40 text-xs font-medium" disabled={isLocked}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {statusOptions.map((value) => (
                      <SelectItem key={value} value={value} className="text-xs">
                        {MANIFEST_STATUS_LABELS[value]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Vehicle & Logistics Details */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 p-2.5 rounded-md border border-border bg-muted/20">
              <div>
                <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                  <Truck className="size-3 text-muted-foreground" />
                  Davlat raqami
                </label>
                <Input
                  value={vehiclePlate}
                  onChange={(e) => setVehiclePlate(e.target.value)}
                  disabled={isLocked}
                  placeholder="00 A 000 AA"
                  aria-invalid={plateInvalid}
                  className="h-7 text-xs font-mono mt-1"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-muted-foreground">Mashina rusumi</label>
                <Input
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  disabled={isLocked}
                  placeholder="Rusum"
                  className="h-7 text-xs mt-1"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                  <User className="size-3 text-muted-foreground" />
                  Haydovchi
                </label>
                <Input
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  disabled={isLocked}
                  placeholder="F.I.Sh."
                  aria-invalid={driverInvalid}
                  className="h-7 text-xs mt-1"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                  <Phone className="size-3 text-muted-foreground" />
                  Telefon
                </label>
                <Input
                  value={driverPhone}
                  onChange={(e) => setDriverPhone(e.target.value)}
                  disabled={isLocked}
                  placeholder="+998"
                  className="h-7 text-xs font-mono mt-1"
                />
              </div>

              <div className="md:col-span-2">
                <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                  <MapPin className="size-3 text-muted-foreground" />
                  Yo&apos;nalish
                </label>
                <Input
                  value={destinationRoute}
                  onChange={(e) => setDestinationRoute(e.target.value)}
                  disabled={isLocked}
                  placeholder="Manzil"
                  className="h-7 text-xs mt-1"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-muted-foreground">Reys sanasi</label>
                <DatePicker
                  value={tripDate}
                  onChange={(v) => v && setTripDate(v)}
                  disabled={isLocked}
                  className="h-7 font-mono mt-1"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-muted-foreground">Jo&apos;nash vaqti</label>
                <Input
                  value={departureTime}
                  onChange={(e) => setDepartureTime(maskTime(e.target.value))}
                  inputMode="numeric"
                  placeholder="00:00"
                  aria-invalid={timeInvalid}
                  disabled={isLocked}
                  className="h-7 text-xs font-mono mt-1"
                />
              </div>

              <div className="md:col-span-4">
                <label className="text-[11px] font-medium text-muted-foreground">Izoh</label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={isLocked}
                  className="h-7 text-xs mt-1"
                />
              </div>
            </div>

            {/* Shipments Selector Table */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-foreground">
                  Biriktiriladigan yuk xatlari ({selectedShipmentIds.length} ta)
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleSelectAll}
                  disabled={!canSelectAll}
                  className="h-6 text-[11px] text-primary px-2"
                >
                  {allSelected ? "Barchasini yechish" : "Barchasini tanlash"}
                </Button>
              </div>

              <div className="border border-border rounded-md overflow-hidden max-h-60 overflow-y-auto">
                <Table>
                  <TableHeader className="bg-muted/40 sticky top-0 z-10">
                    <TableRow className="h-7 border-b border-border">
                      <TableHead className="w-8 px-2 text-center">
                        <Checkbox
                          checked={allSelected}
                          onCheckedChange={handleSelectAll}
                          disabled={!canSelectAll}
                        />
                      </TableHead>
                      <TableHead className="text-[11px] font-semibold text-muted-foreground px-2 h-7">Chiqim №</TableHead>
                      <TableHead className="text-[11px] font-semibold text-muted-foreground px-2 h-7">Mijoz</TableHead>
                      <TableHead className="text-[11px] font-semibold text-muted-foreground px-2 h-7">Mahsulotlar</TableHead>
                      <TableHead className="text-[11px] font-semibold text-muted-foreground px-2 h-7 text-right">Adad</TableHead>
                      <TableHead className="text-[11px] font-semibold text-muted-foreground px-2 h-7 text-center">Holati</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {candidateShipments.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-6 text-xs text-muted-foreground">
                          {isLocked ? "Chiqim yo'q" : "Tayyor chiqim hujjatlari topilmadi"}
                        </TableCell>
                      </TableRow>
                    ) : (
                      candidateShipments.map((s) => {
                        const isSelected = selectedShipmentIds.includes(keyOf(s));
                        const isFixed = isLocked || isPinned(s);
                        const itemsSummary = Array.isArray(s.items) && s.items.length > 0
                          ? s.items.map((i: any) => `${i.name} (${Number(i.quantity ?? i.shippedQty).toLocaleString()})`).join(", ")
                          : s.product || "Mahsulot";

                        const totalQty = Array.isArray(s.items) && s.items.length > 0
                          ? s.items.reduce((sum: number, i: any) => sum + (Number(i.quantity ?? i.shippedQty) || 0), 0)
                          : Number(s.quantity) || 0;

                        return (
                          <TableRow
                            key={keyOf(s)}
                            onClick={() => handleToggleShipment(keyOf(s))}
                            title={!isLocked && isFixed ? "Jo'natilgan chiqim reysdan olib tashlanmaydi" : undefined}
                            className={`h-7 border-b border-border hover:bg-muted/30 ${isFixed ? "" : "cursor-pointer"}`}
                          >
                            <TableCell className="px-2 py-1 text-center" onClick={(e) => e.stopPropagation()}>
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={() => handleToggleShipment(keyOf(s))}
                                disabled={isFixed}
                              />
                            </TableCell>
                            <TableCell className="px-2 py-1 font-mono text-xs font-semibold text-primary">
                              {(s as any).shipmentNumber || s.id}
                            </TableCell>
                            <TableCell className="px-2 py-1 text-xs font-medium text-foreground">
                              {(s as any).customerName || s.customer}
                            </TableCell>
                            <TableCell className="px-2 py-1 text-xs text-muted-foreground truncate max-w-[240px]">
                              {itemsSummary}
                            </TableCell>
                            <TableCell className="px-2 py-1 text-xs text-right font-mono">
                              {totalQty.toLocaleString()}
                            </TableCell>
                            <TableCell className="px-2 py-1 text-center">
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 font-medium">
                                {SHIPMENT_STATUS_LABELS[s.status] || s.status}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* Summary KPI Bar */}
            <div className="flex flex-wrap items-center gap-4 p-2 rounded-md border border-border bg-muted/30 text-xs">
              <span className="text-muted-foreground">
                Yuk xatlari: <strong className="text-foreground font-mono">{selectedShipmentIds.length} ta</strong>
              </span>
              <label className="flex items-center gap-1.5 text-muted-foreground">
                Qutilar
                <Input
                  value={packagesInput}
                  onChange={(e) => setPackagesInput(e.target.value.replace(/\D/g, ""))}
                  inputMode="numeric"
                  placeholder="0"
                  disabled={isLocked}
                  className="h-7 w-20 text-xs font-mono text-right"
                />
              </label>
              <label className="flex items-center gap-1.5 text-muted-foreground">
                Vazn, kg
                <Input
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value.replace(/[^\d.,]/g, ""))}
                  inputMode="decimal"
                  placeholder="0"
                  disabled={isLocked}
                  className="h-7 w-24 text-xs font-mono text-right"
                />
              </label>
            </div>
        </div>

        {/* Footer */}
        <DialogFooter className="mx-0 mb-0 px-4 py-2.5 border-t border-border bg-muted/20 flex items-center justify-between sm:justify-between">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={requestClose}
              className="h-7 text-xs px-3"
            >
              Yopish
            </Button>
            {manifest && !isLocked && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmCancel(true)}
                disabled={Boolean(cancelBlockReason) || isSubmitting}
                title={cancelBlockReason || undefined}
                className="h-7 text-xs px-2 gap-1.5 text-destructive hover:text-destructive"
              >
                <Ban className="size-3.5" />
                <span>Bekor qilish</span>
              </Button>
            )}
          </div>

          {!isLocked && (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={selectedShipmentIds.length === 0 || isSubmitting}
                onClick={() => requestSave()}
                className="h-7 text-xs px-3 gap-1.5 font-medium"
              >
                <CheckCircle2 className="size-3.5" />
                <span>Saqlash ({selectedShipmentIds.length})</span>
              </Button>
              {currentStatus !== "Dispatched" && (
                <Button
                  size="sm"
                  disabled={selectedShipmentIds.length === 0 || isSubmitting}
                  onClick={() => requestSave("Dispatched")}
                  className="h-7 text-xs px-3 bg-blue-600 hover:bg-blue-700 text-white gap-1.5 font-medium shadow-none"
                >
                  <Send className="size-3.5" />
                  <span>Reysni jo&apos;natish</span>
                </Button>
              )}
            </div>
          )}
        </DialogFooter>

        <AlertDialog open={pendingStatus !== null} onOpenChange={(o) => !o && setPendingStatus(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="text-sm">
                {pendingStatus === "Delivered" ? "Yetkazildi deb belgilansinmi?" : "Reys jo'natilsinmi?"}
              </AlertDialogTitle>
              <AlertDialogDescription className="text-xs">
                {toBePosted.length > 0 && (
                  <>
                    Qoldiqdan yechiladi:{" "}
                    <span className="font-mono text-foreground">
                      {toBePosted.map((s) => s.id).join(", ")}
                    </span>
                    .{" "}
                  </>
                )}
                {pendingStatus === "Delivered"
                  ? "Yetkazilgan reys va chiqimlar o'zgartirilmaydi."
                  : toBePosted.length === 0 && "Reys holati o'zgaradi."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel size="sm" className="h-7 text-xs px-3">
                Qaytish
              </AlertDialogCancel>
              <AlertDialogAction
                size="sm"
                className="h-7 text-xs px-3"
                disabled={isSubmitting}
                onClick={() => {
                  const next = pendingStatus;
                  setPendingStatus(null);
                  if (next) handleSaveManifest(next);
                }}
              >
                Tasdiqlash
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="text-sm">Reys bekor qilinsinmi?</AlertDialogTitle>
              <AlertDialogDescription className="text-xs">
                {selectedShipments.length > 0 && "Chiqimlar reysdan bo'shatiladi. "}
                Bekor qilingan reys tiklanmaydi.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel size="sm" className="h-7 text-xs px-3">
                Qaytish
              </AlertDialogCancel>
              <AlertDialogAction
                size="sm"
                variant="destructive"
                className="h-7 text-xs px-3"
                disabled={isSubmitting}
                onClick={() => {
                  setConfirmCancel(false);
                  handleCancelManifest();
                }}
              >
                Reysni bekor qilish
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="text-sm">O&apos;zgarishlar saqlanmasinmi?</AlertDialogTitle>
              <AlertDialogDescription className="text-xs">Kiritilgan qiymatlar yo&apos;qoladi.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel size="sm" className="h-7 text-xs px-3">
                Qaytish
              </AlertDialogCancel>
              <AlertDialogAction
                size="sm"
                className="h-7 text-xs px-3"
                onClick={() => {
                  setConfirmDiscard(false);
                  onOpenChange(false);
                }}
              >
                Saqlamay yopish
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <DispatchRouteSheetDialog sheet={routeSheet} onClose={() => setRouteSheet(null)} />

        <CarrierDialog
          open={newCarrier !== null}
          onOpenChange={(o) => !o && setNewCarrier(null)}
          initialData={newCarrier || undefined}
          onSave={handleAddCarrier}
        />
      </DialogContent>
    </Dialog>
  );
}
