"use client";

import React from "react";
import { ScanLine, Camera, FileText, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import { uploadAttachmentFile } from "@/services/cloudinaryClient";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/controls";
import {
  ExtractedBillFields,
  parseBillText,
  parseMeterReadingText,
  runLocalImageOcr
} from "@/services/billOcrParser";
import { UtilityType } from "@/types/models";

interface BillScanDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  utilityType: UtilityType;
  onConfirmExtracted: (
    fields: ExtractedBillFields,
    attachedImage?: {
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      dataUrl: string;
      cloudinaryPublicId?: string;
    }
  ) => void;
}

export function BillScanDialog({
  open,
  onOpenChange,
  utilityType,
  onConfirmExtracted
}: BillScanDialogProps) {
  const [tab, setTab] = React.useState<"image" | "paste">("image");
  const [ocrProgress, setOcrProgress] = React.useState(0);
  const [isScanning, setIsScanning] = React.useState(false);
  const [ocrError, setOcrError] = React.useState("");
  const [rawText, setRawText] = React.useState("");
  const [imagePreview, setImagePreview] = React.useState<{
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    dataUrl: string;
    cloudinaryPublicId?: string;
  } | null>(null);

  // Editable confirmation state
  const [confirmedFields, setConfirmedFields] = React.useState<ExtractedBillFields | null>(null);
  const [warnings, setWarnings] = React.useState<string[]>([]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setOcrError("Please select an image file (PNG, JPEG, WebP) to scan with OCR.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setOcrError("Image must be 5 MB or smaller.");
      return;
    }

    setOcrError("");
    setIsScanning(true);
    setOcrProgress(5);

    try {
      const uploaded = await uploadAttachmentFile(file);
      setImagePreview({
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        dataUrl: uploaded.url,
        cloudinaryPublicId: uploaded.publicId
      });

      const text = await runLocalImageOcr(file, (pct) => setOcrProgress(pct));
      setRawText(text);
      const parsed = parseBillText(text, utilityType);
      setConfirmedFields(parsed.fields);
      setWarnings(parsed.warnings);
    } catch (err) {
      setOcrError(
        `Local OCR engine could not run (${err instanceof Error ? err.message : "offline language pack missing"}). You can paste e-bill text or close and enter fields manually.`
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleParseText = () => {
    setOcrError("");
    const parsed = parseBillText(rawText, utilityType);
    setConfirmedFields(parsed.fields);
    setWarnings(parsed.warnings);
  };

  const updateField = <K extends keyof ExtractedBillFields>(
    key: K,
    value: string
  ) => {
    setConfirmedFields((prev) => {
      const base = prev ?? {};
      if (
        key === "previousReading" ||
        key === "currentReading" ||
        key === "consumedUnits" ||
        key === "energyOrUsageCharge" ||
        key === "fixedOrServiceCharge" ||
        key === "taxesAndLevies" ||
        key === "previousOutstandingBalance" ||
        key === "totalPayable"
      ) {
        return { ...base, [key]: value === "" ? undefined : Number(value) };
      }
      return { ...base, [key]: value || undefined };
    });
  };

  const handleApply = () => {
    if (!confirmedFields) return;
    onConfirmExtracted(confirmedFields, imagePreview ?? undefined);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ScanLine className="h-5 w-5 text-emerald-600" />
            Scan {utilityType === "electricity" ? "Electricity" : "Water"} Bill & Confirm Fields
          </DialogTitle>
          <DialogDescription>
            Processes images 100% locally in your browser (never sent to external AI servers). Review and edit every extracted field before applying.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as "image" | "paste")}>
          <TabsList>
            <TabsTrigger value="image">
              <Camera className="h-3.5 w-3.5 mr-1.5" /> Photo / Camera OCR
            </TabsTrigger>
            <TabsTrigger value="paste">
              <FileText className="h-3.5 w-3.5 mr-1.5" /> Paste E-Bill / SMS Text
            </TabsTrigger>
          </TabsList>

          <TabsContent value="image" className="space-y-3">
            <div className="rounded-xl border border-dashed p-4 space-y-2.5">
              <Label htmlFor="ocr-bill-img">Take Photo or Upload Bill Image</Label>
              <Input
                id="ocr-bill-img"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleImageUpload}
              />
              <p className="text-[11px] text-muted-foreground">
                Note: First-time Tesseract OCR initialization fetches the English recognition pack (~10 MB) if not yet cached. When offline without cached OCR data, switch to Paste E-Bill Text or enter manually.
              </p>
            </div>

            {isScanning && (
              <div className="space-y-1.5 rounded-xl border p-3 bg-muted/40">
                <div className="flex items-center gap-2 text-xs font-medium">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                  Recognizing bill text locally... {ocrProgress}%
                </div>
                <Progress value={ocrProgress} />
              </div>
            )}

            {imagePreview && (
              <img
                src={imagePreview.dataUrl}
                alt="Scanned bill preview"
                className="max-h-40 w-full object-contain rounded-xl border bg-muted/30"
              />
            )}
          </TabsContent>

          <TabsContent value="paste" className="space-y-2.5">
            <Label htmlFor="ocr-paste">Paste Official Bill / SMS / PDF Text</Label>
            <Textarea
              id="ocr-paste"
              rows={5}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste text from CEB Care, LECO e-Bill, or NWSDB SMS (e.g., Previous Reading: 1000, Current Reading: 1180, Energy Charge: 4920.00, Fixed Charge: 1500.00, Total Payable: 6580.50)..."
            />
            <Button type="button" variant="outline" size="sm" onClick={handleParseText} disabled={!rawText.trim()}>
              Extract Bill Fields
            </Button>
          </TabsContent>
        </Tabs>

        {ocrError && (
          <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50/50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{ocrError}</span>
          </div>
        )}

        {confirmedFields && (
          <div className="space-y-3 border-t pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Editable Confirmation Screen
              </span>
              {confirmedFields.detectedProvider && (
                <Badge variant="success">Detected: {confirmedFields.detectedProvider}</Badge>
              )}
            </div>

            {warnings.length > 0 && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-2.5 text-xs text-amber-800 dark:text-amber-200">
                {warnings.map((w, i) => (
                  <p key={i}>{w}</p>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs">Start Date</Label>
                <Input
                  type="date"
                  value={confirmedFields.billingStartDate ?? ""}
                  onChange={(e) => updateField("billingStartDate", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">End Date</Label>
                <Input
                  type="date"
                  value={confirmedFields.billingEndDate ?? ""}
                  onChange={(e) => updateField("billingEndDate", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Due Date</Label>
                <Input
                  type="date"
                  value={confirmedFields.dueDate ?? ""}
                  onChange={(e) => updateField("dueDate", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Prev Reading</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={confirmedFields.previousReading ?? ""}
                  onChange={(e) => updateField("previousReading", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Curr Reading</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={confirmedFields.currentReading ?? ""}
                  onChange={(e) => updateField("currentReading", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Consumed Units</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={confirmedFields.consumedUnits ?? ""}
                  onChange={(e) => updateField("consumedUnits", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Energy / Usage Charge</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={confirmedFields.energyOrUsageCharge ?? ""}
                  onChange={(e) => updateField("energyOrUsageCharge", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Fixed / Service Charge</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={confirmedFields.fixedOrServiceCharge ?? ""}
                  onChange={(e) => updateField("fixedOrServiceCharge", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Taxes / Levies</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={confirmedFields.taxesAndLevies ?? ""}
                  onChange={(e) => updateField("taxesAndLevies", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Previous Arrears</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={confirmedFields.previousOutstandingBalance ?? ""}
                  onChange={(e) => updateField("previousOutstandingBalance", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Total Payable</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={confirmedFields.totalPayable ?? ""}
                  onChange={(e) => updateField("totalPayable", e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={!confirmedFields} onClick={handleApply}>
            Confirm & Fill Form
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface MeterScanDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmReading: (
    readingValue: number,
    photo?: { fileName: string; dataUrl: string; cloudinaryPublicId?: string }
  ) => void;
}

export function MeterScanDialog({
  open,
  onOpenChange,
  onConfirmReading
}: MeterScanDialogProps) {
  const [isScanning, setIsScanning] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [error, setError] = React.useState("");
  const [candidates, setCandidates] = React.useState<number[]>([]);
  const [confirmedValue, setConfirmedValue] = React.useState("");
  const [rawText, setRawText] = React.useState("");
  const [photo, setPhoto] = React.useState<{
    fileName: string;
    dataUrl: string;
    cloudinaryPublicId?: string;
  } | null>(null);

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      setError("Upload a meter image under 5 MB.");
      return;
    }
    setError("");
    setIsScanning(true);
    setProgress(5);
    try {
      const uploaded = await uploadAttachmentFile(file);
      setPhoto({ fileName: file.name, dataUrl: uploaded.url, cloudinaryPublicId: uploaded.publicId });
      const text = await runLocalImageOcr(file, setProgress);
      setRawText(text);
      const res = parseMeterReadingText(text);
      setCandidates(res.candidates);
      if (res.bestCandidate !== undefined) {
        setConfirmedValue(String(res.bestCandidate));
      } else {
        setError("No clear numeric dial digits detected. Type the visible meter reading below.");
      }
    } catch (err) {
      setError(
        `OCR unavailable (${err instanceof Error ? err.message : "offline"}). Enter reading manually.`
      );
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ScanLine className="h-5 w-5 text-emerald-600" />
            Scan Meter Photo (Local OCR)
          </DialogTitle>
          <DialogDescription>
            Extracts numeric dial digits on-device and asks you to verify before applying.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="ocr-meter-img">Capture or Upload Meter Photo</Label>
            <Input
              id="ocr-meter-img"
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhoto}
            />
          </div>

          {isScanning && (
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">Scanning meter dial... {progress}%</p>
              <Progress value={progress} />
            </div>
          )}

          {photo && (
            <img
              src={photo.dataUrl}
              alt="Meter dial preview"
              className="max-h-36 w-full object-contain rounded-xl border bg-muted/30"
            />
          )}

          {candidates.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Detected numbers (tap to select):</p>
              <div className="flex flex-wrap gap-1.5">
                {candidates.slice(0, 6).map((c) => (
                  <Button
                    key={c}
                    type="button"
                    size="sm"
                    variant={confirmedValue === String(c) ? "default" : "outline"}
                    onClick={() => setConfirmedValue(String(c))}
                  >
                    {c}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {error && <p className="text-xs text-amber-700 dark:text-amber-300">{error}</p>}

          {rawText && (
            <p className="text-[11px] text-muted-foreground truncate">
              Raw OCR: {rawText}
            </p>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="ocr-meter-confirm">Confirm Meter Value</Label>
            <Input
              id="ocr-meter-confirm"
              type="number"
              step="0.01"
              min="0"
              value={confirmedValue}
              onChange={(e) => setConfirmedValue(e.target.value)}
              placeholder="Verify digits before applying"
            />
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={confirmedValue === "" || Number.isNaN(Number(confirmedValue))}
            onClick={() => {
              onConfirmReading(Number(confirmedValue), photo ?? undefined);
              onOpenChange(false);
            }}
          >
            Confirm Reading
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
