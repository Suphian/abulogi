import { describe, expect, it } from "vitest";
import { createSeedState, type PickupPlace } from "@/domain";
import { pickupPlacesFor } from "@/domain/pickups";
import { chosenPlace, mapStart, pickupChoice, pinText } from "./choice";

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

it("opens a map at the pin, then the town, then somewhere we serve", () => {
  const halhul: Partial<PickupPlace> = { locality: places[1].locality };
  expect(mapStart(state.areas, places[1])).toBe(places[1].at);
  expect(mapStart(state.areas, halhul)).toEqual({ lat: expect.closeTo(31.58, 1), lng: expect.closeTo(35.1, 1) });
  expect(mapStart(state.areas, { locality: { en: "Nowhere", ar: "لا مكان" } })).toEqual(state.areas[0].center);
  expect(mapStart(state.areas)).toEqual(state.areas[0].center);
});
