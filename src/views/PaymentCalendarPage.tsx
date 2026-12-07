"use client";

import React from "react";
import Link from "next/link";
import { Calendar, Bell, ChevronLeft, ChevronRight, CreditCard } from "lucide-react";
import { db } from "@/database/db";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { PageHeader, notify } from "@/components/shared/CommonUI";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/utils/formatters";
import { formatShortDate, todayIso } from "@/utils/dates";

export function PaymentCalendarPage() {
  const { household, bills, userSettings } = useHouseholdData();
  const today = todayIso(household?.timezone);
  const [year, setYear] = React.useState(Number(today.slice(0, 4)));
  const [month, setMonth] = React.useState(Number(today.slice(5, 7)) - 1); // 0..11

  const currency = household?.currency ?? "LKR";
  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay();

  const billsThisMonth = bills.filter((b) => b.dueDate.startsWith(monthPrefix));
  const upcomingUnpaid = bills
    .filter((b) => b.paymentStatus !== "paid" && b.totalPayable > b.paidAmount)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const requestBrowserNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      notify(
        "Browser notifications unsupported",
        "Your browser does not support local Web Notifications. In-app reminders remain active.",
        "info"
      );
      return;
    }
    const perm = await Notification.requestPermission();
    if (userSettings) {
      await db.userSettings.update(userSettings.id, {
        enableBrowserNotifications: perm === "granted",
        updatedAt: new Date().toISOString()
      });
    }
    if (perm === "granted") {
      new Notification("UtilitySense Reminders Enabled", {
        body: "Local due-date alerts are active while browser notifications remain permitted."
      });
      notify("Browser notifications enabled");
    } else {
      notify(
        "Permission not granted",
        "Browser notifications require OS/browser permission and only fire when allowed by the browser.",
        "info"
      );
    }
  };

  const monthLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, month, 1)));

  const prevMonth = () => {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Payment Calendar & Due Dates"
        subtitle="Track upcoming bill deadlines and overdue balances."
        actions={
          <Button variant="outline" size="sm" onClick={requestBrowserNotifications}>
            <Bell className="h-4 w-4" /> Enable Due Alerts
          </Button>
        }
      />

      <Card className="border-amber-200 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/20">
        <CardContent className="p-3 text-xs text-muted-foreground">
          <strong>Notification notice:</strong> Browser notifications depend on device OS permissions and may not wake sleeping mobile tabs when the browser is closed. Always verify due dates on the calendar or in-app dashboard.
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-emerald-600" /> {monthLabel}
              </CardTitle>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon" onClick={prevMonth} aria-label="Previous month">
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="icon" onClick={nextMonth} aria-label="Next month">
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted-foreground mb-1">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: firstWeekday }).map((_, i) => (
                <div key={`empty-${i}`} className="min-h-[54px] sm:min-h-[68px]" />
              ))}
              {Array.from({ length: daysInMonth }, (_, i) => {
                const dayNum = i + 1;
                const iso = `${monthPrefix}-${String(dayNum).padStart(2, "0")}`;
                const dayBills = billsThisMonth.filter((b) => b.dueDate === iso);
                const isToday = iso === today;
                return (
                  <div
                    key={iso}
                    className={`min-h-[54px] sm:min-h-[68px] rounded-xl border p-1 flex flex-col justify-between ${
                      isToday ? "border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/30" : ""
                    }`}
                  >
                    <span className={`text-[11px] font-medium ${isToday ? "text-emerald-600 font-bold" : ""}`}>
                      {dayNum}
                    </span>
                    <div className="space-y-0.5">
                      {dayBills.map((b) => (
                        <div
                          key={b.id}
                          className={`text-[9px] sm:text-[10px] rounded px-1 py-0.5 truncate font-medium ${
                            b.paymentStatus === "paid"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                              : b.paymentStatus === "overdue"
                                ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                                : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                          }`}
                        >
                          {b.utilityType === "electricity" ? "Elec" : "Water"}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Upcoming & Overdue</CardTitle>
            <CardDescription>Bills awaiting settlement</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {upcomingUnpaid.length === 0 ? (
              <p className="text-sm text-muted-foreground">All bills are paid.</p>
            ) : (
              upcomingUnpaid.map((b) => (
                <div key={b.id} className="rounded-xl border p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{b.providerName}</span>
                    <Badge variant={b.paymentStatus === "overdue" ? "destructive" : "warning"}>
                      {b.paymentStatus}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Due {formatShortDate(b.dueDate)} ·{" "}
                    <strong className="text-foreground">
                      {formatCurrency(b.totalPayable - b.paidAmount, currency)}
                    </strong>
                  </p>
                  <Button size="sm" variant="outline" className="w-full" asChild>
                    <Link href={`/payments?action=record&billId=${b.id}`}>
                      <CreditCard className="h-3.5 w-3.5" /> Record Payment
                    </Link>
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
