"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  Edit,
  Trash2,
  Paperclip,
  CreditCard,
  Zap,
  Droplets,
  Receipt,
  ScanLine,
} from "lucide-react";
import { db } from "@/database/db";
import { deleteCloudinaryAttachment } from "@/services/cloudinaryClient";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import {
  PageHeader,
  EmptyState,
  ConfirmDialog,
  DataProvenanceBadge,
  notify,
} from "@/components/shared/CommonUI";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, SelectNative } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Bill, BillAttachment, UtilityType } from "@/types/models";
import { formatCurrency, formatNumber } from "@/utils/formatters";
import { formatShortDate } from "@/utils/dates";

export function BillHistoryPage({ utilityType }: { utilityType: UtilityType }) {
  const router = useRouter();
  const { household, bills, attachments } = useHouseholdData();
  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [deleteTarget, setDeleteTarget] = React.useState<Bill | null>(null);
  const [viewingAttachments, setViewingAttachments] = React.useState<
    BillAttachment[] | null
  >(null);

  const isElec = utilityType === "electricity";
  const baseRoute = isElec ? "/electricity/bills" : "/water/bills";
  const currency = household?.currency ?? "LKR";

  const scopedBills = bills
    .filter((b) => b.utilityType === utilityType)
    .filter((b) =>
      statusFilter === "all" ? true : b.paymentStatus === statusFilter,
    )
    .filter((b) => {
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (
        b.providerName.toLowerCase().includes(q) ||
        b.billingStartDate.includes(q) ||
        b.billingEndDate.includes(q) ||
        (b.paymentReference ?? "").toLowerCase().includes(q) ||
        (b.notes ?? "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => b.billingEndDate.localeCompare(a.billingEndDate));

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await db.transaction(
      "rw",
      [db.bills, db.payments, db.billAttachments],
      async () => {
        await db.bills.delete(deleteTarget.id);
        const linkedPays = await db.payments
          .where("billId")
          .equals(deleteTarget.id)
          .toArray();
        if (linkedPays.length > 0) {
          await db.payments.bulkDelete(linkedPays.map((p) => p.id));
        }
        if (deleteTarget.attachmentIds.length > 0) {
          const toDelete = await db.billAttachments.bulkGet(
            deleteTarget.attachmentIds,
          );
          for (const att of toDelete) {
            if (att?.cloudinaryPublicId) {
              void deleteCloudinaryAttachment(att.cloudinaryPublicId);
            }
          }
          await db.billAttachments.bulkDelete(deleteTarget.attachmentIds);
        }
      },
    );
    notify(
      "Bill deleted",
      "The bill and linked attachment records were removed.",
    );
    setDeleteTarget(null);
  };

  const openAttachments = (bill: Bill) => {
    const found = attachments.filter((a) => bill.attachmentIds.includes(a.id));
    setViewingAttachments(found);
  };

  const statusBadge = (status: Bill["paymentStatus"]) => {
    switch (status) {
      case "paid":
        return <Badge variant="success">Paid</Badge>;
      case "partial":
        return <Badge variant="warning">Partial</Badge>;
      case "overdue":
        return <Badge variant="destructive">Overdue</Badge>;
      default:
        return <Badge variant="muted">Unpaid</Badge>;
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={isElec ? "Electricity Bill History" : "Water Bill History"}
        subtitle="Manage official utility bills, current-period costs, arrears, attachments, and payments."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href={`${baseRoute}/new?scan=1`}>
                <ScanLine className="h-4 w-4 text-emerald-600" /> Scan Bill
                (OCR)
              </Link>
            </Button>
            <Button
              variant={isElec ? "electricity" : "water"}
              size="sm"
              asChild
            >
              <Link href={`${baseRoute}/new`}>
                <Plus className="h-4 w-4" /> Add{" "}
                {isElec ? "Electricity" : "Water"} Bill
              </Link>
            </Button>
          </div>
        }
      />

      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search bills"
            className="pl-9"
            placeholder="Search by date, provider, reference or notes..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <SelectNative
          aria-label="Filter by payment status"
          className="sm:w-44"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All statuses</option>
          <option value="unpaid">Unpaid</option>
          <option value="partial">Partially paid</option>
          <option value="paid">Paid</option>
          <option value="overdue">Overdue</option>
        </SelectNative>
      </div>

      {scopedBills.length === 0 ? (
        <EmptyState
          icon={
            isElec ? (
              <Zap className="h-8 w-8 text-amber-500" />
            ) : (
              <Droplets className="h-8 w-8 text-sky-500" />
            )
          }
          title={`No ${utilityType} bills found`}
          description="Record an official utility bill or enter consumed units to track expenses, reconciliation, and tariff changes."
          action={
            <Button
              variant={isElec ? "electricity" : "water"}
              onClick={() => router.push(`${baseRoute}/new`)}
            >
              <Plus className="h-4 w-4" /> Add First Bill
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {scopedBills.map((bill) => {
            const remaining = Math.max(0, bill.totalPayable - bill.paidAmount);
            return (
              <Card key={bill.id}>
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm sm:text-base">
                        {formatShortDate(bill.billingStartDate)} –{" "}
                        {formatShortDate(bill.billingEndDate)}
                      </span>
                      <Badge variant="outline">{bill.billingDays}d</Badge>
                      {statusBadge(bill.paymentStatus)}
                      <DataProvenanceBadge kind={bill.origin} />
                    </div>
                    <p className="text-xs sm:text-sm text-muted-foreground">
                      {bill.providerName} ·{" "}
                      <strong className="text-foreground tabular-nums">
                        {isElec
                          ? `${formatNumber(bill.consumedUnits, 1)} kWh`
                          : `${formatNumber(bill.consumedUnits, 2)} m³ (${formatNumber(bill.consumedLitres ?? bill.consumedUnits * 1000, 0)} L)`}
                      </strong>
                      {bill.previousReading !== undefined &&
                        bill.currentReading !== undefined && (
                          <span>
                            {" "}
                            · Meter {bill.previousReading} {bill.currentReading}
                          </span>
                        )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Current period:{" "}
                      {formatCurrency(bill.currentPeriodTotal, currency)}
                      {bill.previousOutstandingBalance > 0 && (
                        <span>
                          {" "}
                          + Arrears:{" "}
                          {formatCurrency(
                            bill.previousOutstandingBalance,
                            currency,
                          )}
                        </span>
                      )}
                      {" · "}Due {formatShortDate(bill.dueDate)}
                      {remaining > 0 && (
                        <span className="text-red-600 dark:text-red-400 font-medium">
                          {" "}
                          · Remaining: {formatCurrency(remaining, currency)}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-2 shrink-0 border-t sm:border-t-0 pt-2.5 sm:pt-0">
                    <div className="text-left sm:text-right mr-2">
                      <p className="text-base sm:text-lg font-bold tabular-nums">
                        {formatCurrency(bill.totalPayable, currency)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Paid: {formatCurrency(bill.paidAmount, currency)}
                      </p>
                    </div>
                    {bill.attachmentIds.length > 0 && (
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label="View bill attachments"
                        onClick={() => openAttachments(bill)}
                      >
                        <Paperclip className="h-4 w-4" />
                      </Button>
                    )}
                    {remaining > 0 && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          router.push(
                            `/payments?action=record&billId=${bill.id}`,
                          )
                        }
                      >
                        <CreditCard className="h-4 w-4" /> Pay
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label="Edit bill"
                      onClick={() =>
                        router.push(`${baseRoute}/${bill.id}/edit`)
                      }
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Delete bill"
                      onClick={() => setDeleteTarget(bill)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete utility bill?"
        description="This deletes the bill, its payment records, and attached receipts permanently."
        confirmLabel="Delete Bill"
        onConfirm={handleDelete}
      />

      <Dialog
        open={Boolean(viewingAttachments)}
        onOpenChange={(o) => !o && setViewingAttachments(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="h-5 w-5" /> Bill Attachments
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {viewingAttachments?.map((att) => (
              <div key={att.id} className="rounded-xl border p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium truncate">{att.fileName}</span>
                  <span className="text-muted-foreground">
                    {(att.sizeBytes / 1024).toFixed(1)} KB
                  </span>
                </div>
                {att.mimeType.startsWith("image/") ? (
                  <img
                    src={att.dataUrl}
                    alt={att.fileName}
                    className="w-full max-h-80 object-contain rounded-lg bg-muted"
                  />
                ) : (
                  <a
                    href={att.dataUrl}
                    download={att.fileName}
                    className="inline-flex items-center gap-1.5 text-sm text-primary underline"
                  >
                    Download PDF / Document
                  </a>
                )}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
