import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createSeedState, type Area } from "@/domain";
import { townPins } from "@/domain/places";
import { LanguageProvider } from "@/i18n";
import { fieldsFor, parseMapPin, type DraftFields } from "../draft";
import { dropOffAt, dropOffStart, holdsDropOff, type Near } from "./dropOff";
import { DropOffPlace } from "./DropOffPlace";

let id = 0;
const seed = createSeedState({ now: () => new Date("2026-12-26T09:00:00Z"), newId: () => String(++id) });
const areas = seed.areas.map(area => ({ ...area, paused: null }));
const change = (areaId: string, values: Partial<Area>) =>
  areas.map(area => area.id === areaId ? { ...area, ...values } : area);
const paused = { reason: "Road closed", at: "2026-12-26T08:00:00Z", by: "u-dispatch" };
const store = { at: { lat: 31.536, lng: 35.098 } };
const ramallah = { lat: 31.903, lng: 35.204 };

describe("pinning the drop-off", () => {
  it("fills in the town, and the area that sets the price", () => {
    expect(dropOffAt(areas, townPins.Taffuh)).toEqual({ mapPin: "31.539, 35.049", areaId: "hebron", locality: "Taffuh" });
  });

  it("keeps the exact spot", () => {
    const at = { lat: 31.398123, lng: 35.065987 };
    expect(parseMapPin(dropOffAt(areas, at).mapPin!)).toEqual(at);
  });

  it("names the paused town instead of moving the parcel to a neighbour", () => {
    expect(dropOffAt(change("yatta", { paused }), townPins["As-Samu"])).toMatchObject({ areaId: "yatta", locality: "As-Samu" });
  });

  it("leaves the town open outside all of them, whatever was chosen before", () => {
    expect(dropOffAt(areas, ramallah)).toEqual({ mapPin: "31.903, 35.204", areaId: "", locality: "" });
  });

  it("keeps the town when the pin is removed", () => {
    expect(dropOffAt(areas, null)).toEqual({ mapPin: "" });
  });
});

describe("where the map opens", () => {
  const start = (areaId = "", locality = "", near?: Near) => dropOffStart(areas, { areaId, locality }, near);

  it("is the chosen town", () => {
    expect(start("hebron", "Taffuh", store)).toEqual(townPins.Taffuh);
    expect(start("bethlehem", "Bethlehem", store)).toEqual({ lat: 31.7054, lng: 35.2024 });
  });

  it("is the area of a town that staff have removed since", () => {
    expect(start("hebron", "Old Town", store)).toEqual({ lat: 31.5326, lng: 35.0998 });
  });

  it("is near the pickup while no town is chosen, even one without a pin", () => {
    expect(start("", "", store)).toEqual(store.at);
    expect(start("", "", { locality: { en: "Taffuh", ar: "تفوح" } })).toEqual(townPins.Taffuh);
    expect(start()).toEqual(areas[0].center);
  });
});

describe("the last address of a returning buyer", () => {
  const at = { lat: 31.531, lng: 35.092 };
  const last = { areaId: "hebron", locality: { en: "Hebron", ar: "الخليل" }, landmark: "", mapPin: at };
  const form = (values: Partial<DraftFields> = {}) => ({ ...fieldsFor(), areaId: "hebron", locality: "Hebron", ...values });

  it("is already in the form when the town, the landmark and the pin are there", () => {
    expect(holdsDropOff(form({ mapPin: "31.531, 35.092" }), last)).toBe(true);
    const byLandmark = { ...last, landmark: "Bakery", mapPin: undefined };
    expect(holdsDropOff(form({ landmark: "Bakery" }), byLandmark)).toBe(true);
    expect(holdsDropOff(form({ landmark: "Bakery", mapPin: "31.531, 35.092" }), byLandmark)).toBe(true);
  });

  it("is still worth offering when only the pin is missing or somewhere else", () => {
    expect(holdsDropOff(form(), last)).toBe(false);
    expect(holdsDropOff(form({ mapPin: "31.54, 35.092" }), last)).toBe(false);
  });

  it("is worth offering in another town or at another landmark", () => {
    expect(holdsDropOff(form({ areaId: "dura", locality: "Dura", mapPin: "31.531, 35.092" }), last)).toBe(false);
    expect(holdsDropOff(form({ landmark: "School", mapPin: "31.531, 35.092" }), last)).toBe(false);
  });
});

describe("the drop-off part of the form", () => {
  function html(values: Partial<DraftFields>, list: Area[] = areas) {
    const fields = { ...fieldsFor(), ...values };
    return renderToStaticMarkup(createElement(LanguageProvider, null, createElement(DropOffPlace, {
      areas: list, near: store, fields, landmark: { name: "landmark", defaultValue: fields.landmark },
      problem: () => undefined, onChange: () => {},
    })));
  }

  it("starts with the pin. The town and the landmark are the second way", () => {
    const markup = html({});
    const places = ["Deliver to", 'name="mapPin"', "Pin this location", 'name="locality"', 'name="landmark"'].map(text => markup.indexOf(text));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(markup).not.toContain("Optional");
  });

  it("needs no landmark once there is a pin", () => {
    const markup = html({ mapPin: "31.539, 35.049", areaId: "hebron", locality: "Taffuh" });
    expect(markup).toContain("Pinned");
    expect(markup).toContain('aria-label="Remove pin"');
    expect(markup).toContain('<option value="hebron/Taffuh" selected="">Taffuh</option>');
    expect(markup).toMatch(/Landmark<span[^>]*> Optional/);
  });

  it("says when a pin is outside our towns, until the shop picks one", () => {
    const mapPin = "31.903, 35.204";
    expect(html({ mapPin })).toContain("Outside our delivery towns");
    expect(html({ mapPin, areaId: "hebron", locality: "Hebron" })).not.toContain("Outside our delivery towns");
    // A draft from before the pin filled in the town.
    expect(html({ mapPin: "31.539, 35.049" })).not.toContain("Outside our delivery towns");
  });

  it("shows a pinned town as unavailable while its area is paused", () => {
    expect(html({ mapPin: "31.397, 35.066", areaId: "yatta", locality: "As-Samu" }, change("yatta", { paused })))
      .toContain('<option value="yatta/As-Samu" disabled="" selected="">As-Samu · unavailable</option>');
  });
});
