"use client";

import React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Gauge, Save, Upload, ScanLine } from "lucide-react";
import { db } from "@/database/db";
import { uploadAttachmentFile } from "@/services/cloudinaryClient";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { validateMeterReadingProgression } from "@/engines/meterReadings";
import { PageHeader, notify } from "@/components/shared/CommonUI";
import { MeterScanDialog } from "@/components/shared/ScanExtractModal";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, SelectNative, Textarea } from "@/components/ui/input";
import { ReadingSource, UtilityType } from "@/types/models";
import { nowIso, todayIso } from "@/utils/dates";
import { generateId } from "@/utils/formatters";

export function MeterReadingFormPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const defaultUtil = (searchParams?.get("utility") as UtilityType) || "electricity";
  const { household, meters, meterReadings } = useHouseholdData();

  const [meterId, setMeterId] = React.useState("");
  const [readingDate, setReadingDate] = React.useState(todayIso());
  const [readingTime, setReadingTime] = React.useState("09:00");
  const [value, setValue] = React.useState("");
  const [source, setSource] = React.useState<ReadingSource>("manual");
  const [notes, setNotes] = React.useState("");
  const [photoDataUrl, setPhotoDataUrl] = React.useState<string | null>(null);
  const [photoPublicId, setPhotoPublicId] = React.useState<string | undefined>(undefined);
  const [photoName, setPhotoName] = React.useState("");
  const [scanOpen, setScanOpen] = React.useState(searchParams?.get("scan") === "1");

  React.useEffect(() => {
    if (!meterId && meters.length > 0) {
      const preferred = meters.find((m) => m.utilityType === defaultUtil) ?? meters[0];
      setMeterId(preferred.id);
    }
  }, [meterId, meters, defaultUtil]);

  const selectedMeter = meters.find((m) => m.id === meterId);
  const latestForMeter = meterReadings
    .filter((r) => r.meterId === meterId)
    .sort((a, b) => b.readingDateTime.localeCompare(a.readingDateTime))[0];

  const prevValue = latestForMeter?.value ?? selectedMeter?.currentReading;
  const numericVal = Number(value);
  const validation =
    value !== ""
      ? validateMeterReadingProgression(prevValue, numericVal, false)
      : { valid: true, consumedUnits: 0 };

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      notify("Invalid photo", "Upload a meter photo image under 5 MB.", "error");
      return;
    }
    const uploaded = await uploadAttachmentFile(file);
    setPhotoDataUrl(uploaded.url);
    setPhotoPublicId(uploaded.publicId);
    setPhotoName(file.name);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!household || !selectedMeter) return;

    const check = validateMeterReadingProgression(prevValue, numericVal, false);
    if (!check.valid) {
      notify("Invalid reading", check.error, "error");
      return;
    }

    const ts = nowIso();
    const readingId = generateId("mr");
    let photoId: string | undefined;

    await db.transaction(
      "rw",
      [db.meterReadings, db.meters, db.billAttachments],
      async () => {
        if (photoDataUrl) {
          photoId = generateId("att");
          await db.billAttachments.put({
            id: photoId,
            householdId: household.id,
            linkedEntityType: "meter_reading",
            linkedEntityId: readingId,
            fileName: photoName || "meter_photo.jpg",
            mimeType: "image/jpeg",
            sizeBytes: photoDataUrl.length,
            dataUrl: photoDataUrl,
            cloudinaryPublicId: photoPublicId,
            createdAt: ts,
            updatedAt: ts
          });
        }

        await db.meterReadings.put({
          id: readingId,
          householdId: household.id,
          meterId: selectedMeter.id,
          utilityType: selectedMeter.utilityType,
          readingDateTime: `${readingDate}T${readingTime}:00`,
          value: numericVal,
          unit: selectedMeter.unit,
          source,
          photoAttachmentId: photoId,
          notes: notes.trim() || undefined,
          createdAt: ts,
          updatedAt: ts
        });

        await db.meters.update(selectedMeter.id, {
          currentReading: numericVal,
          updatedAt: ts
        });
      }
    );

    notify(
      "Meter reading logged",
      `+${check.consumedUnits.toFixed(2)} ${selectedMeter.unit === "kWh" ? "kWh" : "m³"} since previous reading.`
    );
    router.push("/meters");
  };

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      <PageHeader
        title="Guided Meter Reading"
        subtitle="Step-by-step capture with negative-delta guard and automatic daily pace updates."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setScanOpen(true)}>
              <ScanLine className="h-4 w-4 text-emerald-600" /> Scan Meter (OCR)
            </Button>
            <Button variant="outline" size="sm" onClick={() => router.push("/meters")}>
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
          </div>
        }
      />

      <form onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Gauge className="h-5 w-5 text-emerald-600" />
              Enter Current Meter Dial Value
            </CardTitle>
            <CardDescription>
              Read digits left-to-right before the red decimal wheel (or include decimals for water litres).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="mr-meter">Select Meter</Label>
              <SelectNative id="mr-meter" value={meterId} onChange={(e) => setMeterId(e.target.value)}>
                {meters.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.meterNumber} · {m.unit})
                  </option>
                ))}
              </SelectNative>
            </div>

            {prevValue !== undefined && selectedMeter && (
              <div className="rounded-xl bg-muted/50 p-3 text-xs sm:text-sm flex justify-between">
                <span className="text-muted-foreground">Previous Reading:</span>
                <strong className="tabular-nums">
                  {prevValue} {selectedMeter.unit === "kWh" ? "kWh" : "m³"}
                </strong>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="mr-date">Date</Label>
                <Input
                  id="mr-date"
                  type="date"
                  value={readingDate}
                  onChange={(e) => setReadingDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mr-time">Time</Label>
                <Input
                  id="mr-time"
                  type="time"
                  value={readingTime}
                  onChange={(e) => setReadingTime(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mr-val">
                New Meter Reading ({selectedMeter?.unit === "m3" ? "m³" : "kWh"}) *
              </Label>
              <Input
                id="mr-val"
                type="number"
                step="0.01"
                min="0"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="Enter dial value"
                required
              />
              {value !== "" && !validation.valid && (
                <p className="text-xs text-destructive font-medium">{validation.error}</p>
              )}
              {value !== "" && validation.valid && prevValue !== undefined && (
                <p className="text-xs text-emerald-600 font-medium">
                  Consumption since last reading: +{validation.consumedUnits.toFixed(2)}{" "}
                  {selectedMeter?.unit === "m3" ? "m³" : "kWh"}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mr-src">Reading Source</Label>
              <SelectNative
                id="mr-src"
                value={source}
                onChange={(e) => setSource(e.target.value as ReadingSource)}
              >
                <option value="manual">Manual Walk-up Check</option>
                <option value="official_bill">Official Utility Reader Slip</option>
                <option value="smart_meter_import">Smart Meter / Exported Reading</option>
              </SelectNative>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mr-photo">Optional Meter Photo (stored locally)</Label>
              <div className="flex items-center gap-2">
                <Input id="mr-photo" type="file" accept="image/*" onChange={handlePhoto} />
                <Upload className="h-4 w-4 text-muted-foreground shrink-0" />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mr-notes">Notes</Label>
              <Textarea id="mr-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => router.push("/meters")}>
                Cancel
              </Button>
              <Button type="submit" disabled={!validation.valid}>
                <Save className="h-4 w-4" /> Save Reading
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      <MeterScanDialog
        open={scanOpen}
        onOpenChange={setScanOpen}
        onConfirmReading={(val, photo) => {
          setValue(String(val));
          if (photo) {
            setPhotoDataUrl(photo.dataUrl);
            setPhotoPublicId(photo.cloudinaryPublicId);
            setPhotoName(photo.fileName);
          }
          notify("Meter value populated", "Review the reading and save when confirmed.");
        }}
      />
    </div>
  );
}
