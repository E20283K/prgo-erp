"use client";

import React, { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import {
  AlertCircle,
  Camera,
  Check,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Plus,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselPrevious,
  CarouselNext,
  type CarouselApi,
} from "@/components/ui/carousel";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { OrderAttachment, WorkOrderFormData } from "./types";
import { getDisplayImageUrl } from "./tabs/OverviewTab";

interface ProofPhotoBlockProps {
  formData: WorkOrderFormData;
  handleFieldChange: (field: string, val: unknown) => void;
  setOrderAttachments?: React.Dispatch<React.SetStateAction<OrderAttachment[]>>;
  onMarkUnsaved: () => void;
  isOperator?: boolean;
  docNo: string;
  tOrder: (key: string) => string;
}

const FALLBACK_PROOF = "/sample-proof.jpg";

function fallbackOnError(e: React.SyntheticEvent<HTMLImageElement>) {
  const target = e.currentTarget;
  if (!target.src.endsWith(FALLBACK_PROOF)) target.src = FALLBACK_PROOF;
}

/**
 * Sample proof photo block for the sidebar summary card: a large preview that
 * takes drops and uploads, offers the order artwork as a proof, and opens a gallery dialog.
 */
export function ProofPhotoBlock({
  formData,
  handleFieldChange,
  setOrderAttachments,
  onMarkUnsaved,
  isOperator,
  docNo,
  tOrder,
}: ProofPhotoBlockProps) {
  const tEnhance = useTranslations("OverviewEnhancements");
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const fileInputId = useId();
  const [carouselApi, setCarouselApi] = useState<CarouselApi>();
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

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
  const artworkProofStorageKey = `wo-artwork-proof:${docNo}`;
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
      return new File([blob], `artwork-proof-${docNo}.png`, { type: "image/png" });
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
        const res = await fetch(`/api/v1/production/work-orders/${docNo}/files`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            docNo: docNo,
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

  const cover = photos[0];
  const isUploading = proofUploads.some((u) => u.state === "uploading");
  const pickFiles = () => document.getElementById(fileInputId)?.click();

  const artworkOffer =
    !isOperator && showArtworkProofOffer ? (
      <div className="flex items-center gap-1.5 rounded border border-border bg-muted/30 px-1.5 py-1">
        <div className="flex h-6 shrink-0 items-center gap-px overflow-hidden rounded-[3px] border border-border bg-white p-0.5">
          {artworkProofCandidates.slice(0, 4).map((src, idx) => (
            <img
              key={`art-sug-${idx}`}
              src={getDisplayImageUrl(src)}
              alt=""
              className="h-full w-auto max-w-5 object-contain"
            />
          ))}
        </div>
        <span className="flex-1 min-w-0 truncate text-[11px] text-muted-foreground">
          {tEnhance("proofFromArtwork")}
          {artworkProofCandidates.length > 1 && (
            <span className="ml-1 font-mono tabular-nums">×{artworkProofCandidates.length}</span>
          )}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-6 px-1.5 text-[11px] shrink-0"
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
    ) : null;

  return (
    <>
      <div className="space-y-1.5">
        <div
          className={cn(
            "group relative w-full aspect-[4/3] overflow-hidden rounded-md border transition-colors",
            isPhotoDragOver ? "border-primary ring-1 ring-primary" : cover ? "border-border" : "border-dashed border-border",
            cover ? "bg-muted" : "bg-background/40"
          )}
          {...photoDragProps}
        >
          {cover ? (
            <button
              type="button"
              onClick={() => setIsGalleryOpen(true)}
              title={tOrder("sampleProofTitle")}
              className="flex h-full w-full cursor-pointer items-center justify-center"
            >
              <img
                src={getDisplayImageUrl(cover)}
                alt={tOrder("sampleProofTitle")}
                className="max-h-full max-w-full object-contain select-none"
                onError={fallbackOnError}
              />
            </button>
          ) : (
            <button
              type="button"
              disabled={isOperator}
              onClick={pickFiles}
              className={cn(
                "flex h-full w-full flex-col items-center justify-center gap-1.5 text-muted-foreground",
                !isOperator && "cursor-pointer hover:text-foreground"
              )}
            >
              <ImageIcon className="w-5 h-5" />
              <span className="text-[11px]">{tOrder(isOperator ? "sampleProofTitle" : "attachSamplePhoto")}</span>
            </button>
          )}

          {cover && photos.length > 1 && (
            <span className="pointer-events-none absolute bottom-1 right-1 rounded-[3px] bg-background/90 px-1 font-mono text-[10px] tabular-nums text-foreground">
              {photos.length}
            </span>
          )}

          {cover && !isOperator && (
            <Button
              type="button"
              size="icon"
              variant="secondary"
              title={tOrder("addPhoto")}
              onClick={pickFiles}
              className="absolute top-1 right-1 h-6 w-6 rounded bg-background/90 hover:bg-background shadow-xs opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" />
            </Button>
          )}

          {isPhotoDragOver && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 bg-background/85">
              <UploadCloud className="w-4 h-4 text-primary" />
              <span className="text-[11px] font-medium text-foreground">{tOrder("dropPhotoHint")}</span>
            </div>
          )}

          {isUploading && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/70">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
            </div>
          )}
        </div>

        {artworkOffer}
      </div>

      {!isOperator && (
        <input
          type="file"
          id={fileInputId}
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

      <Dialog open={isGalleryOpen} onOpenChange={setIsGalleryOpen}>
        <DialogContent
          className={cn(
            "sm:max-w-3xl flex flex-col gap-0 transition-colors",
            isPhotoDragOver && !isPhotoAddOpen && "ring-primary"
          )}
          {...photoDragProps}
        >
          {isPhotoDragOver && !isPhotoAddOpen && (
            <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-1.5 rounded-xl bg-background/85">
              <UploadCloud className="w-5 h-5 text-primary" />
              <span className="text-xs font-medium text-foreground">{tOrder("dropPhotoHint")}</span>
            </div>
          )}
          <div className="flex items-center justify-between pb-2 pr-8 border-b border-border shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Camera className="w-4 h-4 text-primary shrink-0" />
              <DialogTitle className="font-semibold text-sm text-foreground truncate">{tOrder("sampleProofTitle")}</DialogTitle>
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
                    onClick={pickFiles}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    {tOrder("choosePhotoFile")}
                  </Button>
                </PopoverContent>
              </Popover>
            )}
          </div>

          {artworkOffer && <div className="shrink-0 mt-2">{artworkOffer}</div>}

          <div className="flex-1 min-h-0 flex flex-col pt-2">
            {photos.length > 0 ? (
              <div className="relative group w-full h-[min(60vh,560px)] rounded overflow-hidden bg-muted border border-border/80">
                <Carousel
                  setApi={setCarouselApi}
                  className="w-full h-full"
                  opts={{ loop: true }}
                >
                  <CarouselContent className="h-[min(60vh,560px)] ml-0">
                    {photos.map((src, index) => (
                      <CarouselItem key={`${src}-${index}`} className="pl-0 h-full relative flex items-center justify-center">
                        <img
                          src={getDisplayImageUrl(src)}
                          alt={`${tOrder("sampleProofTitle")} ${index + 1}`}
                          className="max-w-full max-h-full object-contain select-none"
                          onError={fallbackOnError}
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
                          onError={fallbackOnError}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div
                className={cn(
                  "border border-dashed border-border rounded p-4 flex flex-col items-center justify-center text-center bg-muted/20 transition-colors w-full h-48",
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

          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
