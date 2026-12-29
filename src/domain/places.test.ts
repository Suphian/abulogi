import { describe, expect, it } from "vitest";
import { createSeedState, dayBoard, dayOf, nextStep, placesFor, shopsFor, type Actor, type Parcel } from "./index";
import { townPins } from "./places";

const now = new Date("2026-12-26T09:00:00Z");
let id = 0;
const state = createSeedState({ now: () => now, newId: () => String(++id) });
const actor: Actor = { kind: "user", userId: "u-dispatch" };
const board = dayBoard(state, actor, dayOf(now), now)!;
const open = [...board.toCheck, ...board.toPickUp, ...board.collected, ...board.atHub.map(row => row.parcel),
  ...board.onTheWay, ...board.problems];
const areas = state.areas;
const hub = state.settings.hub;
const shops = shopsFor(state, actor);
const places = placesFor([...open, ...board.delivered], shops, areas, hub);
const keyOf = (p: Parcel) => places.find(place => place.parcels.includes(p))?.key;

describe("places on the day map", () => {
  it("puts every open parcel in exactly one place and leaves finished ones out", () => {
    const shown = places.flatMap(place => place.parcels);
    expect(shown).toHaveLength(open.length);
    expect(new Set(shown).size).toBe(open.length);
    expect(shown.some(p => board.delivered.includes(p))).toBe(false);
    expect(new Set(places.map(place => place.key)).size).toBe(places.length);
  });

  it("follows the next handoff: shop, hub, then the buyer's town", () => {
    for (const p of board.toPickUp) expect(keyOf(p)).toBe("shop:" + (p.pickup?.id ?? p.shopId));
    for (const p of board.toCheck) expect(keyOf(p)).toBe("shop:" + (p.pickup?.id ?? p.shopId));
    for (const { parcel } of board.atHub) expect(keyOf(parcel)).toBe("hub");
    for (const p of board.collected.filter(p => nextStep(p) === "to_hub")) expect(keyOf(p)).toBe("hub");
    for (const p of board.onTheWay.filter(p => nextStep(p) === "deliver")) {
      expect(keyOf(p)).toBe("town:" + p.buyer.locality.en);
    }
    expect(places.find(place => place.key === "hub")).toMatchObject({ kind: "hub", name: hub.name, at: hub.at });
  });

  it("keeps a stopped parcel where it is held", () => {
    const stopped = board.problems.filter(p => nextStep(p) === "decide");
    expect(stopped.length).toBeGreaterThan(0);
    for (const p of stopped) {
      expect(keyOf(p)).toBe(p.holder.kind === "hub" ? "hub" : p.holder.kind === "shop" ? "shop:" + p.shopId
        : "town:" + p.buyer.locality.en);
    }
  });

  it("draws a town at its centre, never at a buyer's pin", () => {
    const towns = places.filter(place => place.kind === "town");
    expect(towns.length).toBeGreaterThan(0);
    const pinned = towns.flatMap(place => place.parcels).filter(p => p.buyer.mapPin);
    expect(pinned.length).toBeGreaterThan(0);
    for (const place of towns) {
      const town = place.parcels[0].buyer;
      expect(place.at).toEqual(townPins[town.locality.en] ?? areas.find(a => a.id === town.areaId)!.center);
      expect(place.name).toBe(town.locality);
      for (const p of place.parcels) expect(place.at).not.toEqual(p.buyer.mapPin);
    }
  });

  it("leaves out a place it cannot locate", () => {
    const unmapped = shops.map(shop => ({ ...shop, at: undefined }));
    const unpinned = board.toPickUp.map(p => ({ ...p, pickup: p.pickup && { ...p.pickup, at: undefined } }));
    expect(placesFor(unpinned, unmapped, areas, hub)).toEqual([]);
    const lost = { ...board.onTheWay.find(p => nextStep(p) === "deliver")!,
      buyer: { name: "Test Buyer", phone: "0569000999", areaId: "nowhere", landmark: "", locality: { en: "Nowhere", ar: "لا مكان" } } };
    expect(placesFor([lost], shops, areas, hub)).toEqual([]);
  });
});
