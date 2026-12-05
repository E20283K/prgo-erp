"use client";

import React, { useEffect, useState } from "react";
import { Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface CarrierProfile {
  id: string;
  name: string;
  vehicleModel: string;
  vehicleNo: string;
  driverName: string;
  driverPhone: string;
  type: "fleet" | "courier" | "self" | "other";
}

export function CarrierDialog({
  open,
  onOpenChange,
  initialData,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialData?: Partial<CarrierProfile>;
  onSave: (profile: CarrierProfile) => void;
}) {
  const [name, setName] = useState(initialData?.name || "");
  const [type, setType] = useState<"fleet" | "courier" | "self" | "other">(initialData?.type || "fleet");
  const [vehicleModel, setVehicleModel] = useState(initialData?.vehicleModel || "");
  const [vehicleNo, setVehicleNo] = useState(initialData?.vehicleNo || "");
  const [driverName, setDriverName] = useState(initialData?.driverName || "");
  const [driverPhone, setDriverPhone] = useState(initialData?.driverPhone || "");

  useEffect(() => {
    if (open && initialData) {
      setName(initialData.name || "");
      setType(initialData.type || "fleet");
      setVehicleModel(initialData.vehicleModel || "");
      setVehicleNo(initialData.vehicleNo || "");
      setDriverName(initialData.driverName || "");
      setDriverPhone(initialData.driverPhone || "");
    }
  }, [open, initialData]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const profile: CarrierProfile = {
      id: initialData?.id || `carrier-${Date.now()}`,
      name: name.trim(),
      type,
      vehicleModel: vehicleModel.trim(),
      vehicleNo: vehicleNo.trim(),
      driverName: driverName.trim(),
      driverPhone: driverPhone.trim(),
    };
    onSave(profile);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px] p-0 overflow-hidden border border-border">
        <DialogHeader className="p-3.5 bg-muted/40 border-b border-border">
          <DialogTitle className="text-sm font-semibold flex items-center gap-2">
            <Truck className="size-4 text-blue-600" />
            <span>Tashuvchi va transport ma&apos;lumotlari</span>
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="p-4 space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Tashuvchi / Kompaniya</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nomi"
                className="h-7 text-xs bg-background"
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Tashuv turi</Label>
              <Select
                value={type}
                onValueChange={(val) => val && setType(val as CarrierProfile["type"])}
              >
                <SelectTrigger className="h-7 text-xs bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="text-xs">
                  <SelectItem value="fleet">Kompaniya avtoparki (Fleet)</SelectItem>
                  <SelectItem value="courier">Kuryer / Logistika xizmati</SelectItem>
                  <SelectItem value="self">Mijoz o&apos;zi olib ketadi (Samovyvoz)</SelectItem>
                  <SelectItem value="other">Yollanma transport</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Mashina rusumi / modeli</Label>
              <Input
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
                placeholder="Rusum"
                className="h-7 text-xs bg-background"
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Davlat raqami</Label>
              <Input
                value={vehicleNo}
                onChange={(e) => setVehicleNo(e.target.value)}
                placeholder="00 A 000 AA"
                className="h-7 text-xs font-mono font-bold bg-background"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Haydovchi F.I.Sh.</Label>
              <Input
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="F.I.Sh."
                className="h-7 text-xs bg-background"
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Haydovchi telefoni</Label>
              <PhoneInput
                value={driverPhone}
                onChange={(e) => setDriverPhone(e.target.value)}
                placeholder="+998"
                className="h-7 text-xs font-mono bg-background"
                required
              />
            </div>
          </div>

          <DialogFooter className="pt-2 border-t border-border flex items-center justify-between sm:justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-7 text-xs"
            >
              Bekor qilish
            </Button>
            <Button
              type="submit"
              size="sm"
              className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium"
            >
              Saqlash
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
