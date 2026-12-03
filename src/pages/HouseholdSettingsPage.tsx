import React from "react";
import { Home, Plus, Save, UserPlus, Trash2, Crown } from "lucide-react";
import { db } from "@/database/db";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { canAddRealHousehold, useEntitlements } from "@/services/entitlements";
import { useAppStore } from "@/store/useAppStore";
import { PageHeader, EmptyState, notify } from "@/components/shared/CommonUI";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, SelectNative } from "@/components/ui/input";
import { Switch } from "@/components/ui/controls";
import { Badge } from "@/components/ui/badge";
import { HouseType } from "@/types/models";
import { nowIso } from "@/utils/dates";
import { generateId } from "@/utils/formatters";
import { useNavigate } from "react-router-dom";

export function HouseholdSettingsPage() {
  const navigate = useNavigate();
  const { setActiveHouseholdId } = useAppStore();
  const { household, households, members, accounts, tariffPlans } = useHouseholdData();
  const entitlements = useEntitlements();
  const householdSlotCheck = canAddRealHousehold(households, entitlements.tier);

  const [name, setName] = React.useState(household?.name ?? "");
  const [occupants, setOccupants] = React.useState(String(household?.occupantsCount ?? 1));
  const [roomCount, setRoomCount] = React.useState(String(household?.roomCount ?? 4));
  const [houseType, setHouseType] = React.useState<HouseType>(household?.houseType ?? "house");
  const [cycleDay, setCycleDay] = React.useState(String(household?.billingCycleStartDay ?? 1));

  const [newMemberName, setNewMemberName] = React.useState("");
  const [newMemberRole, setNewMemberRole] = React.useState<"adult" | "child" | "elder" | "guest">("adult");

  React.useEffect(() => {
    if (household) {
      setName(household.name);
      setOccupants(String(household.occupantsCount));
      setRoomCount(String(household.roomCount));
      setHouseType(household.houseType);
      setCycleDay(String(household.billingCycleStartDay));
    }
  }, [household?.id]);

  if (!household) {
    return (
      <EmptyState
        icon={<Home className="h-8 w-8" />}
        title="No household active"
        description="Create your first household via the onboarding wizard."
        action={<Button onClick={() => navigate("/onboarding")}>Add Household</Button>}
      />
    );
  }

  const handleSaveHousehold = async (e: React.FormEvent) => {
    e.preventDefault();
    const ts = nowIso();
    await db.households.update(household.id, {
      name: name.trim() || household.name,
      occupantsCount: Math.max(1, Number(occupants) || 1),
      roomCount: Math.max(1, Number(roomCount) || 1),
      houseType,
      billingCycleStartDay: Math.max(1, Math.min(28, Number(cycleDay) || 1)),
      updatedAt: ts
    });
    notify("Household updated");
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim()) return;
    const ts = nowIso();
    await db.householdMembers.put({
      id: generateId("mem"),
      householdId: household.id,
      name: newMemberName.trim(),
      role: newMemberRole,
      active: true,
      isDemo: household.isDemo,
      createdAt: ts,
      updatedAt: ts
    });
    setNewMemberName("");
    notify("Member added");
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <PageHeader
        title="Household Settings & Accounts"
        subtitle="Manage household details, members, utility accounts, tariff assignments, and multi-household switching."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">
              {Number.isFinite(householdSlotCheck.limit)
                ? `${householdSlotCheck.realCount} / ${householdSlotCheck.limit} Free Homes`
                : `${householdSlotCheck.realCount} Homes (Unlimited)`}
            </Badge>
            <Button
              size="sm"
              onClick={() => {
                if (!householdSlotCheck.allowed) {
                  notify(
                    "Free tier household limit reached",
                    "Free Local supports up to 2 real households (+ Demo). View Plans & Pro for unlimited properties.",
                    "info"
                  );
                  navigate("/pricing");
                  return;
                }
                navigate("/onboarding");
              }}
            >
              {!householdSlotCheck.allowed ? <Crown className="h-4 w-4 text-amber-400" /> : <Plus className="h-4 w-4" />}
              Add Another Household
            </Button>
          </div>
        }
      />

      {households.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Switch Active Household</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {households.map((hh) => (
              <Button
                key={hh.id}
                size="sm"
                variant={hh.id === household.id ? "default" : "outline"}
                onClick={() => setActiveHouseholdId(hh.id)}
              >
                {hh.name} {hh.isDemo ? "(Demo)" : ""}
              </Button>
            ))}
          </CardContent>
        </Card>
      )}

      <form onSubmit={handleSaveHousehold}>
        <Card>
          <CardHeader>
            <CardTitle>Household Profile</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="hs-name">Household Name</Label>
              <Input id="hs-name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hs-occ">Occupants</Label>
              <Input id="hs-occ" type="number" min="1" value={occupants} onChange={(e) => setOccupants(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hs-rooms">Rooms</Label>
              <Input id="hs-rooms" type="number" min="1" value={roomCount} onChange={(e) => setRoomCount(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hs-type">Property Type</Label>
              <SelectNative id="hs-type" value={houseType} onChange={(e) => setHouseType(e.target.value as HouseType)}>
                <option value="house">House</option>
                <option value="apartment">Apartment</option>
                <option value="duplex">Duplex</option>
                <option value="annex">Annex</option>
                <option value="other">Other</option>
              </SelectNative>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hs-day">Billing Cycle Start Day (1–28)</Label>
              <Input id="hs-day" type="number" min="1" max="28" value={cycleDay} onChange={(e) => setCycleDay(e.target.value)} />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit">
                <Save className="h-4 w-4" /> Save Household Profile
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      {/* Utility Accounts & Tariff Linkages */}
      <Card>
        <CardHeader>
          <CardTitle>Utility Accounts</CardTitle>
          <CardDescription>Assign active PUCSL / NWSDB / custom tariff plans per utility account.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {accounts.map((acc) => {
            const plansForUtil = tariffPlans.filter((p) => p.utilityType === acc.utilityType);
            return (
              <div key={acc.id} className="rounded-xl border p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm">{acc.accountLabel}</p>
                    <p className="text-xs text-muted-foreground">
                      {acc.providerName} {acc.accountNumber ? `· Acct #${acc.accountNumber}` : ""}
                    </p>
                  </div>
                  <Badge variant={acc.utilityType === "electricity" ? "electricity" : "water"}>
                    {acc.utilityType}
                  </Badge>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Tariff Plan</Label>
                    <SelectNative
                      value={acc.tariffPlanId ?? ""}
                      onChange={async (e) => {
                        await db.utilityAccounts.update(acc.id, {
                          tariffPlanId: e.target.value,
                          updatedAt: nowIso()
                        });
                        notify("Account tariff updated");
                      }}
                    >
                      {plansForUtil.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </SelectNative>
                  </div>
                  {acc.utilityType === "water" && (
                    <div className="flex items-center justify-between rounded-xl border px-3 py-2">
                      <span className="text-xs font-medium">Central Sewerage Connected</span>
                      <Switch
                        checked={Boolean(acc.hasSewerageConnection)}
                        onCheckedChange={async (checked) => {
                          await db.utilityAccounts.update(acc.id, {
                            hasSewerageConnection: checked,
                            updatedAt: nowIso()
                          });
                          notify("Sewerage option updated");
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Household Members */}
      <Card>
        <CardHeader>
          <CardTitle>Household Members</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <form onSubmit={handleAddMember} className="flex flex-col sm:flex-row gap-2">
            <Input
              aria-label="Member name"
              placeholder="Member name"
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
            />
            <SelectNative
              aria-label="Member role"
              className="sm:w-36"
              value={newMemberRole}
              onChange={(e) =>
                setNewMemberRole(e.target.value as "adult" | "child" | "elder" | "guest")
              }
            >
              <option value="adult">Adult</option>
              <option value="child">Child</option>
              <option value="elder">Elder</option>
              <option value="guest">Guest</option>
            </SelectNative>
            <Button type="submit" className="shrink-0">
              <UserPlus className="h-4 w-4" /> Add
            </Button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {members.map((m) => (
              <div key={m.id} className="rounded-xl border p-2.5 flex items-center justify-between text-sm">
                <div>
                  <span className="font-medium">{m.name}</span>{" "}
                  <Badge variant="muted" className="text-[10px] capitalize">
                    {m.role}
                  </Badge>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${m.name}`}
                  onClick={async () => {
                    await db.householdMembers.delete(m.id);
                    notify("Member removed");
                  }}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
