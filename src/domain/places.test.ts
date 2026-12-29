import { describe, expect, it } from "vitest";
import { createSeedState, dayBoard, dayOf, nextStep, placesFor, shopsFor, type Actor, type Parcel } from "./index";
import { townPins } from "./places";

const now = new Date("2026-12-26T09:00:00Z");
let id = 0;
const state = createSeedState({ now: () => now, newId: () => String(++id) });
const actor: Actor = { kind: "user", userId: "u-dispatch" };
const board = dayBoard(state, actor, dayOf(now), now)!;
const open = [...board.finding, ...board.confirmed, ...board.collected,
  ...board.onTheWay, ...board.problems];
const areas = state.areas;
const shops = shopsFor(state, actor);
const places = placesFor([...open, ...board.delivered], shops, areas);
const keyOf = (p: Parcel) => places.find(place => place.parcels.includes(p))?.key;

describe("places on the day map", () => {
  it("puts every open parcel in exactly one place and leaves finished ones out", () => {
    const shown = places.flatMap(place => place.parcels);
    expect(shown).toHaveLength(open.length);
    expect(new Set(shown).size).toBe(open.length);
    expect(shown.some(p => board.delivered.includes(p))).toBe(false);
    expect(new Set(places.map(place => place.key)).size).toBe(places.length);
  });

  it("follows the next handoff: shop, then the buyer's town", () => {
    for (const p of board.confirmed) expect(keyOf(p)).toBe("shop:" + (p.pickup?.id ?? p.shopId));
    for (const p of board.finding) expect(keyOf(p)).toBe("shop:" + (p.pickup?.id ?? p.shopId));
    for (const p of board.collected) expect(keyOf(p)).toBe("town:" + p.buyer.locality.en);
    for (const p of board.onTheWay.filter(p => nextStep(p) === "deliver")) {
      expect(keyOf(p)).toBe("town:" + p.buyer.locality.en);
    }
  });

  it("keeps a stopped parcel where it is held", () => {
    const stopped = board.problems.filter(p => nextStep(p) === "decide");
    expect(stopped.length).toBeGreaterThan(0);
    for (const p of stopped) {
      expect(keyOf(p)).toBe(p.holder.kind === "shop" ? "shop:" + (p.pickup?.id ?? p.shopId)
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

  it("places a pickup without a pin at its town centre", () => {
    const locality = { en: "Taffuh", ar: "تفوح" };
    const pickup = { id: "garage", name: locality, landmark: "By the gate", locality };
    const p = { ...board.confirmed[0], pickup };
    expect(placesFor([p], shops, areas)).toMatchObject([{ key: "shop:garage", at: townPins.Taffuh }]);
  });

  it("keeps the old door on the map when the same saved place moves", () => {
    const [accepted] = board.confirmed;
    const old = { id: "store", name: shops[0].name, landmark: "", at: areas[0].center };
    const moved = { ...old, at: townPins.Taffuh };
    const waiting = { ...accepted, id: "new", pickup: moved };
    const stops = placesFor([{ ...accepted, pickup: old }, waiting, { ...waiting, id: "later" }], shops, areas);
    expect(stops.map(p => p.at)).toEqual([old.at, moved.at]);
    expect(stops[1].parcels.map(p => p.id)).toEqual(["new", "later"]);
    expect(new Set(stops.map(p => p.key)).size).toBe(2);
  });

  it("leaves out a place it cannot locate", () => {
    const [p] = board.confirmed;
    const pickup = { id: "unknown", name: { en: "Spot", ar: "موقع" }, landmark: "" };
    expect(placesFor([{ ...p, pickup }], shops, areas)).toEqual([]);
    const lost = { ...board.onTheWay.find(p => nextStep(p) === "deliver")!,
      buyer: { name: "Test Buyer", phone: "0569000999", areaId: "nowhere", landmark: "", locality: { en: "Nowhere", ar: "لا مكان" } } };
    expect(placesFor([lost], shops, areas)).toEqual([]);
  });
});
