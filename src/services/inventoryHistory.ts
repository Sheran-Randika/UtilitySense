import { db } from "@/database/db";
import { Appliance, WaterActivity } from "@/types/models";
import { generateId } from "@/utils/formatters";
import { nowIso } from "@/utils/dates";

/**
 * Update an appliance while preserving the previous specification as effective-dated history,
 * so bills before `effectiveDate` keep being estimated with the old values.
 */
export async function updateApplianceWithHistory(
  existing: Appliance,
  updates: Partial<Appliance>,
  effectiveDate: string,
  reason: string
): Promise<void> {
  const ts = nowIso();
  await db.transaction("rw", [db.appliances, db.applianceHistory], async () => {
    const own = await db.applianceHistory.where("applianceId").equals(existing.id).toArray();
    const from = own.length === 0 ? "1900-01-01" : existing.effectiveFrom;
    const effective = effectiveDate < existing.effectiveFrom && own.length > 0 ? existing.effectiveFrom : effectiveDate;
    if (effective !== existing.effectiveFrom) {
      const { id: _i, createdAt: _c, updatedAt: _u, ...snap } = existing;
      await db.applianceHistory.put({
        id: generateId("aph"),
        householdId: existing.householdId,
        applianceId: existing.id,
        effectiveFrom: from,
        effectiveTo: effective,
        snapshotState: snap,
        changeReason: reason,
        createdAt: ts,
        updatedAt: ts
      });
    }
    await db.appliances.put({ ...existing, ...updates, effectiveFrom: effective, updatedAt: ts });
  });
}

export async function updateWaterActivityWithHistory(
  existing: WaterActivity,
  updates: Partial<WaterActivity>,
  effectiveDate: string,
  reason: string
): Promise<void> {
  const ts = nowIso();
  await db.transaction("rw", [db.waterActivities, db.waterActivityHistory], async () => {
    const own = await db.waterActivityHistory.where("waterActivityId").equals(existing.id).toArray();
    const from = own.length === 0 ? "1900-01-01" : existing.effectiveFrom;
    const effective = effectiveDate < existing.effectiveFrom && own.length > 0 ? existing.effectiveFrom : effectiveDate;
    if (effective !== existing.effectiveFrom) {
      const { id: _i, createdAt: _c, updatedAt: _u, ...snap } = existing;
      await db.waterActivityHistory.put({
        id: generateId("wah"),
        householdId: existing.householdId,
        waterActivityId: existing.id,
        effectiveFrom: from,
        effectiveTo: effective,
        snapshotState: snap,
        changeReason: reason,
        createdAt: ts,
        updatedAt: ts
      });
    }
    await db.waterActivities.put({ ...existing, ...updates, effectiveFrom: effective, updatedAt: ts });
  });
}
