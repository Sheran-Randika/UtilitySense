"use client";

import React from "react";
import { create } from "zustand";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { BillDataOrigin } from "@/types/models";

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: "success" | "error" | "info";
}

interface ToastStore {
  toasts: ToastItem[];
  push: (toast: Omit<ToastItem, "id">) => void;
  dismiss: (id: string) => void;
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  push: (toast) => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((item) => item.id !== id) }));
    }, 4500);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((item) => item.id !== id) }))
}));

export function notify(title: string, description?: string, variant: ToastItem["variant"] = "success") {
  useToastStore.getState().push({ title, description, variant });
}

export function ToastViewport() {
  const { toasts, dismiss } = useToastStore();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:w-96 z-50 flex flex-col gap-2 pointer-events-none"
      role="status"
      aria-live="polite"
    >
      {toasts.map((item) => (
        <div
          key={item.id}
          className={cn(
            "pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 shadow-lg bg-card animate-fade-in-up",
            item.variant === "error" && "border-red-300 dark:border-red-800",
            item.variant === "success" && "border-emerald-300 dark:border-emerald-800"
          )}
        >
          {item.variant === "success" && <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />}
          {item.variant === "error" && <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />}
          {item.variant === "info" && <Info className="h-5 w-5 text-sky-600 shrink-0 mt-0.5" />}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold">{item.title}</p>
            {item.description && <p className="text-xs text-muted-foreground mt-0.5">{item.description}</p>}
          </div>
          <button
            type="button"
            onClick={() => dismiss(item.id)}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5">
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
          {title}
        </h1>
        {subtitle && <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function StatCard({
  title,
  value,
  subvalue,
  icon,
  tone = "neutral",
  badge,
  onClick
}: {
  title: string;
  value: string;
  subvalue?: string;
  icon?: React.ReactNode;
  tone?: "neutral" | "emerald" | "electricity" | "water" | "danger";
  badge?: React.ReactNode;
  onClick?: () => void;
}) {
  const toneBorder = {
    neutral: "border-border",
    emerald: "border-emerald-200/80 dark:border-emerald-900/60",
    electricity: "border-amber-200/80 dark:border-amber-900/60",
    water: "border-sky-200/80 dark:border-sky-900/60",
    danger: "border-red-200/80 dark:border-red-900/60"
  }[tone];

  const iconBg = {
    neutral: "bg-muted text-foreground",
    emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    electricity: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    water: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
    danger: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
  }[tone];

  return (
    <Card
      onClick={onClick}
      className={cn(
        toneBorder,
        onClick && "cursor-pointer hover:border-primary/60 hover:shadow-md transition-all"
      )}
    >
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-muted-foreground truncate">{title}</p>
            <p className="mt-1.5 text-lg sm:text-xl font-bold tabular-nums tracking-tight truncate">
              {value}
            </p>
            {subvalue && (
              <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{subvalue}</p>
            )}
          </div>
          {icon && <div className={cn("rounded-xl p-2.5 shrink-0", iconBg)}>{icon}</div>}
        </div>
        {badge && <div className="mt-2.5">{badge}</div>}
      </CardContent>
    </Card>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center justify-center text-center py-10 px-5">
        <div className="rounded-2xl bg-muted p-4 text-muted-foreground mb-3">{icon}</div>
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="mt-1 text-sm text-muted-foreground max-w-md">{description}</p>
        {action && <div className="mt-4">{action}</div>}
      </CardContent>
    </Card>
  );
}

export function DataProvenanceBadge({
  kind
}: {
  kind: BillDataOrigin | "meter_reading" | "forecast" | "verified" | "illustrative";
}) {
  const map: Record<string, { label: string; variant: "success" | "electricity" | "water" | "warning" | "muted" }> = {
    official_bill: { label: "Official Bill", variant: "success" },
    manual_units: { label: "Manual Units", variant: "water" },
    meter_reading: { label: "Actual Meter", variant: "success" },
    estimated: { label: "Estimated", variant: "warning" },
    forecast: { label: "Forecast", variant: "muted" },
    verified: { label: "Verified Tariff", variant: "success" },
    illustrative: { label: "Illustrative", variant: "warning" }
  };
  const cfg = map[kind] ?? { label: kind, variant: "muted" };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  destructive = true,
  onConfirm
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent sheetOnMobile={false}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            onClick={async () => {
              await onConfirm();
              onOpenChange(false);
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SkeletonCard() {
  return (
    <Card>
      <CardContent className="p-4 space-y-3 animate-pulse">
        <div className="h-3 w-24 rounded bg-muted" />
        <div className="h-7 w-36 rounded bg-muted" />
        <div className="h-3 w-48 rounded bg-muted" />
      </CardContent>
    </Card>
  );
}
