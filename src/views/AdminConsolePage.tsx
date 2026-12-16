"use client";

import React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  Users,
  Crown,
  Activity,
  Clock,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Database,
  RefreshCw,
  Search,
  Save,
  ShieldAlert,
  KeyRound,
  Package,
  Share2,
  Plus,
  Trash2,
} from "lucide-react";
import {
  adminDeletePackage,
  adminManageShare,
  adminReviewRequest,
  adminSavePackage,
  adminUpdateUser,
  adminUpdateUserPermissions,
  fetchAdminOverview,
  type AdminInquiryRecord,
  type AdminOverviewResponse,
  type AdminUserRecord,
  type HouseholdShareRecord,
  type PackagePlanRecord,
  type PlanUpgradeRequestRecord,
} from "@/services/backendSync";
import {
  useAppStore,
  type PlanTier,
  type UserPermissionOverrides,
} from "@/store/useAppStore";
import {
  PageHeader,
  StatCard,
  EmptyState,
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
import { Badge } from "@/components/ui/badge";
import { Input, Label, SelectNative, Textarea } from "@/components/ui/input";
import { Progress, Switch } from "@/components/ui/controls";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

function fmtDateTime(iso?: string | null) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)} UTC`;
}

function tierLabel(tier: PlanTier, packages: PackagePlanRecord[] = []) {
  const found = packages.find((p) => p.tier === tier);
  if (found) return found.name;
  if (tier === "family_pro") return "Family Pro";
  if (tier === "pro") return "Pro";
  if (tier === "free") return "Free";
  return tier;
}

function RequestStatusBadge({ status }: { status: string }) {
  if (status === "approved" || status === "resolved" || status === "active") {
    return (
      <Badge variant="success" className="capitalize text-[10px]">
        {status}
      </Badge>
    );
  }
  if (status === "rejected" || status === "suspended" || status === "revoked") {
    return (
      <Badge variant="destructive" className="capitalize text-[10px]">
        {status}
      </Badge>
    );
  }
  if (status === "pending" || status === "new" || status === "in_review") {
    return (
      <Badge variant="warning" className="capitalize text-[10px]">
        {status.replace("_", " ")}
      </Badge>
    );
  }
  return (
    <Badge variant="muted" className="capitalize text-[10px]">
      {status}
    </Badge>
  );
}

const VALID_TABS = new Set([
  "overview",
  "approvals",
  "users",
  "permissions",
  "packages",
  "inquiries",
]);

export function AdminConsolePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlTab = searchParams?.get("tab") || "overview";
  const initialTab = VALID_TABS.has(urlTab) ? urlTab : "overview";

  const { authSession } = useAppStore();
  const isSuperadmin = authSession?.role === "superadmin";

  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [overview, setOverview] = React.useState<AdminOverviewResponse | null>(
    null,
  );
  const [tab, setTab] = React.useState(initialTab);

  React.useEffect(() => {
    if (VALID_TABS.has(urlTab) && urlTab !== tab) {
      setTab(urlTab);
    }
  }, [urlTab]);

  const handleTabChange = (nextTab: string) => {
    setTab(nextTab);
    router.replace(nextTab === "overview" ? "/admin" : `/admin?tab=${nextTab}`);
  };

  // Filters
  const [upgradeFilter, setUpgradeFilter] = React.useState<
    "pending" | "all" | "approved" | "rejected"
  >("pending");
  const [userSearch, setUserSearch] = React.useState("");
  const [userFilter, setUserFilter] = React.useState<
    "all" | "paid" | "free" | "suspended" | "superadmin"
  >("all");
  const [inquiryFilter, setInquiryFilter] = React.useState<
    "open" | "all" | "approved" | "resolved" | "rejected"
  >("open");

  // Draft notes/edits keyed by row ID
  const [upgradeNotes, setUpgradeNotes] = React.useState<
    Record<string, string>
  >({});
  const [inquiryDrafts, setInquiryDrafts] = React.useState<
    Record<string, { status: AdminInquiryRecord["status"]; adminNotes: string }>
  >({});
  const [userDrafts, setUserDrafts] = React.useState<
    Record<
      string,
      {
        role: AdminUserRecord["role"];
        planTier: PlanTier;
        approvalStatus: AdminUserRecord["approvalStatus"];
      }
    >
  >({});
  const [permDrafts, setPermDrafts] = React.useState<
    Record<string, UserPermissionOverrides>
  >({});
  const [pkgDrafts, setPkgDrafts] = React.useState<
    Record<string, PackagePlanRecord & { featuresText: string }>
  >({});
  const [shareDrafts, setShareDrafts] = React.useState<
    Record<
      string,
      {
        status: HouseholdShareRecord["status"];
        accessLevel: HouseholdShareRecord["accessLevel"];
        canEditBills: boolean;
        canManageAppliances: boolean;
        canExportReports: boolean;
      }
    >
  >({});

  // Create new Household Share state
  const [newShareOwnerId, setNewShareOwnerId] = React.useState("");
  const [newShareEmail, setNewShareEmail] = React.useState("");
  const [newShareHousehold, setNewShareHousehold] =
    React.useState("Colombo Residence");
  const [newShareLevel, setNewShareLevel] = React.useState<
    "viewer" | "editor" | "manager"
  >("editor");

  // Create Custom Package state
  const [showNewPkg, setShowNewPkg] = React.useState(false);
  const [newPkgTier, setNewPkgTier] = React.useState("");
  const [newPkgName, setNewPkgName] = React.useState("");
  const [newPkgTagline, setNewPkgTagline] = React.useState("");
  const [newPkgMonthlyLkr, setNewPkgMonthlyLkr] = React.useState("2490");
  const [newPkgAnnualLkr, setNewPkgAnnualLkr] = React.useState("24900");
  const [newPkgMaxHomes, setNewPkgMaxHomes] = React.useState("-1");
  const [newPkgMaxMembers, setNewPkgMaxMembers] = React.useState("15");
  const [newPkgFeatures, setNewPkgFeatures] = React.useState(
    "Priority custom tariffs\nUp to 15 shared collaborators\nBulk multi-property CSV & PDF exports",
  );

  const [busyId, setBusyId] = React.useState<string | null>(null);

  const loadOverview = React.useCallback(async () => {
    if (!isSuperadmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchAdminOverview();
    if (!res.ok) {
      setErrorMsg(res.error ?? "Unable to load Superadmin data.");
      setLoading(false);
      return;
    }
    setOverview(res);

    const nextInq: Record<
      string,
      { status: AdminInquiryRecord["status"]; adminNotes: string }
    > = {};
    for (const inq of res.inquiries ?? []) {
      nextInq[inq.id] = {
        status: inq.status,
        adminNotes: inq.adminNotes ?? "",
      };
    }
    setInquiryDrafts(nextInq);

    const nextUsers: Record<
      string,
      {
        role: AdminUserRecord["role"];
        planTier: PlanTier;
        approvalStatus: AdminUserRecord["approvalStatus"];
      }
    > = {};
    const nextPerms: Record<string, UserPermissionOverrides> = {};
    for (const u of res.users ?? []) {
      nextUsers[u.id] = {
        role: u.role,
        planTier: u.planTier,
        approvalStatus: u.approvalStatus,
      };
      nextPerms[u.id] = u.permissions ?? {};
    }
    setUserDrafts(nextUsers);
    setPermDrafts(nextPerms);
    if (!newShareOwnerId && (res.users ?? []).length > 0) {
      const nonAdmin =
        (res.users ?? []).find((u) => u.role !== "superadmin") ??
        res.users?.[0];
      if (nonAdmin) setNewShareOwnerId(nonAdmin.id);
    }

    const nextPkgs: Record<
      string,
      PackagePlanRecord & { featuresText: string }
    > = {};
    for (const p of res.packages ?? []) {
      nextPkgs[p.tier] = { ...p, featuresText: (p.features ?? []).join("\n") };
    }
    setPkgDrafts(nextPkgs);

    const nextShares: typeof shareDrafts = {};
    for (const s of res.shares ?? []) {
      nextShares[s.id] = {
        status: s.status,
        accessLevel: s.accessLevel,
        canEditBills: s.canEditBills,
        canManageAppliances: s.canManageAppliances,
        canExportReports: s.canExportReports,
      };
    }
    setShareDrafts(nextShares);
    setLoading(false);
  }, [isSuperadmin]);

  React.useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  if (!isSuperadmin) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-8 w-8 text-amber-500" />}
        title="Superadmin Access Required"
        description="This area is restricted to authorized UtilitySense platform administrators."
        action={
          <Button asChild variant="outline">
            <Link href="/dashboard">Return to Dashboard</Link>
          </Button>
        }
      />
    );
  }

  const m = overview?.metrics;
  const telemetry = overview?.appTelemetry ?? {};
  const users = overview?.users ?? [];
  const upgradeRequests = overview?.upgradeRequests ?? [];
  const inquiries = overview?.inquiries ?? [];
  const packages = overview?.packages ?? [];
  const shares = overview?.shares ?? [];

  const totalUsersSafe = Math.max(1, m?.totalUsers ?? 1);
  const freePct = Math.round(((m?.freeUsers ?? 0) / totalUsersSafe) * 100);
  const paidPct = Math.round(((m?.paidCustomers ?? 0) / totalUsersSafe) * 100);

  const filteredUpgrades = upgradeRequests.filter((r) =>
    upgradeFilter === "all" ? true : r.status === upgradeFilter,
  );

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      u.email.toLowerCase().includes(q) ||
      u.displayName.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (userFilter === "paid") return u.planTier !== "free";
    if (userFilter === "free") return u.planTier === "free";
    if (userFilter === "suspended") return u.approvalStatus === "suspended";
    if (userFilter === "superadmin") return u.role === "superadmin";
    return true;
  });

  const filteredInquiries = inquiries.filter((inq) => {
    if (inquiryFilter === "all") return true;
    if (inquiryFilter === "open")
      return inq.status === "new" || inq.status === "in_review";
    return inq.status === inquiryFilter;
  });

  const handleUpgradeDecision = async (
    reqItem: PlanUpgradeRequestRecord,
    decision: "approved" | "rejected",
  ) => {
    setBusyId(reqItem.id);
    try {
      const res = await adminReviewRequest({
        kind: "upgrade",
        requestId: reqItem.id,
        decision,
        adminNotes: upgradeNotes[reqItem.id] ?? "",
      });
      if (!res.ok) {
        notify(
          "Action failed",
          res.error ?? "Could not update request.",
          "error",
        );
        return;
      }
      notify(
        decision === "approved" ? "Plan activated" : "Request rejected",
        decision === "approved"
          ? `${reqItem.userEmail ?? reqItem.userId} upgraded to ${tierLabel(reqItem.requestedTier, packages)}.`
          : `Request from ${reqItem.userEmail ?? reqItem.userId} marked rejected.`,
      );
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveUser = async (u: AdminUserRecord) => {
    const draft = userDrafts[u.id];
    if (!draft) return;
    setBusyId(u.id);
    try {
      const res = await adminUpdateUser({
        userId: u.id,
        role: draft.role,
        planTier: draft.planTier,
        approvalStatus: draft.approvalStatus,
      });
      if (!res.ok) {
        notify(
          "Update blocked",
          res.error ?? "Failed to update account.",
          "error",
        );
        return;
      }
      notify(
        "User updated",
        `${u.email} saved (${tierLabel(draft.planTier, packages)} · ${draft.approvalStatus}).`,
      );
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleManualVerifyEmail = async (u: AdminUserRecord) => {
    setBusyId(`verify_${u.id}`);
    try {
      const res = await adminUpdateUser({ userId: u.id, emailVerified: true });
      if (!res.ok) {
        notify(
          "Verification update failed",
          res.error ?? "Could not verify account.",
          "error",
        );
        return;
      }
      notify("Email verified", `${u.email} marked as verified.`);
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePermissions = async (u: AdminUserRecord) => {
    setBusyId(`perm_${u.id}`);
    try {
      const res = await adminUpdateUserPermissions(
        u.id,
        permDrafts[u.id] ?? {},
      );
      if (!res.ok) {
        notify(
          "Update failed",
          res.error ?? "Could not save permissions.",
          "error",
        );
        return;
      }
      notify(
        "Permissions updated",
        `Saved custom capability overrides for ${u.email}.`,
      );
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShareOwnerId || !newShareEmail.trim()) return;
    setBusyId("create_share");
    try {
      const res = await adminManageShare({
        kind: "create_share",
        ownerUserId: newShareOwnerId,
        sharedWithEmail: newShareEmail.trim(),
        householdName: newShareHousehold.trim() || "Shared Household",
        accessLevel: newShareLevel,
        canEditBills: newShareLevel !== "viewer",
        canManageAppliances: newShareLevel !== "viewer",
        canExportReports: true,
      });
      if (!res.ok) {
        notify(
          "Share grant failed",
          res.error ?? "Unable to create share.",
          "error",
        );
        return;
      }
      setNewShareEmail("");
      notify(
        "Sharing granted",
        `Household sharing access activated for ${newShareEmail.trim()}.`,
      );
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateShare = async (s: HouseholdShareRecord) => {
    const d = shareDrafts[s.id];
    if (!d) return;
    setBusyId(`shr_${s.id}`);
    try {
      const res = await adminManageShare({
        kind: "update_share",
        shareId: s.id,
        ...d,
      });
      if (!res.ok) {
        notify(
          "Update failed",
          res.error ?? "Could not update share.",
          "error",
        );
        return;
      }
      notify(
        "Share updated",
        `${s.sharedWithEmail} (${d.accessLevel} · ${d.status}).`,
      );
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteShare = async (shareId: string) => {
    setBusyId(`del_${shareId}`);
    try {
      const res = await adminManageShare({ kind: "delete_share", shareId });
      if (!res.ok) {
        notify(
          "Delete failed",
          res.error ?? "Could not remove share.",
          "error",
        );
        return;
      }
      notify("Share removed", "Collaborator access revoked permanently.");
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePackage = async (tier: string) => {
    const d = pkgDrafts[tier];
    if (!d) return;
    setBusyId(`pkg_${tier}`);
    try {
      const res = await adminSavePackage({
        tier,
        name: d.name,
        tagline: d.tagline,
        monthlyPriceLkr: Number(d.monthlyPriceLkr) || 0,
        annualPriceLkr: Number(d.annualPriceLkr) || 0,
        monthlyPriceUsd: Number(d.monthlyPriceUsd) || 0,
        annualPriceUsd: Number(d.annualPriceUsd) || 0,
        maxRealHouseholds:
          d.maxRealHouseholds === null || Number(d.maxRealHouseholds) < 0
            ? null
            : Number(d.maxRealHouseholds),
        maxSharedMembers: Math.max(1, Number(d.maxSharedMembers) || 1),
        features: d.featuresText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean),
        highlighted: d.highlighted,
        isActive: d.isActive,
        sortOrder: Number(d.sortOrder) || 1,
      });
      if (!res.ok) {
        notify(
          "Package save failed",
          res.error ?? "Could not save package.",
          "error",
        );
        return;
      }
      notify("Package saved", `${d.name} updated live on /pricing.`);
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateCustomPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = newPkgTier
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_");
    if (!slug || !newPkgName.trim()) {
      notify(
        "Missing fields",
        "Enter a package slug and display name.",
        "error",
      );
      return;
    }
    setBusyId("create_pkg");
    try {
      const res = await adminSavePackage({
        tier: slug,
        name: newPkgName.trim(),
        tagline: newPkgTagline.trim() || "Custom enterprise utility package.",
        monthlyPriceLkr: Number(newPkgMonthlyLkr) || 0,
        annualPriceLkr: Number(newPkgAnnualLkr) || 0,
        monthlyPriceUsd: Number(
          ((Number(newPkgMonthlyLkr) || 0) / 300).toFixed(2),
        ),
        annualPriceUsd: Number(
          ((Number(newPkgAnnualLkr) || 0) / 300).toFixed(2),
        ),
        maxRealHouseholds:
          Number(newPkgMaxHomes) < 0
            ? null
            : Math.max(1, Number(newPkgMaxHomes) || 1),
        maxSharedMembers: Math.max(1, Number(newPkgMaxMembers) || 5),
        features: newPkgFeatures
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean),
        highlighted: false,
        isActive: true,
        sortOrder: packages.length + 1,
      });
      if (!res.ok) {
        notify(
          "Create failed",
          res.error ?? "Unable to create package.",
          "error",
        );
        return;
      }
      setShowNewPkg(false);
      setNewPkgTier("");
      setNewPkgName("");
      setNewPkgTagline("");
      notify(
        "Package created",
        `${newPkgName.trim()} is now live on /pricing.`,
      );
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePackage = async (tier: string) => {
    setBusyId(`delpkg_${tier}`);
    try {
      const res = await adminDeletePackage(tier);
      if (!res.ok) {
        notify(
          "Cannot delete",
          res.error ?? "Failed to remove package.",
          "error",
        );
        return;
      }
      notify("Package removed", `Custom package "${tier}" deleted.`);
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveInquiry = async (inq: AdminInquiryRecord) => {
    const draft = inquiryDrafts[inq.id];
    if (!draft) return;
    setBusyId(inq.id);
    try {
      const res = await adminReviewRequest({
        kind: "inquiry",
        inquiryId: inq.id,
        status: draft.status,
        adminNotes: draft.adminNotes,
      });
      if (!res.ok) {
        notify(
          "Update failed",
          res.error ?? "Could not update inquiry.",
          "error",
        );
        return;
      }
      notify(
        "Inquiry updated",
        `${inq.name}'s request marked as ${draft.status}.`,
      );
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 overflow-x-clip">
      <PageHeader
        title="Superadmin Console"
        subtitle="Platform users, paid customers, plan approvals, permission sharing, customizable packages & requests."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadOverview()}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh Live Data
          </Button>
        }
      />

      {errorMsg && (
        <div className="rounded-xl border border-red-300 bg-red-50/70 dark:bg-red-950/30 p-3 text-xs sm:text-sm text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Top Application Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <StatCard
          title="Signed-Up Users"
          value={String(m?.totalUsers ?? 0)}
          subvalue={`+${m?.newUsersLast7d ?? 0} in 7d · +${m?.newUsersLast30d ?? 0} in 30d`}
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          title="Active Sessions"
          value={String(m?.activeSessions ?? 0)}
          subvalue={`${m?.superadminCount ?? 0} admin · ${m?.suspendedUsers ?? 0} suspended`}
          icon={<Activity className="h-5 w-5" />}
        />
        <StatCard
          tone="emerald"
          title="Paid Customers"
          value={String(m?.paidCustomers ?? 0)}
          subvalue={`${m?.proUsers ?? 0} Pro · ${m?.familyProUsers ?? 0} Family Pro`}
          icon={<Crown className="h-5 w-5" />}
        />
        <StatCard
          tone="emerald"
          title="Est. Monthly Plan Value"
          value={`Rs. ${(m?.estimatedMrrLkr ?? 0).toLocaleString("en-US")}`}
          subvalue={`$${(m?.estimatedMrrUsd ?? 0).toFixed(2)} USD equiv. / mo`}
          icon={<ShieldCheck className="h-5 w-5" />}
        />
        <StatCard
          tone={
            (m?.pendingUpgradeRequests ?? 0) + (m?.openInquiries ?? 0) > 0
              ? "danger"
              : "neutral"
          }
          title="Pending Queue"
          value={String(
            (m?.pendingUpgradeRequests ?? 0) + (m?.openInquiries ?? 0),
          )}
          subvalue={`${m?.pendingUpgradeRequests ?? 0} upgrades · ${m?.openInquiries ?? 0} inquiries`}
          icon={<Clock className="h-5 w-5" />}
        />
        <StatCard
          title="Synced & Shared"
          value={`${telemetry.syncBundles ?? 0} / ${m?.activeSharesCount ?? 0}`}
          subvalue={`${telemetry.households ?? 0} homes · ${telemetry.bills ?? 0} bills`}
          icon={<Database className="h-5 w-5" />}
        />
      </div>

      {/* Main Superadmin Workbench Tabs */}
      <Tabs value={tab} onValueChange={handleTabChange}>
        <TabsList className="flex flex-wrap h-auto w-full justify-start gap-1 p-1">
          <TabsTrigger value="overview">Overview &amp; Process</TabsTrigger>
          <TabsTrigger value="approvals">
            Approvals ({m?.pendingUpgradeRequests ?? 0})
          </TabsTrigger>
          <TabsTrigger value="users">All Users ({users.length})</TabsTrigger>
          <TabsTrigger value="permissions">
            Permissions &amp; Sharing ({shares.length})
          </TabsTrigger>
          <TabsTrigger value="packages">
            Packages ({packages.length})
          </TabsTrigger>
          <TabsTrigger value="inquiries">
            Requests ({inquiries.length})
          </TabsTrigger>
        </TabsList>

        {/* Tab 0: Overview & Application Process */}
        <TabsContent value="overview" className="space-y-4 pt-2">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  Plan Conversion &amp; User Funnel
                </CardTitle>
                <CardDescription>
                  Live distribution across Free, Pending Approval, and Paid
                  Subscriber tiers
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs sm:text-sm">
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Free Tier Users
                    </span>
                    <span className="font-semibold tabular-nums">
                      {m?.freeUsers ?? 0} ({freePct}%)
                    </span>
                  </div>
                  <Progress value={freePct} indicatorClassName="bg-slate-500" />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Active Paid Customers
                    </span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {m?.paidCustomers ?? 0} ({paidPct}%)
                    </span>
                  </div>
                  <Progress
                    value={paidPct}
                    indicatorClassName="bg-emerald-600"
                  />
                </div>
                <div className="flex flex-wrap gap-2 pt-1 text-xs">
                  <Badge variant="outline">
                    Pro Subscribers: {m?.proUsers ?? 0}
                  </Badge>
                  <Badge variant="success">
                    Family Pro: {m?.familyProUsers ?? 0}
                  </Badge>
                  <Badge variant="warning">
                    Pending Plan Requests: {m?.pendingUpgradeRequests ?? 0}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-2 pt-2 border-t">
                  <Button
                    size="sm"
                    onClick={() => handleTabChange("approvals")}
                  >
                    Review Approvals ({m?.pendingUpgradeRequests ?? 0})
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleTabChange("packages")}
                  >
                    Customize Packages
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleTabChange("permissions")}
                  >
                    Manage Permissions &amp; Sharing
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  Neon Database Process Telemetry
                </CardTitle>
                <CardDescription>
                  Aggregate records synced across all active UtilitySense
                  households
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  {[
                    ["Sync Bundles", telemetry.syncBundles ?? 0],
                    ["Households", telemetry.households ?? 0],
                    ["Bills Logged", telemetry.bills ?? 0],
                    ["Payments", telemetry.payments ?? 0],
                    ["Appliances", telemetry.appliances ?? 0],
                    ["Water Activities", telemetry.waterActivities ?? 0],
                    ["Meter Readings", telemetry.meterReadings ?? 0],
                    ["Active Shares", m?.activeSharesCount ?? 0],
                    ["Leak Tests", telemetry.leakTests ?? 0],
                  ].map(([label, cnt]) => (
                    <div
                      key={String(label)}
                      className="rounded-xl border bg-muted/30 p-2.5"
                    >
                      <p className="text-[11px] text-muted-foreground">
                        {label}
                      </p>
                      <p className="text-base font-bold tabular-nums mt-0.5">
                        {cnt}
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 1: Plan Upgrade Approval Queue */}
        <TabsContent value="approvals" className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs sm:text-sm text-muted-foreground">
              Approve or reject plan upgrade requests. Approving activates the
              customer&apos;s plan immediately.
            </p>
            <SelectNative
              aria-label="Filter upgrade requests"
              className="w-auto min-w-[150px] text-xs"
              value={upgradeFilter}
              onChange={(e) =>
                setUpgradeFilter(e.target.value as typeof upgradeFilter)
              }
            >
              <option value="pending">Pending Only</option>
              <option value="all">All Requests</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </SelectNative>
          </div>

          {filteredUpgrades.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-center text-sm text-muted-foreground">
                No upgrade requests matching filter &quot;{upgradeFilter}&quot;.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredUpgrades.map((reqItem) => (
                <Card key={reqItem.id}>
                  <CardContent className="p-4 space-y-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-sm">
                          {reqItem.userName ?? "Account"} (
                          {reqItem.userEmail ?? reqItem.userId})
                        </p>
                        <RequestStatusBadge status={reqItem.status} />
                        <Badge variant="electricity" className="text-[10px]">
                          Requests {tierLabel(reqItem.requestedTier, packages)}{" "}
                          ({reqItem.billingCycle})
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Current tier:{" "}
                        <strong>
                          {tierLabel(reqItem.currentTier ?? "free", packages)}
                        </strong>{" "}
                        · Submitted {fmtDateTime(reqItem.createdAt)}
                      </p>
                      {reqItem.paymentReference && (
                        <p className="text-xs">
                          Payment Ref:{" "}
                          <code className="rounded bg-muted px-1.5 py-0.5">
                            {reqItem.paymentReference}
                          </code>
                        </p>
                      )}
                      {reqItem.notes && (
                        <p className="text-xs text-muted-foreground rounded-lg bg-muted/40 p-2">
                          {reqItem.notes}
                        </p>
                      )}
                      {reqItem.reviewedBy && (
                        <p className="text-[11px] text-muted-foreground">
                          Reviewed by {reqItem.reviewedBy} on{" "}
                          {fmtDateTime(reqItem.reviewedAt)}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t">
                      <Input
                        aria-label={`Admin review note for ${reqItem.userEmail ?? reqItem.id}`}
                        placeholder="Optional admin approval or rejection note..."
                        value={
                          upgradeNotes[reqItem.id] ?? reqItem.adminNotes ?? ""
                        }
                        onChange={(e) =>
                          setUpgradeNotes((prev) => ({
                            ...prev,
                            [reqItem.id]: e.target.value,
                          }))
                        }
                        className="flex-1 text-xs"
                      />
                      {reqItem.status === "pending" && (
                        <div className="flex flex-wrap gap-2 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            disabled={busyId === reqItem.id}
                            onClick={() =>
                              void handleUpgradeDecision(reqItem, "approved")
                            }
                          >
                            <CheckCircle2 className="h-4 w-4" /> Approve &amp;
                            Activate
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyId === reqItem.id}
                            onClick={() =>
                              void handleUpgradeDecision(reqItem, "rejected")
                            }
                          >
                            <XCircle className="h-4 w-4 text-destructive" />{" "}
                            Reject
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Tab 2: All Users & Role/Plan Governance */}
        <TabsContent value="users" className="space-y-3 pt-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
              <Input
                aria-label="Search users"
                placeholder="Search by email or display name..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <SelectNative
              aria-label="Filter users"
              className="sm:w-48"
              value={userFilter}
              onChange={(e) =>
                setUserFilter(e.target.value as typeof userFilter)
              }
            >
              <option value="all">All Users ({users.length})</option>
              <option value="paid">Paid Customers</option>
              <option value="free">Free Tier</option>
              <option value="suspended">Suspended</option>
              <option value="superadmin">Superadmins</option>
            </SelectNative>
          </div>

          <div className="space-y-2.5">
            {filteredUsers.map((u) => {
              const draft = userDrafts[u.id] ?? {
                role: u.role,
                planTier: u.planTier,
                approvalStatus: u.approvalStatus,
              };
              const isSelf = u.id === authSession?.userId;
              const isDirty =
                draft.role !== u.role ||
                draft.planTier !== u.planTier ||
                draft.approvalStatus !== u.approvalStatus;

              return (
                <Card key={u.id}>
                  <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-sm truncate">
                          {u.displayName}
                        </p>
                        {u.role === "superadmin" && (
                          <Badge className="bg-violet-600 text-white text-[10px]">
                            superadmin
                          </Badge>
                        )}
                        <Badge
                          variant={u.planTier === "free" ? "muted" : "success"}
                          className="text-[10px]"
                        >
                          {tierLabel(u.planTier, packages)}
                        </Badge>
                        <RequestStatusBadge status={u.approvalStatus} />
                        <Badge
                          variant={
                            u.emailVerified === false ? "warning" : "muted"
                          }
                          className="text-[10px]"
                        >
                          {u.emailVerified === false
                            ? "Unverified Email"
                            : "Email Verified"}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground break-all">
                        {u.email}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Sessions: <strong>{u.activeSessionCount}</strong> · Last
                        login: {fmtDateTime(u.lastLoginAt)} · Last synced:{" "}
                        {fmtDateTime(u.lastSyncedAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <SelectNative
                        aria-label={`Plan tier for ${u.email}`}
                        className="w-36 h-9 text-xs"
                        value={draft.planTier}
                        onChange={(e) =>
                          setUserDrafts((prev) => ({
                            ...prev,
                            [u.id]: {
                              ...draft,
                              planTier: e.target.value as PlanTier,
                            },
                          }))
                        }
                      >
                        {packages.length > 0 ? (
                          packages.map((pkg) => (
                            <option key={pkg.tier} value={pkg.tier}>
                              {pkg.name}
                            </option>
                          ))
                        ) : (
                          <>
                            <option value="free">Free</option>
                            <option value="pro">UtilitySense Pro</option>
                            <option value="family_pro">
                              Family &amp; Property Pro
                            </option>
                          </>
                        )}
                      </SelectNative>

                      <SelectNative
                        aria-label={`Account role for ${u.email}`}
                        className="w-32 h-9 text-xs"
                        value={draft.role}
                        disabled={isSelf}
                        onChange={(e) =>
                          setUserDrafts((prev) => ({
                            ...prev,
                            [u.id]: {
                              ...draft,
                              role: e.target.value as AdminUserRecord["role"],
                            },
                          }))
                        }
                      >
                        <option value="user">User</option>
                        <option value="superadmin">Superadmin</option>
                      </SelectNative>

                      <SelectNative
                        aria-label={`Approval status for ${u.email}`}
                        className="w-32 h-9 text-xs"
                        value={draft.approvalStatus}
                        disabled={isSelf}
                        onChange={(e) =>
                          setUserDrafts((prev) => ({
                            ...prev,
                            [u.id]: {
                              ...draft,
                              approvalStatus: e.target
                                .value as AdminUserRecord["approvalStatus"],
                            },
                          }))
                        }
                      >
                        <option value="approved">Approved</option>
                        <option value="pending">Pending</option>
                        <option value="suspended">Suspended</option>
                      </SelectNative>

                      <Button
                        type="button"
                        size="sm"
                        variant={isDirty ? "default" : "outline"}
                        disabled={!isDirty || busyId === u.id}
                        onClick={() => void handleSaveUser(u)}
                      >
                        <Save className="h-3.5 w-3.5" /> Apply
                      </Button>

                      {u.emailVerified === false && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === `verify_${u.id}`}
                          onClick={() => void handleManualVerifyEmail(u)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Verify Email
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* Tab 3: Permissions & Sharing */}
        <TabsContent value="permissions" className="space-y-5 pt-2">
          {/* Household Sharing Access Manager */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Share2 className="h-4 w-4 text-emerald-600" />
                Household Access &amp; Collaborator Sharing Grants
              </CardTitle>
              <CardDescription>
                Grant, edit, or revoke multi-member and landlord household
                sharing permissions across accounts.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={handleCreateShare}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end rounded-xl border bg-muted/30 p-3"
              >
                <div className="space-y-1">
                  <Label htmlFor="share-owner">Owner Account</Label>
                  <SelectNative
                    id="share-owner"
                    value={newShareOwnerId}
                    onChange={(e) => setNewShareOwnerId(e.target.value)}
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.email}
                      </option>
                    ))}
                  </SelectNative>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="share-target-email">Share With Email</Label>
                  <Input
                    id="share-target-email"
                    type="email"
                    placeholder="collaborator@example.com"
                    value={newShareEmail}
                    onChange={(e) => setNewShareEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="share-hh-name">Household Label</Label>
                  <Input
                    id="share-hh-name"
                    value={newShareHousehold}
                    onChange={(e) => setNewShareHousehold(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="share-level">Access Level</Label>
                  <SelectNative
                    id="share-level"
                    value={newShareLevel}
                    onChange={(e) =>
                      setNewShareLevel(e.target.value as typeof newShareLevel)
                    }
                  >
                    <option value="viewer">Viewer (Read + Reports)</option>
                    <option value="editor">Editor (Bills &amp; Meters)</option>
                    <option value="manager">Manager (Full Control)</option>
                  </SelectNative>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={busyId === "create_share"}
                >
                  <Plus className="h-4 w-4" /> Grant Share Access
                </Button>
              </form>

              {shares.length === 0 ? (
                <p className="text-xs sm:text-sm text-muted-foreground text-center py-4">
                  No household sharing grants configured yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {shares.map((s) => {
                    const draft = shareDrafts[s.id] ?? {
                      status: s.status,
                      accessLevel: s.accessLevel,
                      canEditBills: s.canEditBills,
                      canManageAppliances: s.canManageAppliances,
                      canExportReports: s.canExportReports,
                    };
                    return (
                      <div
                        key={s.id}
                        className="rounded-xl border p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm">
                              {s.householdName}
                            </span>
                            <RequestStatusBadge status={s.status} />
                            <Badge
                              variant="outline"
                              className="capitalize text-[10px]"
                            >
                              {s.accessLevel}
                            </Badge>
                          </div>
                          <p className="text-muted-foreground">
                            Owner:{" "}
                            <strong>{s.ownerEmail ?? s.ownerUserId}</strong>{" "}
                            Shared with: <strong>{s.sharedWithEmail}</strong>
                          </p>
                          <div className="flex flex-wrap gap-3 pt-1">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={draft.canEditBills}
                                onChange={(e) =>
                                  setShareDrafts((prev) => ({
                                    ...prev,
                                    [s.id]: {
                                      ...draft,
                                      canEditBills: e.target.checked,
                                    },
                                  }))
                                }
                              />
                              <span>Edit Bills</span>
                            </label>
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={draft.canManageAppliances}
                                onChange={(e) =>
                                  setShareDrafts((prev) => ({
                                    ...prev,
                                    [s.id]: {
                                      ...draft,
                                      canManageAppliances: e.target.checked,
                                    },
                                  }))
                                }
                              />
                              <span>Manage Appliances</span>
                            </label>
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={draft.canExportReports}
                                onChange={(e) =>
                                  setShareDrafts((prev) => ({
                                    ...prev,
                                    [s.id]: {
                                      ...draft,
                                      canExportReports: e.target.checked,
                                    },
                                  }))
                                }
                              />
                              <span>Export Reports</span>
                            </label>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <SelectNative
                            aria-label={`Access level for share ${s.id}`}
                            className="w-28 h-8 text-xs"
                            value={draft.accessLevel}
                            onChange={(e) =>
                              setShareDrafts((prev) => ({
                                ...prev,
                                [s.id]: {
                                  ...draft,
                                  accessLevel: e.target
                                    .value as HouseholdShareRecord["accessLevel"],
                                },
                              }))
                            }
                          >
                            <option value="viewer">Viewer</option>
                            <option value="editor">Editor</option>
                            <option value="manager">Manager</option>
                          </SelectNative>
                          <SelectNative
                            aria-label={`Status for share ${s.id}`}
                            className="w-28 h-8 text-xs"
                            value={draft.status}
                            onChange={(e) =>
                              setShareDrafts((prev) => ({
                                ...prev,
                                [s.id]: {
                                  ...draft,
                                  status: e.target
                                    .value as HouseholdShareRecord["status"],
                                },
                              }))
                            }
                          >
                            <option value="active">Active</option>
                            <option value="pending">Pending</option>
                            <option value="revoked">Revoked</option>
                          </SelectNative>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyId === `shr_${s.id}`}
                            onClick={() => void handleUpdateShare(s)}
                          >
                            <Save className="h-3.5 w-3.5" /> Save
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label="Delete share grant"
                            disabled={busyId === `del_${s.id}`}
                            onClick={() => void handleDeleteShare(s.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Per-User Feature Permission Overrides */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-violet-600" />
                Per-User Capability &amp; Permission Overrides
              </CardTitle>
              <CardDescription>
                Grant special feature permissions directly to specific accounts
                regardless of their base package tier.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {users.map((u) => {
                const perms = permDrafts[u.id] ?? {};
                const toggles: Array<{
                  key: keyof UserPermissionOverrides;
                  label: string;
                }> = [
                  { key: "unlimitedHouseholds", label: "Unlimited Homes" },
                  { key: "cloudSync", label: "Cloud Sync" },
                  { key: "sharedMembers", label: "Household Sharing" },
                  { key: "landlordSplitReports", label: "Split Reports" },
                  { key: "multiYearAnalytics", label: "Multi-Year Analytics" },
                ];
                return (
                  <div
                    key={u.id}
                    className="rounded-xl border p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm">{u.displayName}</p>
                      <p className="text-muted-foreground">
                        {u.email} · Base Plan:{" "}
                        <strong>{tierLabel(u.planTier, packages)}</strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      {toggles.map((item) => (
                        <label
                          key={item.key}
                          className="inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Switch
                            checked={Boolean(perms[item.key])}
                            onCheckedChange={(checked) =>
                              setPermDrafts((prev) => ({
                                ...prev,
                                [u.id]: {
                                  ...(prev[u.id] ?? {}),
                                  [item.key]: checked,
                                },
                              }))
                            }
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === `perm_${u.id}`}
                        onClick={() => void handleSavePermissions(u)}
                      >
                        <Save className="h-3.5 w-3.5" /> Save Permissions
                      </Button>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 4: Customizable Packages & Pricing */}
        <TabsContent value="packages" className="space-y-4 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs sm:text-sm text-muted-foreground">
              Customize subscription package names, LKR/USD pricing, household
              &amp; collaborator quotas, and feature bullets live on{" "}
              <code>/pricing</code>.
            </p>
            <Button
              type="button"
              size="sm"
              onClick={() => setShowNewPkg(!showNewPkg)}
            >
              <Plus className="h-4 w-4" />{" "}
              {showNewPkg ? "Close New Package" : "New Custom Package"}
            </Button>
          </div>

          {showNewPkg && (
            <Card className="border-violet-400/50">
              <CardHeader>
                <CardTitle className="text-base">
                  Create Custom Package Tier
                </CardTitle>
                <CardDescription>
                  Adds a new live selectable package onto /pricing and the user
                  tier list.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleCreateCustomPackage}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
                >
                  <div className="space-y-1">
                    <Label htmlFor="new-pkg-tier">Tier Slug *</Label>
                    <Input
                      id="new-pkg-tier"
                      placeholder="e.g., commercial_pro"
                      value={newPkgTier}
                      onChange={(e) => setNewPkgTier(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="new-pkg-name">Display Name *</Label>
                    <Input
                      id="new-pkg-name"
                      placeholder="e.g., Estate & Commercial"
                      value={newPkgName}
                      onChange={(e) => setNewPkgName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="new-pkg-tagline">Tagline</Label>
                    <Input
                      id="new-pkg-tagline"
                      placeholder="Short value proposition shown on Pricing card"
                      value={newPkgTagline}
                      onChange={(e) => setNewPkgTagline(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="new-pkg-mlkr">Monthly Price (LKR)</Label>
                    <Input
                      id="new-pkg-mlkr"
                      type="number"
                      value={newPkgMonthlyLkr}
                      onChange={(e) => setNewPkgMonthlyLkr(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="new-pkg-alkr">Annual Price (LKR)</Label>
                    <Input
                      id="new-pkg-alkr"
                      type="number"
                      value={newPkgAnnualLkr}
                      onChange={(e) => setNewPkgAnnualLkr(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="new-pkg-homes">
                      Max Homes (-1 = Unlimited)
                    </Label>
                    <Input
                      id="new-pkg-homes"
                      type="number"
                      value={newPkgMaxHomes}
                      onChange={(e) => setNewPkgMaxHomes(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="new-pkg-members">Max Collaborators</Label>
                    <Input
                      id="new-pkg-members"
                      type="number"
                      value={newPkgMaxMembers}
                      onChange={(e) => setNewPkgMaxMembers(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2 lg:col-span-4">
                    <Label htmlFor="new-pkg-feats">
                      Included Features (one per line)
                    </Label>
                    <Textarea
                      id="new-pkg-feats"
                      rows={3}
                      value={newPkgFeatures}
                      onChange={(e) => setNewPkgFeatures(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
                    <Button type="submit" disabled={busyId === "create_pkg"}>
                      <Plus className="h-4 w-4" /> Create Live Package
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {packages.map((pkg) => {
              const d = pkgDrafts[pkg.tier] ?? {
                ...pkg,
                featuresText: pkg.features.join("\n"),
              };
              const isBaseTier =
                pkg.tier === "free" ||
                pkg.tier === "pro" ||
                pkg.tier === "family_pro";

              return (
                <Card
                  key={pkg.tier}
                  className={d.highlighted ? "border-emerald-500" : undefined}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Package className="h-4 w-4 text-emerald-600 shrink-0" />
                        <CardTitle className="text-base truncate">
                          {pkg.tier}
                        </CardTitle>
                      </div>
                      <Badge
                        variant={d.isActive ? "success" : "muted"}
                        className="text-[10px]"
                      >
                        {d.isActive ? "Active" : "Hidden"}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <div className="space-y-1">
                      <Label htmlFor={`pkg-name-${pkg.tier}`}>
                        Display Name
                      </Label>
                      <Input
                        id={`pkg-name-${pkg.tier}`}
                        value={d.name}
                        onChange={(e) =>
                          setPkgDrafts((prev) => ({
                            ...prev,
                            [pkg.tier]: { ...d, name: e.target.value },
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`pkg-tag-${pkg.tier}`}>Tagline</Label>
                      <Input
                        id={`pkg-tag-${pkg.tier}`}
                        value={d.tagline}
                        onChange={(e) =>
                          setPkgDrafts((prev) => ({
                            ...prev,
                            [pkg.tier]: { ...d, tagline: e.target.value },
                          }))
                        }
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label htmlFor={`pkg-mlkr-${pkg.tier}`}>
                          Monthly (LKR)
                        </Label>
                        <Input
                          id={`pkg-mlkr-${pkg.tier}`}
                          type="number"
                          value={d.monthlyPriceLkr}
                          onChange={(e) =>
                            setPkgDrafts((prev) => ({
                              ...prev,
                              [pkg.tier]: {
                                ...d,
                                monthlyPriceLkr: Number(e.target.value),
                              },
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`pkg-alkr-${pkg.tier}`}>
                          Annual (LKR)
                        </Label>
                        <Input
                          id={`pkg-alkr-${pkg.tier}`}
                          type="number"
                          value={d.annualPriceLkr}
                          onChange={(e) =>
                            setPkgDrafts((prev) => ({
                              ...prev,
                              [pkg.tier]: {
                                ...d,
                                annualPriceLkr: Number(e.target.value),
                              },
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`pkg-musd-${pkg.tier}`}>
                          Monthly (USD)
                        </Label>
                        <Input
                          id={`pkg-musd-${pkg.tier}`}
                          type="number"
                          step="0.01"
                          value={d.monthlyPriceUsd}
                          onChange={(e) =>
                            setPkgDrafts((prev) => ({
                              ...prev,
                              [pkg.tier]: {
                                ...d,
                                monthlyPriceUsd: Number(e.target.value),
                              },
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`pkg-ausd-${pkg.tier}`}>
                          Annual (USD)
                        </Label>
                        <Input
                          id={`pkg-ausd-${pkg.tier}`}
                          type="number"
                          step="0.01"
                          value={d.annualPriceUsd}
                          onChange={(e) =>
                            setPkgDrafts((prev) => ({
                              ...prev,
                              [pkg.tier]: {
                                ...d,
                                annualPriceUsd: Number(e.target.value),
                              },
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`pkg-homes-${pkg.tier}`}>
                          Max Homes (-1=Unlim)
                        </Label>
                        <Input
                          id={`pkg-homes-${pkg.tier}`}
                          type="number"
                          value={d.maxRealHouseholds ?? -1}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setPkgDrafts((prev) => ({
                              ...prev,
                              [pkg.tier]: {
                                ...d,
                                maxRealHouseholds: val < 0 ? null : val,
                              },
                            }));
                          }}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`pkg-mem-${pkg.tier}`}>
                          Collaborator Seats
                        </Label>
                        <Input
                          id={`pkg-mem-${pkg.tier}`}
                          type="number"
                          value={d.maxSharedMembers}
                          onChange={(e) =>
                            setPkgDrafts((prev) => ({
                              ...prev,
                              [pkg.tier]: {
                                ...d,
                                maxSharedMembers: Number(e.target.value),
                              },
                            }))
                          }
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor={`pkg-feats-${pkg.tier}`}>
                        Features (one per line)
                      </Label>
                      <Textarea
                        id={`pkg-feats-${pkg.tier}`}
                        rows={4}
                        value={d.featuresText}
                        onChange={(e) =>
                          setPkgDrafts((prev) => ({
                            ...prev,
                            [pkg.tier]: { ...d, featuresText: e.target.value },
                          }))
                        }
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <Switch
                          checked={d.highlighted}
                          onCheckedChange={(checked) =>
                            setPkgDrafts((prev) => ({
                              ...prev,
                              [pkg.tier]: { ...d, highlighted: checked },
                            }))
                          }
                        />
                        <span>Popular Badge</span>
                      </label>
                      {pkg.tier !== "free" && (
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <Switch
                            checked={d.isActive}
                            onCheckedChange={(checked) =>
                              setPkgDrafts((prev) => ({
                                ...prev,
                                [pkg.tier]: { ...d, isActive: checked },
                              }))
                            }
                          />
                          <span>Active</span>
                        </label>
                      )}
                    </div>

                    <div className="flex flex-wrap justify-between gap-2 pt-2 border-t">
                      {!isBaseTier ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busyId === `delpkg_${pkg.tier}`}
                          onClick={() => void handleDeletePackage(pkg.tier)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />{" "}
                          Delete
                        </Button>
                      ) : (
                        <span className="text-[11px] text-muted-foreground self-center">
                          Built-in tier
                        </span>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId === `pkg_${pkg.tier}`}
                        onClick={() => void handleSavePackage(pkg.tier)}
                      >
                        <Save className="h-3.5 w-3.5" /> Save Package
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* Tab 5: Admin & Customer Requests / Inquiries */}
        <TabsContent value="inquiries" className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs sm:text-sm text-muted-foreground">
              Review landing page &amp; customer support requests, update
              status, and record resolution notes.
            </p>
            <SelectNative
              aria-label="Filter customer inquiries"
              className="w-auto min-w-[150px] text-xs"
              value={inquiryFilter}
              onChange={(e) =>
                setInquiryFilter(e.target.value as typeof inquiryFilter)
              }
            >
              <option value="open">Open (New / In Review)</option>
              <option value="all">All Requests</option>
              <option value="approved">Approved</option>
              <option value="resolved">Resolved</option>
              <option value="rejected">Rejected</option>
            </SelectNative>
          </div>

          {filteredInquiries.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-center text-sm text-muted-foreground">
                No customer inquiries matching &quot;{inquiryFilter}&quot;.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredInquiries.map((inq) => {
                const draft = inquiryDrafts[inq.id] ?? {
                  status: inq.status,
                  adminNotes: inq.adminNotes ?? "",
                };
                return (
                  <Card key={inq.id}>
                    <CardContent className="p-4 space-y-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <MessageSquare className="h-4 w-4 text-emerald-600" />
                          <p className="font-semibold text-sm">{inq.name}</p>
                          {inq.contact && (
                            <span className="text-xs text-muted-foreground">
                              ({inq.contact})
                            </span>
                          )}
                          <RequestStatusBadge status={inq.status} />
                          <Badge variant="outline" className="text-[10px]">
                            {inq.propertyType} · {inq.topic}
                          </Badge>
                        </div>
                        <p className="text-xs sm:text-sm rounded-xl bg-muted/40 p-2.5">
                          {inq.message}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Submitted {fmtDateTime(inq.createdAt)}
                          {inq.reviewedBy
                            ? ` · Reviewed by ${inq.reviewedBy}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t">
                        <SelectNative
                          aria-label={`Status for inquiry ${inq.id}`}
                          className="sm:w-40 h-9 text-xs"
                          value={draft.status}
                          onChange={(e) =>
                            setInquiryDrafts((prev) => ({
                              ...prev,
                              [inq.id]: {
                                ...draft,
                                status: e.target
                                  .value as AdminInquiryRecord["status"],
                              },
                            }))
                          }
                        >
                          <option value="new">New</option>
                          <option value="in_review">In Review</option>
                          <option value="approved">Approved</option>
                          <option value="resolved">Resolved</option>
                          <option value="rejected">Rejected</option>
                        </SelectNative>

                        <Input
                          aria-label={`Admin notes for inquiry ${inq.id}`}
                          placeholder="Internal response or approval notes..."
                          value={draft.adminNotes}
                          onChange={(e) =>
                            setInquiryDrafts((prev) => ({
                              ...prev,
                              [inq.id]: {
                                ...draft,
                                adminNotes: e.target.value,
                              },
                            }))
                          }
                          className="flex-1 text-xs"
                        />

                        <Button
                          type="button"
                          size="sm"
                          disabled={busyId === inq.id}
                          onClick={() => void handleSaveInquiry(inq)}
                        >
                          <Save className="h-3.5 w-3.5" /> Save Review
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
