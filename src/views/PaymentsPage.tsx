"use client";

import React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CreditCard,
  Plus,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  Trash2,
} from "lucide-react";
import { db } from "@/database/db";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import {
  PageHeader,
  StatCard,
  EmptyState,
  ConfirmDialog,
  notify,
} from "@/components/shared/CommonUI";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, SelectNative, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Payment, PaymentMethod } from "@/types/models";
import { formatCurrency, generateId, roundCurrency } from "@/utils/formatters";
import { formatShortDate, nowIso, todayIso } from "@/utils/dates";

export function PaymentsPage() {
  const searchParams = useSearchParams();
  const { household, bills, payments, derived, loading } = useHouseholdData();
  const [recordOpen, setRecordOpen] = React.useState(
    searchParams?.get("action") === "record",
  );
  const [selectedBillId, setSelectedBillId] = React.useState(
    searchParams?.get("billId") ?? "",
  );
  const [amount, setAmount] = React.useState("");
  const [amountTouched, setAmountTouched] = React.useState(false);
  const [paymentDate, setPaymentDate] = React.useState(todayIso());
  const [method, setMethod] = React.useState<PaymentMethod>("online_banking");
  const [reference, setReference] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [deleteTarget, setDeleteTarget] = React.useState<Payment | null>(null);

  const unpaidBills = derived?.unpaidBills ?? [];
  const currency = household?.currency ?? "LKR";

  React.useEffect(() => {
    if (!selectedBillId && unpaidBills[0]) {
      setSelectedBillId(unpaidBills[0].id);
    }
  }, [selectedBillId, unpaidBills]);

  React.useEffect(() => {
    if (amountTouched) return;
    const b = bills.find((item) => item.id === selectedBillId);
    if (b) {
      const remaining = Math.max(
        0,
        roundCurrency(b.totalPayable - b.paidAmount),
      );
      setAmount(String(remaining));
    }
  }, [selectedBillId, bills, amountTouched]);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!household) return;
    const bill = bills.find((b) => b.id === selectedBillId) ?? unpaidBills[0];
    if (!bill) {
      notify(
        "Select a bill",
        "Please choose an unpaid or partially paid bill.",
        "error",
      );
      return;
    }
    const payAmt = Number(amount);
    if (!Number.isFinite(payAmt) || payAmt <= 0) {
      notify("Invalid amount", "Enter a positive payment amount.", "error");
      return;
    }

    const ts = nowIso();
    const newPaid = roundCurrency(bill.paidAmount + payAmt);
    const newStatus = newPaid >= bill.totalPayable ? "paid" : "partial";

    await db.transaction("rw", [db.payments, db.bills], async () => {
      await db.payments.put({
        id: generateId("pay"),
        householdId: household.id,
        billId: bill.id,
        utilityType: bill.utilityType,
        amount: roundCurrency(payAmt),
        paymentDate,
        method,
        referenceNumber: reference.trim() || undefined,
        notes: notes.trim() || undefined,
        createdAt: ts,
        updatedAt: ts,
      });

      await db.bills.update(bill.id, {
        paidAmount: newPaid,
        paymentStatus: newStatus,
        lastPaymentDate: paymentDate,
        paymentReference: reference.trim() || bill.paymentReference,
        updatedAt: ts,
      });
    });

    notify(
      "Payment recorded",
      `${formatCurrency(payAmt, currency)} logged against ${bill.providerName} bill.`,
    );
    setRecordOpen(false);
    setAmountTouched(false);
    setReference("");
    setNotes("");
  };

  const handleDeletePayment = async () => {
    if (!deleteTarget) return;
    const bill = bills.find((b) => b.id === deleteTarget.billId);
    const ts = nowIso();
    await db.transaction("rw", [db.payments, db.bills], async () => {
      await db.payments.delete(deleteTarget.id);
      if (bill) {
        const nextPaid = Math.max(
          0,
          roundCurrency(bill.paidAmount - deleteTarget.amount),
        );
        await db.bills.update(bill.id, {
          paidAmount: nextPaid,
          paymentStatus:
            nextPaid >= bill.totalPayable
              ? "paid"
              : nextPaid > 0
                ? "partial"
                : "unpaid",
          updatedAt: ts,
        });
      }
    });
    notify("Payment entry deleted");
    setDeleteTarget(null);
  };

  const totalPaidAll = payments.reduce((s, p) => s + p.amount, 0);
  const overdueCount = bills.filter(
    (b) => b.paymentStatus === "overdue",
  ).length;

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        Loading payment ledger...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bill Payments & History"
        subtitle="Record settlements and partial payments for your utility bills. Note: UtilitySense logs personal records and does not execute live bank transfers."
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href="/payments/calendar">
                <Calendar className="h-4 w-4" /> Due Calendar
              </Link>
            </Button>
            <Button size="sm" onClick={() => setRecordOpen(true)}>
              <Plus className="h-4 w-4" /> Record Payment
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatCard
          tone={
            derived && derived.totalOutstandingLkr > 0 ? "danger" : "emerald"
          }
          title="Remaining Outstanding"
          value={formatCurrency(derived?.totalOutstandingLkr ?? 0, currency)}
          subvalue={`${unpaidBills.length} unpaid / partial bills`}
          icon={<CreditCard className="h-5 w-5" />}
        />
        <StatCard
          tone="emerald"
          title="Total Recorded Payments"
          value={formatCurrency(totalPaidAll, currency)}
          subvalue={`${payments.length} payment entries`}
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          tone={overdueCount > 0 ? "danger" : "neutral"}
          title="Overdue Bills"
          value={String(overdueCount)}
          subvalue={
            overdueCount > 0
              ? "Settle promptly to avoid late surcharge"
              : "No overdue bills"
          }
          icon={<AlertTriangle className="h-5 w-5" />}
        />
      </div>

      {/* Outstanding / Partial Bills Quick Settlement */}
      {unpaidBills.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Bills Pending Payment</CardTitle>
            <CardDescription>
              Click "Record Payment" to settle full or partial amounts
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {unpaidBills.map((b) => {
              const remaining = Math.max(0, b.totalPayable - b.paidAmount);
              return (
                <div
                  key={b.id}
                  className="rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          b.utilityType === "electricity"
                            ? "electricity"
                            : "water"
                        }
                      >
                        {b.utilityType}
                      </Badge>
                      <span className="font-semibold text-sm">
                        {b.providerName}
                      </span>
                      <Badge
                        variant={
                          b.paymentStatus === "overdue"
                            ? "destructive"
                            : "warning"
                        }
                      >
                        {b.paymentStatus}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Period {formatShortDate(b.billingStartDate)} –{" "}
                      {formatShortDate(b.billingEndDate)} · Due{" "}
                      {formatShortDate(b.dueDate)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums">
                        {formatCurrency(remaining, currency)} due
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        of {formatCurrency(b.totalPayable, currency)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        setAmountTouched(false);
                        setSelectedBillId(b.id);
                        setRecordOpen(true);
                      }}
                    >
                      Pay
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Payment History List */}
      {payments.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="h-8 w-8" />}
          title="No payments recorded yet"
          description="Record payments against your electricity and water bills to keep balances accurate."
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Payment Ledger</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {payments
              .slice()
              .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate))
              .map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border p-3 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          p.utilityType === "electricity"
                            ? "electricity"
                            : "water"
                        }
                      >
                        {p.utilityType}
                      </Badge>
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(p.amount, currency)}
                      </span>
                      <span className="text-xs text-muted-foreground capitalize">
                        {p.method.replace("_", " ")}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {formatShortDate(p.paymentDate)}
                      {p.referenceNumber ? ` · Ref: ${p.referenceNumber}` : ""}
                      {p.notes ? ` · ${p.notes}` : ""}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Delete payment"
                    onClick={() => setDeleteTarget(p)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
          </CardContent>
        </Card>
      )}

      <Dialog open={recordOpen} onOpenChange={setRecordOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Bill Payment</DialogTitle>
            <DialogDescription>
              Log a manual or partial settlement in your local ledger.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRecordPayment} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="pay-bill">Bill</Label>
              <SelectNative
                id="pay-bill"
                value={selectedBillId}
                onChange={(e) => {
                  setAmountTouched(false);
                  setSelectedBillId(e.target.value);
                }}
              >
                {bills
                  .filter((b) => b.totalPayable > b.paidAmount)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.utilityType.toUpperCase()} ({b.billingEndDate}) -
                      Remaining{" "}
                      {formatCurrency(b.totalPayable - b.paidAmount, currency)}
                    </option>
                  ))}
              </SelectNative>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pay-amount">Amount ({currency})</Label>
                <Input
                  id="pay-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => {
                    setAmountTouched(true);
                    setAmount(e.target.value);
                  }}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pay-dt">Payment Date</Label>
                <Input
                  id="pay-dt"
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-meth">Method</Label>
              <SelectNative
                id="pay-meth"
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              >
                <option value="online_banking">Online Banking</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Debit / Credit Card</option>
                <option value="mobile_wallet">
                  Mobile Wallet (FriMi / eZ Cash)
                </option>
                <option value="cash">Cash Counter</option>
                <option value="direct_debit">Direct Debit</option>
                <option value="other">Other</option>
              </SelectNative>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-ref-in">Reference / Receipt #</Label>
              <Input
                id="pay-ref-in"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-note-in">Notes</Label>
              <Textarea
                id="pay-note-in"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRecordOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Save Payment</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete payment entry?"
        description="This reverts the paid amount on the linked bill."
        confirmLabel="Delete Payment"
        onConfirm={handleDeletePayment}
      />
    </div>
  );
}
