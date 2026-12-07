"use client";

import Link from "next/link";
import {
  BarChart3,
  Sliders,
  Wallet,
  CreditCard,
  Calendar,
  AlertCircle,
  CalendarPlus,
  Scale,
  FileText,
  Home,
  DatabaseBackup,
  Settings,
  HelpCircle,
  DoorOpen,
  Sparkles,
  ArrowRight,
  Crown,
  LogIn,
  ShieldCheck
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/CommonUI";
import { useAppStore } from "@/store/useAppStore";

export function MoreHubPage() {
  const { authSession } = useAppStore();
  const sections = [
    {
      title: "Analysis & Planning",
      links: [
        { to: "/analytics", label: "Consumption Analytics", desc: "Trends, YoY, room & member stats", icon: BarChart3 },
        { to: "/simulator", label: "What-If Savings Simulator", desc: "Test usage reductions & appliance swaps", icon: Sliders },
        { to: "/budgets", label: "Budget Management", desc: "Monthly limits & daily targets", icon: Wallet },
        { to: "/leak-detection", label: "Water Leak Detection Assistant", desc: "Guided zero-use meter check", icon: AlertCircle },
        { to: "/events", label: "Household Event Timeline", desc: "Guests, renovations, solar & outages", icon: CalendarPlus }
      ]
    },
    {
      title: "Billing & Finance",
      links: [
        { to: "/payments", label: "Payment History", desc: "Settle bills & partial payments", icon: CreditCard },
        { to: "/payments/calendar", label: "Payment Calendar", desc: "Upcoming due dates & reminders", icon: Calendar },
        { to: "/tariffs", label: "Tariff Management", desc: "PUCSL & NWSDB rate schedules", icon: Scale },
        { to: "/reports", label: "Reports & Exports", desc: "CSV, JSON & printable PDF report", icon: FileText }
      ]
    },
    {
      title: "Household & System",
      links: [
        ...(authSession?.role === "superadmin"
          ? [
              {
                to: "/admin",
                label: "Superadmin Console",
                desc: "Signed users, paid plans, approvals & customer requests",
                icon: ShieldCheck
              }
            ]
          : []),
        { to: "/rooms", label: "Room Management", desc: "Organize rooms & zones", icon: DoorOpen },
        { to: "/settings/household", label: "Household Settings", desc: "Accounts, meters, members & switching", icon: Home },
        { to: "/settings/backup", label: "Data Backup & Neon Sync", desc: "JSON export, restore & Neon PostgreSQL persistence", icon: DatabaseBackup },
        { to: "/pricing", label: "Plans & Pro Subscriptions", desc: "Free plan vs. Pro multi-property tiers", icon: Crown },
        { to: "/login", label: "Account & Sign Out", desc: "Switch user, sync profile, or sign out", icon: LogIn },
        { to: "/settings/app", label: "Application Settings", desc: "Theme, currency, language & notifications", icon: Settings },
        { to: "/help", label: "Help & Methodology", desc: "Formulas, PUCSL & NWSDB references", icon: HelpCircle },
        { to: "/onboarding", label: "Household Setup Wizard", desc: "Add or configure another household", icon: Sparkles }
      ]
    }
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="All Features & Settings" subtitle="Every UtilitySense tool and configuration page." />
      {sections.map((sec) => (
        <div key={sec.title} className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">
            {sec.title}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {sec.links.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.to} href={item.to}>
                  <Card className="hover:border-primary/60 transition-colors">
                    <CardContent className="p-3.5 flex items-center gap-3">
                      <div className="rounded-xl bg-muted p-2.5 shrink-0">
                        <Icon className="h-4 w-4 text-foreground" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold truncate">{item.label}</p>
                        <p className="text-xs text-muted-foreground truncate">{item.desc}</p>
                      </div>
                      <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
