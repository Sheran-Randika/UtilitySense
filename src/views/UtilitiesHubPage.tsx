"use client";

import Link from "next/link";
import {
  Zap,
  Droplets,
  Receipt,
  Cpu,
  Waves,
  Gauge,
  DoorOpen,
  Scale,
  ArrowRight
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/CommonUI";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { formatCurrency, formatNumber } from "@/utils/formatters";

export function UtilitiesHubPage() {
  const { household, derived } = useHouseholdData();
  const currency = household?.currency ?? "LKR";

  const cards = [
    {
      title: "Electricity Overview",
      description: derived
        ? `Est. next bill ${formatCurrency(derived.electricityForecast.expectedFinalBillLkr, currency)} · ${formatNumber(derived.electricitySummary.totalPeriodKwh, 1)} kWh modeled`
        : "Track CEB / LECO usage, slabs & forecasts",
      to: "/electricity",
      icon: Zap,
      tone: "text-amber-600 bg-amber-100 dark:bg-amber-950 dark:text-amber-300"
    },
    {
      title: "Electricity Bills",
      description: `${derived?.electricityBills.length ?? 0} bills recorded`,
      to: "/electricity/bills",
      icon: Receipt,
      tone: "text-amber-600 bg-amber-100 dark:bg-amber-950 dark:text-amber-300"
    },
    {
      title: "Appliance Inventory",
      description: `${derived?.electricitySummary.items.length ?? 0} active appliances tracked`,
      to: "/appliances",
      icon: Cpu,
      tone: "text-amber-600 bg-amber-100 dark:bg-amber-950 dark:text-amber-300"
    },
    {
      title: "Water Overview",
      description: derived
        ? `Est. next bill ${formatCurrency(derived.waterForecast.expectedFinalBillLkr, currency)} · ${formatNumber(derived.waterSummary.totalCubicMetres, 2)} m³ modeled`
        : "Track NWSDB usage, blocks & per-capita litres",
      to: "/water",
      icon: Droplets,
      tone: "text-sky-600 bg-sky-100 dark:bg-sky-950 dark:text-sky-300"
    },
    {
      title: "Water Bills",
      description: `${derived?.waterBills.length ?? 0} bills recorded`,
      to: "/water/bills",
      icon: Receipt,
      tone: "text-sky-600 bg-sky-100 dark:bg-sky-950 dark:text-sky-300"
    },
    {
      title: "Water Activities & Flow Calibration",
      description: `${derived?.waterSummary.items.length ?? 0} household water uses`,
      to: "/water-activities",
      icon: Waves,
      tone: "text-sky-600 bg-sky-100 dark:bg-sky-950 dark:text-sky-300"
    },
    {
      title: "Meter Reading History",
      description: "Log readings, check daily pace & handle replacements",
      to: "/meters",
      icon: Gauge,
      tone: "text-emerald-600 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300"
    },
    {
      title: "Room Management",
      description: "Organize appliances and water points by room",
      to: "/rooms",
      icon: DoorOpen,
      tone: "text-emerald-600 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300"
    },
    {
      title: "Tariff Management",
      description: "PUCSL & NWSDB rates, effective dates & custom overrides",
      to: "/tariffs",
      icon: Scale,
      tone: "text-emerald-600 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300"
    }
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Utilities Hub"
        subtitle="Manage your electricity, water, meters, appliances, rooms, and tariff plans."
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.to} href={c.to} className="block group">
              <Card className="h-full hover:border-primary/60 transition-colors">
                <CardContent className="p-4 flex items-center gap-3">
                  <div className={`rounded-xl p-3 shrink-0 ${c.tone}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm group-hover:text-primary transition-colors">
                      {c.title}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                      {c.description}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
