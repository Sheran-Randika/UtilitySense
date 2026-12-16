"use client";

import React from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Calculator, Save, ArrowLeft, Upload, ScanLine } from "lucide-react";
import { db } from "@/database/db";
import { uploadAttachmentFile } from "@/services/cloudinaryClient";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { calculateElectricityBill } from "@/engines/electricityTariff";
import { calculateWaterBill } from "@/engines/waterTariff";
import { PageHeader, notify } from "@/components/shared/CommonUI";
import { BillScanDialog } from "@/components/shared/ScanExtractModal";
import { ExtractedBillFields } from "@/services/billOcrParser";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, SelectNative, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/controls";
import { Bill, BillAttachment, PaymentStatus, UtilityType } from "@/types/models";
import { addDaysIso, diffDays, nowIso, todayIso } from "@/utils/dates";
import { formatCurrency, generateId, roundCurrency } from "@/utils/formatters";

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5MB safe limit

export function BillFormPage({ utilityType }: { utilityType: UtilityType }) {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : undefined;
  const searchParams = useSearchParams();
  const router = useRouter();
  const isElec = utilityType === "electricity";
  const backRoute = isElec ? "/electricity/bills" : "/water/bills";

  const { household, accounts, meters, bills, tariffVersions, userSettings } = useHouseholdData();
  const existingBill = id ? bills.find((b) => b.id === id) : undefined;
  const scopedAccounts = accounts.filter((a) => a.utilityType === utilityType);
  const defaultAccount = scopedAccounts[0];
  const defaultMeter = meters.find((m) => m.utilityType === utilityType);

  const today = todayIso(household?.timezone);
  const [accountId, setAccountId] = React.useState(existingBill?.utilityAccountId ?? defaultAccount?.id ?? "");
  const [useMeterReadings, setUseMeterReadings] = React.useState(
    existingBill ? existingBill.previousReading !== undefined : true
  );
  const [allowMeterReplacementGap, setAllowMeterReplacementGap] = React.useState(
    existingBill?.readingGapReplaced ?? false
  );
  const [startDate, setStartDate] = React.useState(existingBill?.billingStartDate ?? addDaysIso(today, -30));
  const [endDate, setEndDate] = React.useState(existingBill?.billingEndDate ?? today);
  const [prevReading, setPrevReading] = React.useState(
    existingBill?.previousReading !== undefined ? String(existingBill.previousReading) : String(defaultMeter?.currentReading ?? 0)
  );
  const [currReading, setCurrReading] = React.useState(
    existingBill?.currentReading !== undefined ? String(existingBill.currentReading) : ""
  );
  const [manualUnits, setManualUnits] = React.useState(
    existingBill ? String(existingBill.consumedUnits) : ""
  );

  const [energyOrUsageCharge, setEnergyOrUsageCharge] = React.useState(
    existingBill ? String(existingBill.energyOrUsageCharge) : "0"
  );
  const [fixedOrServiceCharge, setFixedOrServiceCharge] = React.useState(
    existingBill ? String(existingBill.fixedOrServiceCharge) : "0"
  );
  const [sewerageCharge, setSewerageCharge] = React.useState(
    existingBill ? String(existingBill.sewerageCharge) : "0"
  );
  const [taxesAndLevies, setTaxesAndLevies] = React.useState(
    existingBill ? String(existingBill.taxesAndLevies) : "0"
  );
  const [previousBalance, setPreviousBalance] = React.useState(
    existingBill ? String(existingBill.previousOutstandingBalance) : "0"
  );
  const [additionalCharges, setAdditionalCharges] = React.useState(
    existingBill ? String(existingBill.additionalCharges) : "0"
  );
  const [adjustmentsDiscounts, setAdjustmentsDiscounts] = React.useState(
    existingBill ? String(existingBill.adjustmentsAndDiscounts) : "0"
  );
  const [issueDate, setIssueDate] = React.useState(existingBill?.issueDate ?? today);
  const [dueDate, setDueDate] = React.useState(existingBill?.dueDate ?? addDaysIso(today, 14));
  const [paymentStatus, setPaymentStatus] = React.useState<PaymentStatus>(
    existingBill?.paymentStatus ?? "unpaid"
  );
  const [paidAmount, setPaidAmount] = React.useState(
    existingBill ? String(existingBill.paidAmount) : "0"
  );
  const [paymentDate, setPaymentDate] = React.useState(existingBill?.lastPaymentDate ?? "");
  const [paymentReference, setPaymentReference] = React.useState(existingBill?.paymentReference ?? "");
  const [notes, setNotes] = React.useState(existingBill?.notes ?? "");
  const [pendingAttachments, setPendingAttachments] = React.useState<BillAttachment[]>([]);
  const [scanOpen, setScanOpen] = React.useState(searchParams?.get("scan") === "1");
  const [calculatedTariffVersionId, setCalculatedTariffVersionId] = React.useState<string | undefined>(
    existingBill?.tariffVersionId
  );

  const handleConfirmScannedFields = (
    fields: ExtractedBillFields,
    attachedImage?: {
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      dataUrl: string;
      cloudinaryPublicId?: string;
    }
  ) => {
    if (fields.billingStartDate) setStartDate(fields.billingStartDate);
    if (fields.billingEndDate) setEndDate(fields.billingEndDate);
    if (fields.dueDate) setDueDate(fields.dueDate);
    if (fields.previousReading !== undefined) {
      setUseMeterReadings(true);
      setPrevReading(String(fields.previousReading));
    }
    if (fields.currentReading !== undefined) {
      setUseMeterReadings(true);
      setCurrReading(String(fields.currentReading));
    }
    if (fields.consumedUnits !== undefined && fields.previousReading === undefined && fields.currentReading === undefined) {
      setUseMeterReadings(false);
      setManualUnits(String(fields.consumedUnits));
    }
    if (fields.energyOrUsageCharge !== undefined) setEnergyOrUsageCharge(String(fields.energyOrUsageCharge));
    if (fields.fixedOrServiceCharge !== undefined) setFixedOrServiceCharge(String(fields.fixedOrServiceCharge));
    if (fields.taxesAndLevies !== undefined) setTaxesAndLevies(String(fields.taxesAndLevies));
    if (fields.previousOutstandingBalance !== undefined)
      setPreviousBalance(String(fields.previousOutstandingBalance));

    if (attachedImage && household) {
      const ts = nowIso();
      setPendingAttachments((prev) => [
        ...prev,
        {
          id: generateId("att"),
          householdId: household.id,
          linkedEntityType: "bill",
          linkedEntityId: existingBill?.id ?? "pending",
          fileName: attachedImage.fileName,
          mimeType: attachedImage.mimeType,
          sizeBytes: attachedImage.sizeBytes,
          dataUrl: attachedImage.dataUrl,
          cloudinaryPublicId: attachedImage.cloudinaryPublicId,
          createdAt: ts,
          updatedAt: ts
        }
      ]);
    }
    notify("Scanned fields populated", "Review every value below before saving.");
  };

  React.useEffect(() => {
    if (!accountId && defaultAccount) setAccountId(defaultAccount.id);
  }, [accountId, defaultAccount]);

  const billingDays = Math.max(1, diffDays(startDate, endDate));
  const computedUnitsFromReadings = useMeterReadings
    ? Number(currReading) - Number(prevReading)
    : Number(manualUnits || 0);

  const effectiveUnits = useMeterReadings
    ? allowMeterReplacementGap
      ? Number(manualUnits || Math.max(0, computedUnitsFromReadings))
      : computedUnitsFromReadings
    : Number(manualUnits || 0);

  const currentPeriodTotal = roundCurrency(
    (Number(energyOrUsageCharge) || 0) +
      (Number(fixedOrServiceCharge) || 0) +
      (Number(sewerageCharge) || 0) +
      (Number(taxesAndLevies) || 0) +
      (Number(additionalCharges) || 0) -
      (Number(adjustmentsDiscounts) || 0)
  );
  const totalPayable = roundCurrency(currentPeriodTotal + (Number(previousBalance) || 0));

  const selectedAccount = scopedAccounts.find((a) => a.id === accountId) ?? defaultAccount;
  const planId =
    selectedAccount?.tariffPlanId ?? (isElec ? "plan_ceb_domestic" : "plan_nwsdb_domestic");

  const handleCalculateFromTariff = () => {
    if (!Number.isFinite(effectiveUnits) || effectiveUnits < 0) {
      notify(
        "Invalid units",
        "Consumed units cannot be negative unless a meter replacement is recorded.",
        "error"
      );
      return;
    }

    if (isElec) {
      const calc = calculateElectricityBill({
        units: effectiveUnits,
        billingDays,
        startDate,
        endDate,
        versions: tariffVersions,
        tariffPlanId: planId,
        includeTaxes: userSettings?.includeElectricitySsclByDefault ?? true
      });
      setEnergyOrUsageCharge(String(calc.energyCharge));
      setFixedOrServiceCharge(String(calc.fixedCharge));
      setTaxesAndLevies(String(calc.taxesAndLevies));
      setCalculatedTariffVersionId(calc.tariffVersionId);
      notify("Calculated from PUCSL tariff", `Current period total: ${formatCurrency(calc.totalBill, household?.currency)}`);
    } else {
      const calc = calculateWaterBill({
        unitsM3: effectiveUnits,
        billingDays,
        startDate,
        endDate,
        versions: tariffVersions,
        tariffPlanId: planId,
        includeVat: userSettings?.includeWaterVatByDefault ?? true,
        seweragePercent: selectedAccount?.hasSewerageConnection
          ? userSettings?.defaultSeweragePercent ?? 0
          : 0
      });
      setEnergyOrUsageCharge(String(calc.usageCharge));
      setFixedOrServiceCharge(String(calc.serviceCharge));
      setSewerageCharge(String(calc.sewerageCharge));
      setTaxesAndLevies(String(calc.vatAmount));
      setCalculatedTariffVersionId(calc.tariffVersionId);
      notify("Calculated from NWSDB tariff", `Current period total: ${formatCurrency(calc.totalBill, household?.currency)}`);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !household) return;
    if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
      notify("Unsupported file type", "Only PNG, JPEG, WebP images or PDF files are allowed.", "error");
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      notify("File too large", "Attachments must be 5 MB or smaller.", "error");
      return;
    }
    const uploaded = await uploadAttachmentFile(file);
    const ts = nowIso();
    setPendingAttachments((prev) => [
      ...prev,
      {
        id: generateId("att"),
        householdId: household.id,
        linkedEntityType: "bill",
        linkedEntityId: existingBill?.id ?? "pending",
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        dataUrl: uploaded.url,
        cloudinaryPublicId: uploaded.publicId,
        createdAt: ts,
        updatedAt: ts
      }
    ]);
    notify(uploaded.storage === "cloudinary" ? "Photo saved to your account" : "Attached on this device", file.name);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!household) return;

    if (endDate <= startDate) {
      notify("Invalid dates", "Billing end date must be after start date.", "error");
      return;
    }

    if (useMeterReadings && !allowMeterReplacementGap && Number(currReading) < Number(prevReading)) {
      notify(
        "Negative consumption blocked",
        "Current reading is lower than previous reading. Enable the meter replacement checkbox if the meter was replaced or rolled over.",
        "error"
      );
      return;
    }

    if (!Number.isFinite(effectiveUnits) || effectiveUnits < 0) {
      notify("Invalid consumption", "Consumed units must be zero or positive.", "error");
      return;
    }

    const ts = nowIso();
    const billId = existingBill?.id ?? generateId("bill");
    const paid = paymentStatus === "paid" ? totalPayable : Math.max(0, Number(paidAmount) || 0);
    const resolvedStatus: PaymentStatus =
      paid >= totalPayable && totalPayable > 0
        ? "paid"
        : paid > 0
          ? "partial"
          : dueDate < today && paymentStatus !== "paid"
            ? "overdue"
            : paymentStatus;

    const attachmentsToSave = pendingAttachments.map((a) => ({
      ...a,
      linkedEntityId: billId
    }));

    const billRecord: Bill = {
      id: billId,
      householdId: household.id,
      utilityAccountId: selectedAccount?.id ?? "acc_default",
      meterId: defaultMeter?.id,
      utilityType,
      providerId: selectedAccount?.providerId ?? (isElec ? "prov_ceb" : "prov_nwsdb"),
      providerName: selectedAccount?.providerName ?? (isElec ? "CEB" : "NWSDB"),
      tariffCategory: selectedAccount?.tariffCategory ?? "Domestic",
      tariffVersionId: calculatedTariffVersionId,
      origin: useMeterReadings ? "official_bill" : "manual_units",
      billingStartDate: startDate,
      billingEndDate: endDate,
      billingDays,
      previousReading: useMeterReadings ? Number(prevReading) : undefined,
      currentReading: useMeterReadings ? Number(currReading) : undefined,
      readingGapReplaced: allowMeterReplacementGap,
      consumedUnits: effectiveUnits,
      consumedLitres: isElec ? undefined : effectiveUnits * 1000,
      energyOrUsageCharge: Number(energyOrUsageCharge) || 0,
      fixedOrServiceCharge: Number(fixedOrServiceCharge) || 0,
      sewerageCharge: Number(sewerageCharge) || 0,
      taxesAndLevies: Number(taxesAndLevies) || 0,
      previousOutstandingBalance: Number(previousBalance) || 0,
      additionalCharges: Number(additionalCharges) || 0,
      adjustmentsAndDiscounts: Number(adjustmentsDiscounts) || 0,
      currentPeriodTotal,
      totalPayable,
      issueDate,
      dueDate,
      paymentStatus: resolvedStatus,
      paidAmount: paid,
      lastPaymentDate: paid > 0 ? paymentDate || today : undefined,
      paymentReference: paymentReference.trim() || undefined,
      notes: notes.trim() || undefined,
      attachmentIds: [
        ...(existingBill?.attachmentIds ?? []),
        ...attachmentsToSave.map((a) => a.id)
      ],
      isOfficialManualEntry: true,
      createdAt: existingBill?.createdAt ?? ts,
      updatedAt: ts
    };

    await db.transaction(
      "rw",
      [db.bills, db.billAttachments, db.meters, db.meterReadings],
      async () => {
        await db.bills.put(billRecord);
        if (attachmentsToSave.length > 0) {
          await db.billAttachments.bulkPut(attachmentsToSave);
        }
        if (useMeterReadings && defaultMeter && !existingBill && Number(currReading) >= 0) {
          await db.meterReadings.put({
            id: generateId("mr"),
            householdId: household.id,
            meterId: defaultMeter.id,
            utilityType,
            readingDateTime: `${endDate}T09:00:00`,
            value: Number(currReading),
            unit: isElec ? "kWh" : "m3",
            source: "official_bill",
            notes: `Recorded from ${isElec ? "electricity" : "water"} bill`,
            createdAt: ts,
            updatedAt: ts
          });
          if (Number(currReading) > defaultMeter.currentReading) {
            await db.meters.update(defaultMeter.id, {
              currentReading: Number(currReading),
              updatedAt: ts
            });
          }
        }
      }
    );

    notify(
      existingBill ? "Bill updated" : "Bill saved",
      `${effectiveUnits.toFixed(isElec ? 1 : 2)} ${isElec ? "kWh" : "m³"} · ${formatCurrency(totalPayable, household.currency)}`
    );
    router.push(backRoute);
  };

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <PageHeader
        title={`${existingBill ? "Edit" : "Add"} ${isElec ? "Electricity" : "Water"} Bill`}
        subtitle="Enter meter readings or direct consumed units, auto-calculate or enter official bill totals."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setScanOpen(true)}>
              <ScanLine className="h-4 w-4 text-emerald-600" /> Scan Bill (OCR)
            </Button>
            <Button variant="outline" size="sm" onClick={() => router.push(backRoute)}>
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
          </div>
        }
      />

      <form onSubmit={handleSubmit} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Billing Period & Consumption</CardTitle>
            <CardDescription>
              Duration: <strong>{billingDays} days</strong>
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="bill-account">Utility Account</Label>
              <SelectNative
                id="bill-account"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                {scopedAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.accountLabel} ({acc.providerName})
                  </option>
                ))}
              </SelectNative>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="start-date">Billing Period Start</Label>
              <Input
                id="start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="end-date">Billing Period End</Label>
              <Input
                id="end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </div>

            <div className="sm:col-span-2 flex items-center justify-between rounded-xl border p-3">
              <div>
                <p className="text-sm font-medium">Enter Meter Readings</p>
                <p className="text-xs text-muted-foreground">
                  Turn off if you only know total consumed {isElec ? "kWh" : "m³"}
                </p>
              </div>
              <Switch checked={useMeterReadings} onCheckedChange={setUseMeterReadings} />
            </div>

            {useMeterReadings ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="prev-read">Previous Reading ({isElec ? "kWh" : "m³"})</Label>
                  <Input
                    id="prev-read"
                    type="number"
                    step="0.01"
                    min="0"
                    value={prevReading}
                    onChange={(e) => setPrevReading(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="curr-read">Current Reading ({isElec ? "kWh" : "m³"})</Label>
                  <Input
                    id="curr-read"
                    type="number"
                    step="0.01"
                    min="0"
                    value={currReading}
                    onChange={(e) => setCurrReading(e.target.value)}
                    required
                  />
                </div>
                <div className="sm:col-span-2 flex items-center justify-between rounded-xl border p-3 bg-muted/30">
                  <div>
                    <p className="text-xs sm:text-sm font-medium">
                      Meter Replacement / Rollover Event
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Allow override only if meter was replaced or reset during this cycle
                    </p>
                  </div>
                  <Switch
                    checked={allowMeterReplacementGap}
                    onCheckedChange={setAllowMeterReplacementGap}
                  />
                </div>
                {allowMeterReplacementGap && (
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label htmlFor="gap-units">Actual Consumed Units Across Replacement</Label>
                    <Input
                      id="gap-units"
                      type="number"
                      step="0.01"
                      min="0"
                      value={manualUnits}
                      onChange={(e) => setManualUnits(e.target.value)}
                    />
                  </div>
                )}
              </>
            ) : (
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="manual-units">Consumed Units ({isElec ? "kWh" : "m³"})</Label>
                <Input
                  id="manual-units"
                  type="number"
                  step="0.01"
                  min="0"
                  value={manualUnits}
                  onChange={(e) => setManualUnits(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/50 p-3">
              <div className="text-sm">
                Consumed:{" "}
                <strong className="tabular-nums">
                  {Number.isFinite(effectiveUnits) ? effectiveUnits.toFixed(isElec ? 2 : 3) : "0"}{" "}
                  {isElec ? "kWh" : "m³"}
                </strong>
                {!isElec && Number.isFinite(effectiveUnits) && (
                  <span className="text-xs text-muted-foreground ml-2">
                    ({Math.round(effectiveUnits * 1000).toLocaleString()} litres)
                  </span>
                )}
              </div>
              <Button type="button" variant="outline" size="sm" onClick={handleCalculateFromTariff}>
                <Calculator className="h-4 w-4" /> Estimate from Tariff
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Charges & Official Amounts ({household?.currency ?? "LKR"})</CardTitle>
            <CardDescription>
              Keep official billed charges separate from prior unpaid arrears.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="usage-chg">{isElec ? "Energy Charge" : "Water Usage Charge"}</Label>
              <Input
                id="usage-chg"
                type="number"
                step="0.01"
                value={energyOrUsageCharge}
                onChange={(e) => setEnergyOrUsageCharge(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fixed-chg">{isElec ? "Fixed Charge" : "Monthly Service Charge"}</Label>
              <Input
                id="fixed-chg"
                type="number"
                step="0.01"
                value={fixedOrServiceCharge}
                onChange={(e) => setFixedOrServiceCharge(e.target.value)}
              />
            </div>
            {!isElec && (
              <div className="space-y-1.5">
                <Label htmlFor="sewerage-chg">Sewerage Charge</Label>
                <Input
                  id="sewerage-chg"
                  type="number"
                  step="0.01"
                  value={sewerageCharge}
                  onChange={(e) => setSewerageCharge(e.target.value)}
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="tax-chg">{isElec ? "Taxes & Levies (SSCL 2.5%)" : "Taxes (VAT 18%)"}</Label>
              <Input
                id="tax-chg"
                type="number"
                step="0.01"
                value={taxesAndLevies}
                onChange={(e) => setTaxesAndLevies(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prev-bal">Previous Outstanding Balance (Arrears)</Label>
              <Input
                id="prev-bal"
                type="number"
                step="0.01"
                value={previousBalance}
                onChange={(e) => setPreviousBalance(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="add-chg">Additional Charges</Label>
              <Input
                id="add-chg"
                type="number"
                step="0.01"
                value={additionalCharges}
                onChange={(e) => setAdditionalCharges(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="disc-chg">Adjustments / Discounts (-)</Label>
              <Input
                id="disc-chg"
                type="number"
                step="0.01"
                value={adjustmentsDiscounts}
                onChange={(e) => setAdjustmentsDiscounts(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2 rounded-xl bg-muted/50 p-3 flex flex-wrap justify-between gap-2 text-sm">
              <span>
                Current Period Total:{" "}
                <strong className="tabular-nums">{formatCurrency(currentPeriodTotal, household?.currency)}</strong>
              </span>
              <span>
                Total Amount Payable:{" "}
                <strong className="tabular-nums text-emerald-700 dark:text-emerald-300">
                  {formatCurrency(totalPayable, household?.currency)}
                </strong>
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Payment Tracking & Attachment</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="issue-date">Bill Issue Date</Label>
              <Input id="issue-date" type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="due-date">Due Date</Label>
              <Input id="due-date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-status">Payment Status</Label>
              <SelectNative
                id="pay-status"
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
              >
                <option value="unpaid">Unpaid</option>
                <option value="partial">Partially Paid</option>
                <option value="paid">Paid</option>
                <option value="overdue">Overdue</option>
              </SelectNative>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="paid-amt">Paid Amount</Label>
              <Input
                id="paid-amt"
                type="number"
                step="0.01"
                value={paymentStatus === "paid" ? String(totalPayable) : paidAmount}
                disabled={paymentStatus === "paid"}
                onChange={(e) => setPaidAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-date">Payment Date</Label>
              <Input id="pay-date" type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-ref">Payment Reference</Label>
              <Input
                id="pay-ref"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="Receipt / Transaction ID"
              />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="bill-file">Attach Bill Image or PDF (max 5 MB, stored locally)</Label>
              <div className="flex items-center gap-2">
                <Input id="bill-file" type="file" accept="image/*,application/pdf" onChange={handleFileChange} />
                <Upload className="h-4 w-4 text-muted-foreground shrink-0" />
              </div>
              {pendingAttachments.length > 0 && (
                <p className="text-xs text-emerald-600">
                  {pendingAttachments.length} attachment(s) ready to save locally.
                </p>
              )}
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="bill-notes">Notes</Label>
              <Textarea
                id="bill-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any billing observations or tariff remarks..."
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.push(backRoute)}>
            Cancel
          </Button>
          <Button type="submit" variant={isElec ? "electricity" : "water"}>
            <Save className="h-4 w-4" /> {existingBill ? "Update Bill" : "Save Bill"}
          </Button>
        </div>
      </form>

      <BillScanDialog
        open={scanOpen}
        onOpenChange={setScanOpen}
        utilityType={utilityType}
        onConfirmExtracted={handleConfirmScannedFields}
      />
    </div>
  );
}
