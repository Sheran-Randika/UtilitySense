import React from "react";
import { CalendarPlus, Plus, Trash2 } from "lucide-react";
import { db } from "@/database/db";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { PageHeader, EmptyState, ConfirmDialog, notify } from "@/components/shared/CommonUI";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, SelectNative, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ConsumptionEvent, ConsumptionEventType } from "@/types/models";
import { formatShortDate, nowIso, todayIso } from "@/utils/dates";
import { generateId } from "@/utils/formatters";

const EVENT_LABELS: Record<ConsumptionEventType, string> = {
  purchased_appliance: "Purchased new appliance",
  repaired_appliance: "Appliance repaired",
  removed_appliance: "Appliance removed",
  guests_visited: "Guests visited",
  member_change: "Household member moved in / out",
  increased_ac_usage: "Increased air conditioner usage",
  renovation: "Renovation or construction",
  water_tank_overflow: "Water tank overflow",
  suspected_leak: "Suspected water leak",
  leak_repaired: "Leak repaired",
  holiday_vacation: "Holiday or vacation away",
  power_outage: "Power outage / generator use",
  tariff_changed: "Tariff schedule changed",
  solar_installed: "Installed solar panels",
  custom: "Custom event"
};

export function EventsTimelinePage() {
  const { household, events } = useHouseholdData();
  const [title, setTitle] = React.useState("");
  const [eventType, setEventType] = React.useState<ConsumptionEventType>("guests_visited");
  const [utilityType, setUtilityType] = React.useState<"electricity" | "water" | "both">("both");
  const [startDate, setStartDate] = React.useState(todayIso());
  const [endDate, setEndDate] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [deleteTarget, setDeleteTarget] = React.useState<ConsumptionEvent | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!household || !title.trim()) return;
    const ts = nowIso();
    await db.consumptionEvents.put({
      id: generateId("ev"),
      householdId: household.id,
      utilityType,
      eventType,
      title: title.trim(),
      startDate,
      endDate: endDate || undefined,
      notes: notes.trim() || undefined,
      isDemo: household.isDemo,
      createdAt: ts,
      updatedAt: ts
    });
    setTitle("");
    setNotes("");
    notify("Event logged", "Added to household consumption timeline.");
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await db.consumptionEvents.delete(deleteTarget.id);
    notify("Event deleted");
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <PageHeader
        title="Household Event Timeline"
        subtitle="Log context events (guests, repairs, solar, vacations, overflows) to help interpret usage shifts without assuming direct causation."
      />

      <Card>
        <CardHeader>
          <CardTitle>Log Consumption Event</CardTitle>
          <CardDescription>
            Coinciding events are displayed alongside consumption insights as possible context, never as proof of causation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="ev-title">Event Title *</Label>
              <Input
                id="ev-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Family guests stayed for 4 days"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-type">Event Type</Label>
              <SelectNative
                id="ev-type"
                value={eventType}
                onChange={(e) => setEventType(e.target.value as ConsumptionEventType)}
              >
                {Object.entries(EVENT_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </SelectNative>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-util">Affected Utility</Label>
              <SelectNative
                id="ev-util"
                value={utilityType}
                onChange={(e) => setUtilityType(e.target.value as "electricity" | "water" | "both")}
              >
                <option value="both">Both Electricity & Water</option>
                <option value="electricity">Electricity</option>
                <option value="water">Water</option>
              </SelectNative>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-start">Start Date</Label>
              <Input id="ev-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-end">End Date (optional)</Label>
              <Input id="ev-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="ev-notes">Notes</Label>
              <Textarea id="ev-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit">
                <Plus className="h-4 w-4" /> Log Event
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {events.length === 0 ? (
        <EmptyState
          icon={<CalendarPlus className="h-8 w-8" />}
          title="No events logged yet"
          description="Record household changes like guests, solar installations, or AC spikes to remember why a bill shifted."
        />
      ) : (
        <div className="space-y-2.5">
          {events
            .slice()
            .sort((a, b) => b.startDate.localeCompare(a.startDate))
            .map((ev) => (
              <Card key={ev.id}>
                <CardContent className="p-4 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm sm:text-base">{ev.title}</span>
                      <Badge
                        variant={
                          ev.utilityType === "electricity"
                            ? "electricity"
                            : ev.utilityType === "water"
                              ? "water"
                              : "default"
                        }
                      >
                        {ev.utilityType}
                      </Badge>
                      <Badge variant="outline">{EVENT_LABELS[ev.eventType]}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatShortDate(ev.startDate)}
                      {ev.endDate ? ` – ${formatShortDate(ev.endDate)}` : ""}
                    </p>
                    {ev.notes && <p className="text-xs text-muted-foreground">{ev.notes}</p>}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Delete event"
                    onClick={() => setDeleteTarget(ev)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </CardContent>
              </Card>
            ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete timeline event?"
        description="This removes the event from your timeline."
        confirmLabel="Delete Event"
        onConfirm={handleDelete}
      />
    </div>
  );
}
