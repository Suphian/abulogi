import { describe, expect, it } from "vitest";
import { createSeedState, dayOf, runFor, type RunPoint, type RunView } from "@/domain";
import { roadBetween } from "@/data/roads";
import { runGeometry } from "./runGeometry";

const now = new Date("2026-12-26T09:00:00Z");
let id = 0;
const state = createSeedState({ now: () => now, newId: () => String(++id) });
const userId = "u-driver-1";
const base = runFor(state, { kind: "user", userId }, userId, dayOf(now), now)!;
const start = { lat: 31.5, lng: 35.1 };
const end = { lat: 31.5, lng: 35.2 };
const at = { lat: 31.5, lng: 35.12 };
const point: RunPoint = {
  key: "shop", kind: "shop", at: start, state: "done", doneAt: now.toISOString(),
  name: { en: "Shop", ar: "المتجر" }, window: null, parcelIds: [],
};
const run: RunView = {
  ...base, timing: "on_time", left: 2, done: 1,
  position: { ...at, source: "pretend", userId, at: now.toISOString() },
  points: [point, { ...point, key: "stop", state: "current", doneAt: null, at: end },
    { ...point, key: "missing", state: "next", doneAt: null, at: null }],
};

describe("display-only routes", () => {
  it("cuts at the vehicle, omits unmapped stops, and falls back to straight lines", () => {
    expect(roadBetween(start, end)).toEqual([start, end]);
    const map = runGeometry([run], "ar", 0, userId);
    expect(map.points).toHaveLength(2);
    expect(map.points[0].title).toBe("المتجر");
    expect(map.routes[0]).toMatchObject({ key: userId, done: [start, at], ahead: [at, end] });
    expect(map.vehicles[0]).toMatchObject({ key: userId, at, selected: true });
    expect(run.points).toHaveLength(3);
  });

  it("moves a simulated position without changing the run or advancing a stop", () => {
    const before = structuredClone(run);
    const map = runGeometry([run], "en", 10);
    const position = map.vehicles[0].at;
    expect(position.lng).toBeGreaterThan(at.lng);
    expect(position.lng).toBeLessThan(end.lng);
    expect(map.routes[0].done.at(-1)).toEqual(position);
    expect(map.routes[0].ahead[0]).toEqual(position);
    expect(run).toEqual(before);
  });

  it("never animates a phone position or invents a missing fix", () => {
    const phone: RunView = { ...run, position: { ...run.position!, source: "phone" } };
    expect(runGeometry([phone], "en", 100).vehicles[0].at).toEqual(at);
    const missing = runGeometry([{ ...run, position: null }], "en", 100);
    expect(missing.vehicles).toHaveLength(0);
    expect(missing.routes[0].ahead).toEqual([start, end]);
  });
});
