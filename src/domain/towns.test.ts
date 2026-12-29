import { describe, expect, it } from "vitest";
import { createSeedState, nearestTown, servedTowns, type Area } from "./index";
import { townPins } from "./places";

let id = 0;
const seed = createSeedState({ now: () => new Date("2026-12-26T09:00:00Z"), newId: () => String(++id) });
const open = seed.areas.map(area => ({ ...area, paused: null }));
const change = (areaId: string, values: Partial<Area>) =>
  open.map(area => area.id === areaId ? { ...area, ...values } : area);
const paused = { reason: "Road closed", at: "2026-12-26T08:00:00Z", by: "u-dispatch" };
const names = (areas: Area[]) => servedTowns(areas).map(({ area, town }) => area.id + " " + town.en);

describe("the one list of towns", () => {
  it("holds every town we serve with the area it belongs to", () => {
    expect(names(open)).toEqual(open.flatMap(area => area.localities.map(town => area.id + " " + town.en)));
    expect(servedTowns(open).every(item => item.open && !item.shared)).toBe(true);
  });

  it("keeps the towns of a paused area, marked as closed", () => {
    const list = servedTowns(change("dura", { paused }));
    expect(list.filter(item => !item.open).map(item => item.town.en)).toEqual(["Dura", "Deir Samit", "Beit Awwa"]);
  });

  it("leaves out areas we do not serve, and areas without towns", () => {
    expect(names(change("yatta", { active: false }))).not.toContain("yatta Yatta");
    expect(names(change("yatta", { localities: [] })).some(name => name.startsWith("yatta"))).toBe(false);
    expect(servedTowns([])).toEqual([]);
  });

  it("tells apart one name in two areas, and lists a name typed twice once", () => {
    const taffuh = { en: "Taffuh", ar: "تفوح" };
    const both = servedTowns(change("dura", { localities: [{ en: "Dura", ar: "دورا" }, taffuh, taffuh] }))
      .filter(item => item.town.en === "Taffuh");
    expect(both.map(item => item.area.id)).toEqual(["hebron", "dura"]);
    expect(both.every(item => item.shared)).toBe(true);
    expect(new Set(both.map(item => item.key)).size).toBe(2);
  });
});

describe("the town nearest to a pin", () => {
  const near = (areas: Area[], lat: number, lng: number) => {
    const found = nearestTown(areas, { lat, lng });
    return found && found.area.id + " " + found.town.en;
  };

  it("is the buyer's own town for every pinned sample parcel", () => {
    const pinned = seed.parcels.filter(p => p.buyer.mapPin);
    expect(pinned.length).toBeGreaterThan(20);
    for (const { id, buyer } of pinned) {
      const found = nearestTown(open, buyer.mapPin!);
      expect([found?.area.id, found?.town.en], id).toEqual([buyer.areaId, buyer.locality.en]);
    }
  });

  it.each([
    ["Jerusalem", 31.778, 35.23], ["Ramallah", 31.903, 35.204], ["Gaza", 31.504, 34.464], ["the Dead Sea", 31.5, 35.45],
    ["nowhere", 0, 0], ["a broken pin", NaN, NaN],
  ])("is nothing for %s", (_, lat, lng) => {
    expect(near(open, lat, lng)).toBeNull();
  });

  it("is still the right one in a paused area, marked as closed", () => {
    const found = nearestTown(change("dura", { paused }), { lat: 31.507, lng: 35.027 });
    expect(found).toMatchObject({ open: false, area: { id: "dura" }, town: { en: "Dura" } });
  });

  it("is nothing in an area we do not serve, instead of a served neighbour", () => {
    expect(near(open, 31.58, 35.102)).toBe("halhul Halhul");
    expect(near(change("halhul", { active: false }), 31.58, 35.102)).toBeNull();
  });

  it("is never a town whose place on the map we do not know", () => {
    const tarqumiya = { en: "Tarqumiya", ar: "ترقوميا" };
    const added = change("dura", { localities: [...open.find(area => area.id === "dura")!.localities, tarqumiya] });
    for (const area of added) {
      expect(near(added, area.center.lat, area.center.lng)).not.toContain("Tarqumiya");
    }
    expect(near(added, 31.575, 35.012)).toBeNull();
  });

  it("uses the middle of a new area for its main town", () => {
    const localities = [{ en: "Tarqumiya", ar: "ترقوميا" }, { en: "Idhna", ar: "إذنا" }];
    const added = [...open, { ...open[0], id: "west", name: { en: "West", ar: "الغرب" }, localities, center: { lat: 31.575, lng: 35.012 } }];
    expect(near(added, 31.576, 35.013)).toBe("west Tarqumiya");
  });

  it("prefers the open area when two areas list the same town", () => {
    const { lat, lng } = townPins.Taffuh;
    const taffuh = [{ en: "Taffuh", ar: "تفوح" }];
    const twice = (values: Partial<Area>) => change("hebron", values)
      .map(area => area.id === "dura" ? { ...area, localities: taffuh } : area);
    expect(near(twice({ paused }), lat, lng)).toBe("dura Taffuh");
    expect(near(twice({ active: false }), lat, lng)).toBe("dura Taffuh");
  });
});
