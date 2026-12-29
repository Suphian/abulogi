import { describe, expect, it } from "vitest";
import { draft, freeze, user } from "./fixtures";
import { offersFor } from "./offers";
import { execute } from "./execute";
import { createSeedState, withFreeDriver } from "./seed";
import type { AppState, Command } from "./types";

const places = [
  { shop: "u-shop-shoes", areaId: "hebron" }, { shop: "u-shop-phones", areaId: "bethlehem" },
  { shop: "u-shop-home", areaId: "dura" },
];

/** What a shop's new shipment looks like to the sample drivers, minutes after it was created. */
function market(hour: number, { shop, areaId }: typeof places[number], change = (s: AppState) => s) {
  const now = new Date(Date.UTC(2026, 11, 29, hour, 40));
  let seq = 0;
  const env = { now: () => now, newId: () => "free-" + ++seq };
  const before = change(createSeedState(env));
  const area = before.areas.find(a => a.id === areaId)!;
  const command: Command = { type: "createParcel", submitKey: "one", draft: {
    ...draft, invoiceNumber: "FREE-1", buyer: { ...draft.buyer, areaId, locality: area.localities[0] }, feeAgorot: area.feeAgorot } };
  const result = execute(freeze(before), user(shop), command, env);
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  const id = result.value.parcels.find(p => !before.parcels.some(old => old.id === p.id))!.id;
  const drivers = result.value.users.filter(u => u.roles.includes("driver") && u.status === "active");
  return drivers.filter(u => offersFor(result.value, user(u.id), now).some(o => o.parcelIds.includes(id))).map(u => u.id);
}

describe("a new shipment in the sample", () => {
  it.each(Array.from({ length: 24 }, (_, hour) => hour))("reaches a driver at once at %i:40 UTC", hour => {
    for (const place of places) expect(market(hour, place), place.areaId).toContain("u-driver-3");
  });

  it("reaches one in a sample saved before the free driver", () => {
    const without = (s: AppState) => ({ ...s, users: s.users.filter(u => u.id !== "u-driver-3") });
    expect(market(17, places[0], s => withFreeDriver(without(s)))).toContain("u-driver-3");
  });
});

it("adds the free driver once, and only to the sample", () => {
  const now = new Date("2026-12-29T17:00:00Z");
  let seq = 0;
  const s = createSeedState({ now: () => now, newId: () => "x-" + ++seq });
  expect(withFreeDriver(s)).toBe(s);
  const old = { ...s, users: s.users.filter(u => u.id !== "u-driver-3") };
  const next = withFreeDriver(old);
  expect(next.users.map(u => u.id)).toEqual(s.users.map(u => u.id));
  expect(next.parcels).toBe(old.parcels);
  expect(withFreeDriver(next)).toBe(next);
  const taken = { ...old, users: old.users.map(u => u.id === "u-shop-home" ? { ...u, phone: "0599000007" } : u) };
  expect(withFreeDriver(taken)).toBe(taken);
  const own = { ...s, users: s.users.filter(u => u.id === "u-owner") };
  expect(withFreeDriver(own)).toBe(own);
});
