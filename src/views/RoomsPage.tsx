"use client";

import React from "react";
import { DoorOpen, Plus, Trash2 } from "lucide-react";
import { db } from "@/database/db";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { PageHeader, ConfirmDialog, notify, EmptyState } from "@/components/shared/CommonUI";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, SelectNative } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Room } from "@/types/models";
import { nowIso } from "@/utils/dates";
import { formatCurrency, formatNumber, generateId } from "@/utils/formatters";

export function RoomsPage() {
  const { household, rooms, appliances, waterActivities, derived } = useHouseholdData();
  const [name, setName] = React.useState("");
  const [category, setCategory] = React.useState<Room["category"]>("living_room");
  const [floor, setFloor] = React.useState("Ground");
  const [deleteTarget, setDeleteTarget] = React.useState<Room | null>(null);

  const currency = household?.currency ?? "LKR";
  const roomBreakdown = new Map(
    derived?.electricitySummary.byRoom.map((r) => [r.roomId, r]) ?? []
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!household || !name.trim()) return;
    const ts = nowIso();
    await db.rooms.put({
      id: generateId("rm"),
      householdId: household.id,
      name: name.trim(),
      category,
      floor: floor.trim() || undefined,
      createdAt: ts,
      updatedAt: ts
    });
    setName("");
    notify("Room added", "You can now assign appliances and water fixtures to it.");
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await db.rooms.delete(deleteTarget.id);
    notify("Room deleted", `${deleteTarget.name} was removed.`);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Room & Zone Management"
        subtitle="Track electrical energy and water fixtures across living room, bedrooms, kitchen, garden, and custom locations."
      />

      <Card>
        <CardHeader>
          <CardTitle>Add Room / Zone</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="rm-name">Room Name</Label>
              <Input
                id="rm-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Guest Bedroom, Garage, Garden"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rm-cat">Zone Type</Label>
              <SelectNative
                id="rm-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as Room["category"])}
              >
                <option value="living_room">Living Room</option>
                <option value="bedroom">Bedroom</option>
                <option value="kitchen">Kitchen</option>
                <option value="bathroom">Bathroom</option>
                <option value="garage">Garage</option>
                <option value="garden">Garden / Outdoor</option>
                <option value="utility">Utility / Laundry</option>
                <option value="office">Home Office</option>
                <option value="custom">Custom</option>
              </SelectNative>
            </div>
            <div className="flex gap-2">
              <Input
                aria-label="Floor"
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
                placeholder="Floor"
              />
              <Button type="submit" className="shrink-0">
                <Plus className="h-4 w-4" /> Add
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {rooms.length === 0 ? (
        <EmptyState
          icon={<DoorOpen className="h-8 w-8" />}
          title="No rooms created yet"
          description="Add rooms above to organize room-level energy breakdowns."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {rooms.map((rm) => {
            const elecStats = roomBreakdown.get(rm.id);
            const appCount = appliances.filter((a) => a.roomId === rm.id).length;
            const waterCount = waterActivities.filter((w) => w.roomId === rm.id).length;
            return (
              <Card key={rm.id}>
                <CardContent className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-base">{rm.name}</p>
                      <p className="text-xs text-muted-foreground capitalize">
                        {rm.category.replace("_", " ")} {rm.floor ? `· ${rm.floor}` : ""}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${rm.name}`}
                      onClick={() => setDeleteTarget(rm)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="electricity">{appCount} appliances</Badge>
                    <Badge variant="water">{waterCount} water uses</Badge>
                  </div>
                  <div className="rounded-xl bg-muted/50 p-2.5 text-xs flex justify-between">
                    <span>Cycle Energy: {formatNumber(elecStats?.totalKwh ?? 0, 1)} kWh</span>
                    <span className="font-semibold">
                      {formatCurrency(elecStats?.allocatedCost ?? 0, currency)}
                    </span>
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
        title="Delete room?"
        description="Appliances assigned to this room will move to Unassigned."
        confirmLabel="Delete Room"
        onConfirm={handleDelete}
      />
    </div>
  );
}
