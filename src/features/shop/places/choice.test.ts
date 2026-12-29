import { describe, expect, it } from "vitest";
import { createSeedState, type PickupPlace } from "@/domain";
import { pickupPlacesFor } from "@/domain/pickups";
import { chosenPlace, mapStart, pickupAddress, pickupChoice, pinText } from "./choice";

let next = 0;
const state = createSeedState({ now: () => new Date("2026-12-28T09:00:00Z"), newId: () => String(++next) });
const places = pickupPlacesFor(state, { kind: "user", userId: "u-shop-shoes" });
const at = { lat: 31.53, lng: 35.1 };

describe("the pickup kept as text in the parcel form", () => {
  it("is nothing, a saved place, or a spot for this parcel", () => {
    expect(pickupChoice("")).toBeUndefined();
    expect(pickupChoice(places[1].id)).toEqual({ placeId: places[1].id });
    expect(pickupChoice(pinText(at))).toMatchObject({ once: { at, landmark: "", name: { en: "Pinned spot" } } });
  });

  it("shows the place it stands for, and nothing once that place is gone", () => {
    expect(chosenPlace(places[1].id, places)).toBe(places[1]);
    expect(chosenPlace(pinText(at), places)).toMatchObject({ at });
    expect(chosenPlace(places[1].id, places.slice(0, 1))).toBeUndefined();
    expect(chosenPlace("", places)).toBeUndefined();
  });
});

describe("saving a pickup address", () => {
  it("uses the pin's town and never the previous locality when a pin is changed or removed", () => {
    const home = places[0];
    expect(pickupAddress(state.areas, { lat: 31.539, lng: 35.049 }, home))
      .toEqual({ locality: { en: "Taffuh", ar: "تفوح" } });
    for (const spot of [null, { lat: 31.778, lng: 35.23 }, { lat: NaN, lng: 35.099 }]) {
      expect(pickupAddress(state.areas, spot, home)).toMatchObject({ error: { en: expect.any(String), ar: expect.any(String) } });
    }
    const closed = state.areas.map(area => area.id === "halhul" ? { ...area, active: false } : area);
    expect(pickupAddress(closed, places[1].at, home).locality).toBeUndefined();
  });

  it("can still edit an old landmark-only pickup and replace it with a pin", () => {
    const old = { ...places[0], at: undefined };
    expect(pickupAddress(state.areas, null, old)).toEqual({ locality: old.locality });
    expect(pickupAddress(state.areas, places[1].at, old)).toEqual({ locality: places[1].locality });
    expect(pickupAddress(state.areas, { lat: 0, lng: 0 }, old).locality).toBeUndefined();
    expect(pickupAddress(state.areas, null).locality).toBeUndefined();
  });
});

it("opens a map at the pin, then the town, then somewhere we serve", () => {
  const halhul: Partial<PickupPlace> = { locality: places[1].locality };
  expect(mapStart(state.areas, places[1])).toBe(places[1].at);
  expect(mapStart(state.areas, halhul)).toEqual({ lat: expect.closeTo(31.58, 1), lng: expect.closeTo(35.1, 1) });
  expect(mapStart(state.areas, { locality: { en: "Nowhere", ar: "لا مكان" } })).toEqual(state.areas[0].center);
  expect(mapStart(state.areas)).toEqual(state.areas[0].center);
});
