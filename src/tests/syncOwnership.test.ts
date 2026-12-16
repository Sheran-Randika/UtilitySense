import { describe, expect, it } from "vitest";
import { resolveHouseholdOwnership } from "@/lib/syncOwnership";

const run = (incoming: string[], previous: string[], owners: Record<string, string | null>) =>
  resolveHouseholdOwnership({
    userId: "me",
    incomingIds: new Set(incoming),
    previousIds: new Set(previous),
    existingOwner: new Map(Object.entries(owners)),
  });

describe("resolveHouseholdOwnership", () => {
  it("accepts brand-new households", () => {
    const r = run(["h1"], [], {});
    expect([...r.ownedIds]).toEqual(["h1"]);
    expect(r.foreignIncomingIds).toEqual([]);
  });

  it("accepts households this account owns", () => {
    const r = run(["h1"], ["h1"], { h1: "me" });
    expect(r.ownedIds.has("h1")).toBe(true);
  });

  it("rejects a household owned by another account", () => {
    const r = run(["victim"], [], { victim: "other" });
    expect(r.foreignIncomingIds).toEqual(["victim"]);
    expect(r.ownedIds.has("victim")).toBe(false);
  });

  it("rejects an unowned legacy household that was never in this account's backup", () => {
    const r = run(["legacy"], [], { legacy: null });
    expect(r.foreignIncomingIds).toEqual(["legacy"]);
  });

  it("claims an unowned legacy household from this account's own backup", () => {
    const r = run(["legacy"], ["legacy"], { legacy: null });
    expect(r.ownedIds.has("legacy")).toBe(true);
    expect(r.foreignIncomingIds).toEqual([]);
  });

  it("only lets an account delete its own previously stored households", () => {
    // Household removed locally (in previous, not incoming): deletable only when owned.
    const mine = run([], ["old"], { old: "me" });
    expect(mine.ownedIds.has("old")).toBe(true);
    const theirs = run([], ["old"], { old: "other" });
    expect(theirs.ownedIds.has("old")).toBe(false);
    expect(theirs.foreignIncomingIds).toEqual([]);
  });
});
