import { describe, expect, it } from "vitest";
import { createSeedState } from "@/domain";
import { townPins } from "@/domain/places";
import { matchesAcceptedStop } from "./acceptedPin";

let next = 0;
const { areas } = createSeedState({ now: () => new Date("2026-12-26T09:00:00Z"), newId: () => String(++next) });
const original = { areaId: "hebron", locality: { en: "Hebron", ar: "الخليل" }, mapPin: { lat: 31.5326, lng: 35.0998 } };

describe("correcting directions after a driver has accepted", () => {
  it("allows a corrected door, a first pin and removing a pin to use a landmark", () => {
    const door = { lat: 31.533, lng: 35.099 };
    expect(matchesAcceptedStop(areas, original, door)).toBe(true);
    expect(matchesAcceptedStop(areas, { ...original, mapPin: undefined }, door)).toBe(true);
    expect(matchesAcceptedStop(areas, original, undefined)).toBe(true);
  });

  it("leaves unchanged legacy pins alone even if the area is no longer served", () => {
    expect(matchesAcceptedStop([], original, { ...original.mapPin })).toBe(true);
    expect(matchesAcceptedStop([], original, { ...original.mapPin, lat: 31.533 })).toBe(false);
  });

  it("rejects another town in the same area, another area and unsupported coordinates", () => {
    expect(matchesAcceptedStop(areas, original, townPins.Taffuh)).toBe(false);
    expect(matchesAcceptedStop(areas, original, townPins["Beit Jala"])).toBe(false);
    expect(matchesAcceptedStop(areas, original, { lat: 31.778, lng: 35.23 })).toBe(false);
  });

  it("also checks the area when two areas list the same place", () => {
    const renamed = areas.map(area => area.id === "hebron" ? { ...area, id: "new-area" } : area);
    expect(matchesAcceptedStop(renamed, original, { lat: 31.533, lng: 35.099 })).toBe(false);
  });
});
