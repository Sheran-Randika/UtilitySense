/**
 * Decide which households a sync push may replace. A household row may only be written by the
 * account that owns it. Rows created before ownership was recorded (owner = null) are accepted
 * only if they were in this account's own previously stored backup.
 */
export function resolveHouseholdOwnership(params: {
  userId: string;
  incomingIds: Set<string>;
  previousIds: Set<string>;
  /** Existing household rows: id → owner_user_id (null for legacy rows) */
  existingOwner: Map<string, string | null>;
}): { ownedIds: Set<string>; foreignIncomingIds: string[] } {
  const { userId, incomingIds, previousIds, existingOwner } = params;
  const ownedIds = new Set<string>();
  const foreignIncomingIds: string[] = [];
  for (const id of new Set([...incomingIds, ...previousIds])) {
    if (!existingOwner.has(id)) {
      if (incomingIds.has(id)) ownedIds.add(id); // brand-new household
      continue;
    }
    const owner = existingOwner.get(id);
    const mine = owner === userId || (owner == null && previousIds.has(id));
    if (mine) ownedIds.add(id);
    else if (incomingIds.has(id)) foreignIncomingIds.push(id);
  }
  return { ownedIds, foreignIncomingIds };
}
