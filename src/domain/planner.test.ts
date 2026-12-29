import { describe, expect, it } from "vitest";
import {
  admin, approver, create, dispatch, draft, driver, finance, fixture, freeze, other, owner, shop, user, waiting, window,
} from "./fixtures";
import {
  can, createSeedState, dayBoard, dayOf, execute, nextStep, parcelFor, runFor, suggestPlan,
  type Actor, type Command, type DayPlan, type User,
} from "./index";

type Fixture = ReturnType<typeof fixture>;
type Runs = Extract<Command, { type: "applyPlan" }>["runs"];
const dispatcher = user(dispatch);
const day = window.day;
const tomorrow = "2026-12-26";
const plan = (f: Fixture) => suggestPlan(freeze(f.s), dispatcher, day, f.now)!;
const ids = (p: DayPlan) => p.runs.flatMap(r => r.parcelIds);
const command = (runs: Runs) => ({ type: "applyPlan", day, runs } as const);
const courier = (userId: string) => ({ kind: "driver", userId } as const);

function configure(f: Fixture, id: string, settings: Partial<User>) {
  Object.assign(f.s.users.find(u => u.id === id)!, settings);
}

function submit(f: Fixture, areaId = "hebron", delivery = window) {
  const id = "ABU-" + f.s.nextParcelNumber;
  const buyer = { ...draft.buyer, areaId, locality: f.s.areas.find(a => a.id === areaId)!.name };
  f.run(shop, { ...create, submitKey: id, draft: { ...draft, invoiceNumber: id, buyer, pickupAt: delivery.day + "T10:00:00Z" } });

  return id;
}

function assign(f: Fixture, parcelIds: string[], driverId = driver) {
  f.run(dispatch, { type: "assignParcels", assignee: courier(driverId), parcelIds });
}

function onRoad(f: Fixture, east: number) {
  const origin = f.s.areas[0].center;
  f.run(driver, { type: "shareLocation", at: origin, source: "pretend" });
  const mapPin = { lat: origin.lat, lng: origin.lng + east };
  return f.out({ ...draft, invoiceNumber: "pin-" + east, buyer: { ...draft.buyer, mapPin } });
}

describe("who may plan", () => {
  it("requires the assignment grant for both the proposal and acceptance", () => {
    const f = fixture();
    const id = submit(f);
    const buyer: Actor = { kind: "buyer", token: f.parcel(id).buyerToken };
    const proposal = plan(f);
    const ownerPlan = suggestPlan(f.s, user(owner), day, f.now)!;
    expect(ids(ownerPlan)).toEqual(ids(proposal));
    for (const actor of [buyer, ...[driver, shop, admin, finance, approver, "u-invited", "u-suspended", "unknown"].map(user)]) {
      expect(can(f.s, actor, "applyPlan")).toBe(false);
      expect(suggestPlan(f.s, actor, day, f.now)).toBeNull();
      f.blocked(actor, command(proposal.runs), "not_allowed");
    }
    f.run(owner, command(ownerPlan.runs));
    expect(f.parcel(id).assignee?.kind).toBe("driver");
  });

  it("uses only the dispatcher grant, including for a dispatcher with another role", () => {
    const f = fixture();
    configure(f, dispatch, { roles: ["admin", "dispatcher"], areaIds: ["hebron"] });
    configure(f, other, { areaIds: ["dura"] });
    const visible = submit(f);
    f.run("u-shop-home", { ...create, draft: { ...draft, buyer: { ...draft.buyer, areaId: "dura" } } });
    const hidden = f.s.parcels.at(-1)!;
    const proposal = plan(f);
    expect(ids(proposal)).toEqual([visible]);
    const output = JSON.stringify(proposal);
    for (const privateValue of [hidden.id, other, hidden.buyerToken, hidden.buyer.phone, hidden.shopId,
      f.parcel(visible).buyerToken, f.s.shops[0].payoutAccount.bank]) expect(output).not.toContain(privateValue);
    const injected = [{ driverId: driver, parcelIds: [visible, hidden.id] }];
    expect(execute(f.s, dispatcher, command(injected), f.env).ok).toBe(false);
    f.run(dispatch, command(proposal.runs));
    expect(f.parcel(hidden.id).assignee).toBeNull();
    expect(parcelFor(f.s, user(driver), hidden.id)).toBeNull();
    expect(parcelFor(f.s, user(other), visible)).toBeNull();
    expect(parcelFor(f.s, user(shop), hidden.id)).toBeNull();
  });
});

describe("what can be assigned", () => {
  it("counts every open assignment against the limit, including hidden, held and future stops", () => {
    const f = fixture();
    configure(f, dispatch, { areaIds: ["hebron"] });
    configure(f, driver, { maxStops: 3 });
    configure(f, other, { areaIds: ["dura"] });
    const held = submit(f), future = submit(f, "hebron", { ...window, day: tomorrow });
    const target = submit(f);
    f.run(shop, { ...create, draft: { ...draft, buyer: { ...draft.buyer, areaId: "dura" } } });
    const hidden = f.s.parcels.at(-1)!.id;
    f.run(owner, { type: "assignParcels", assignee: courier(driver), parcelIds: [hidden, held, future] });
    f.run(dispatch, { type: "placeHold", parcelId: held, reason: "other" });
    const proposal = plan(f);
    expect(ids(proposal)).toEqual([]);
    expect(proposal.unassigned).toContainEqual({ parcelId: target, reason: "driver_full" });
    expect(JSON.stringify(proposal)).not.toContain(hidden);
    f.run(shop, { type: "cancelParcel", parcelId: future, reason: "Duplicate" });
    expect(ids(plan(f))).toEqual([target]);
  });

  it("respects driver areas and availability and explains capacity and coverage gaps", () => {
    const f = fixture();
    configure(f, driver, { areaIds: ["hebron"], maxStops: 1 });
    configure(f, other, { areaIds: ["dura"] });
    const first = submit(f), second = submit(f), third = submit(f, "dura"), uncovered = submit(f, "halhul");
    const proposal = plan(f);
    const hebron = proposal.runs.find(r => r.driverId === driver)!;
    expect(hebron).toMatchObject({ load: 1, limit: 1 });
    expect(hebron.parcelIds).toHaveLength(1);
    expect(proposal.runs.find(r => r.driverId === other)?.parcelIds).toEqual([third]);
    const left = [first, second].find(id => !hebron.parcelIds.includes(id));
    expect(proposal.unassigned).toEqual(expect.arrayContaining([
      { parcelId: left, reason: "driver_full" }, { parcelId: uncovered, reason: "no_driver" },
    ]));
    expect(ids(proposal)).toHaveLength(2);
    f.run(dispatch, command(proposal.runs));
    expect(f.parcel(third).assignee).toEqual(courier(other));
    expect(f.parcel(uncovered).assignee).toBeNull();
  });

  it("reserves the only driver covering a second town when the first can use either driver", () => {
    const f = fixture();
    configure(f, driver, { maxStops: 1 });
    configure(f, other, { maxStops: 1, areaIds: ["hebron"] });
    const either = submit(f), restricted = submit(f, "dura");
    const proposal = plan(f);
    expect(proposal.runs.find(r => r.driverId === driver)?.parcelIds).toEqual([restricted]);
    expect(proposal.runs.find(r => r.driverId === other)?.parcelIds).toEqual([either]);
    expect(proposal.unassigned).toEqual([]);
  });

  it("frees the only slot for Dura by moving a Hebron pickup to the other driver", () => {
    const f = fixture();
    configure(f, driver, { maxStops: 1, areaIds: ["dura", "hebron"] });
    configure(f, other, { maxStops: 1, areaIds: ["hebron"] });
    const pickup = submit(f), restricted = submit(f, "dura");
    assign(f, [pickup]);
    const proposal = plan(f);
    expect(proposal.unassigned).toEqual([]);
    expect(proposal.newlyAssigned).toBe(1);
    expect(proposal.runs.find(r => r.driverId === driver)?.parcelIds).toEqual([restricted]);
    expect(proposal.runs.find(r => r.driverId === other)?.parcelIds).toEqual([pickup]);
    for (const excluded of [driver, other]) {
      const partial = suggestPlan(f.s, dispatcher, day, f.now, [excluded])!;
      expect(partial.changed).toBe(false);
      expect(partial.newlyAssigned).toBe(0);
      expect(ids(partial)).toEqual([pickup]);
      expect(partial.runs.find(r => r.driverId === driver)?.parcelIds).toEqual([pickup]);
      const incomplete = command(proposal.runs.filter(r => r.driverId !== excluded));
      expect(execute(f.s, dispatcher, incomplete, f.env).ok).toBe(false);
    }
    const before = f.s;
    f.run(dispatch, command(proposal.runs));
    expect(f.parcel(pickup).assignee).toEqual(courier(other));
    expect(f.parcel(restricted).assignee).toEqual(courier(driver));
    for (const p of before.parcels) {
      expect(f.parcel(p.id).history.at(-1)).toMatchObject({ type: "assigned", by: dispatch });
    }
    expect(f.s.audit.length - before.audit.length).toBe(2);
    expect(f.s.messages.slice(before.messages.length).filter(m => m.template === "driver_assigned").length).toBe(2);
  });

  it("uses capacity freed by a change in driver coverage, even for an earlier order", () => {
    const f = fixture();
    configure(f, driver, { maxStops: 1 });
    configure(f, other, { maxStops: 1, areaIds: ["dura"] });
    const hebron = submit(f), dura = submit(f, "dura");
    assign(f, [dura]);
    f.run(admin, { type: "changeRoles", userId: driver, roles: ["driver"], areaIds: ["hebron"] });
    const proposal = plan(f);
    expect(proposal.unassigned).toEqual([]);
    expect(proposal.runs.map(r => r.load)).toEqual([1, 1]);
    f.run(dispatch, command(proposal.runs));
    expect(f.parcel(hebron).assignee).toEqual(courier(driver));
    expect(f.parcel(dura).assignee).toEqual(courier(other));
  });

  it("recovers a suspended driver's pending pickup while preserving their in-hand work", () => {
    const f = fixture();
    const pickup = submit(f), held = submit(f);
    assign(f, [pickup, held]);
    f.run(driver, { type: "markPickedUp", parcelId: held });
    f.run(admin, { type: "suspendUser", userId: driver });
    const proposal = plan(f);
    expect(proposal.runs).toMatchObject([{ driverId: other, parcelIds: [pickup] }]);
    expect(proposal.unassigned).toContainEqual({ parcelId: held, reason: "no_driver" });
    const before = f.parcel(held);
    f.run(dispatch, command(proposal.runs));
    expect(f.parcel(pickup).assignee).toEqual(courier(other));
    expect(f.parcel(held)).toEqual(before);
  });

  it("swaps two full runs after coverage changes and leaves both slots alone if one driver opts out", () => {
    const f = fixture();
    configure(f, driver, { maxStops: 1 });
    configure(f, other, { maxStops: 1 });
    const hebron = submit(f), dura = submit(f, "dura");
    assign(f, [hebron]);
    assign(f, [dura], other);
    f.run(admin, { type: "changeRoles", userId: driver, roles: ["driver"], areaIds: ["dura"] });
    f.run(admin, { type: "changeRoles", userId: other, roles: ["driver"], areaIds: ["hebron"] });
    const proposal = plan(f);
    expect(proposal.runs.map(r => r.parcelIds)).toEqual([[dura], [hebron]]);
    const partial = suggestPlan(f.s, dispatcher, day, f.now, [driver])!;
    expect(partial.changed).toBe(false);
    expect(ids(partial)).toEqual([]);
    f.run(dispatch, command(proposal.runs));
    expect(f.parcel(hebron).assignee).toEqual(courier(other));
    expect(f.parcel(dura).assignee).toEqual(courier(driver));
    expect(plan(f).changed).toBe(false);
  });

  it("leaves paused areas, holds, failed attempts for dispatch", () => {
    const f = fixture();
    const held = submit(f), paused = submit(f, "dura"), cancelled = submit(f);
    f.run(dispatch, { type: "placeHold", parcelId: held, reason: "road_closed" });
    f.run(dispatch, { type: "pauseArea", areaId: "dura", reason: "Snow" });
    f.run(shop, { type: "cancelParcel", parcelId: cancelled, reason: "Cancelled" });
    const failed = f.out();
    f.run(driver, { type: "reportFailure", parcelId: failed, reason: "no_answer", owner: "dispatch" });
    f.run(shop, { ...create, draft: { ...draft, invoiceNumber: "new" } });
    const submitted = f.s.parcels.at(-1)!.id;
    const proposal = plan(f);
    expect(ids(proposal)).toEqual([submitted]);
    expect(proposal.changed).toBe(true);
    expect(proposal.unassigned).toEqual(expect.arrayContaining([
      { parcelId: paused, reason: "area_unavailable" }, { parcelId: held, reason: "road_closed" },
      { parcelId: failed, reason: "attempt_failed" },
    ]));
    expect(JSON.stringify(proposal)).not.toContain(cancelled);
    for (const parcelId of [held, paused, cancelled, failed]) {
      const bad = command([{ driverId: other, parcelIds: [parcelId] }]);
      expect(execute(f.s, dispatcher, bad, f.env).ok).toBe(false);
    }
  });

  it("carries overdue parcels forward, excludes later bookings and leaves carrier work alone", () => {
    const f = fixture();
    const late = submit(f), carrier = submit(f), later = submit(f, "hebron", { ...window, day: "2026-12-27" });
    f.run(dispatch, { type: "assignParcels", parcelIds: [carrier], assignee: { kind: "carrier" } });
    f.now.setUTCDate(f.now.getUTCDate() + 1);
    const proposal = suggestPlan(f.s, dispatcher, tomorrow, f.now)!;
    expect(ids(proposal)).toEqual([late]);
    expect(proposal.runs.find(r => r.parcelIds.includes(late))?.after.late).toBe(1);
    expect(proposal.unassigned).toEqual([]);
    f.run(dispatch, { ...command(proposal.runs), day: tomorrow });
    expect(f.parcel(carrier).assignee).toEqual({ kind: "carrier" });
    expect(f.parcel(later).assignee).toBeNull();
  });

  it("reports inactive areas and missing windows without attempting either assignment", () => {
    const f = fixture();
    const inactive = submit(f), missing = submit(f, "dura");
    const state = structuredClone(f.s);
    state.areas.find(a => a.id === "hebron")!.active = false;
    state.parcels.find(p => p.id === missing)!.window = null;
    const proposal = suggestPlan(freeze(state), dispatcher, day, f.now)!;
    expect(proposal.unassigned).toEqual([
      { parcelId: inactive, reason: "area_unavailable" }, { parcelId: missing, reason: "missing_window" },
    ]);
    expect(proposal.changed).toBe(false);
  });
});

describe("routes", () => {
  it("keeps the pickup due now ahead of an immediate offer that would make it late", () => {
    const f = fixture();
    f.run(driver, { type: "setOnline", online: true });
    const { lat, lng } = f.s.areas[0].center;
    const pickupAt = day + "T10:02:00Z";
    const booked = waiting(f, shop, { pickupAt, pickup: { once: {
      name: draft.buyer.locality, landmark: "", at: { lat: lat + 0.043, lng },
    } } });
    assign(f, [booked]);
    f.now.setTime(Date.parse(pickupAt));
    const immediate = waiting(f);
    f.run(driver, { type: "acceptOffer", ...f.offer(driver, immediate) });
    const run = runFor(f.s, user(driver), driver, day, f.now)!;
    expect(run.points[0]).toMatchObject({ kind: "shop", parcelIds: [booked] });
    expect(plan(f).runs[0].before.late).toBe(0);
  });

  it("protects a scheduled pickup at and after its due time, including when adding a stop", () => {
    const f = fixture();
    configure(f, other, { status: "suspended" });
    const { lat, lng } = f.s.areas[0].center;
    const at = day + "T10:02:00Z";
    const book = (offset: number) => waiting(f, shop, { pickupAt: at,
      pickup: { once: { name: draft.buyer.locality, landmark: "", at: { lat: lat + offset, lng } } } });
    // Either pickup is 13 minutes away. Taking both would break the 15-minute allowance.
    const first = book(0.043);
    assign(f, [first]);
    const otherSide = book(-0.043);
    f.now.setTime(Date.parse(at));
    expect(plan(f).runs[0].parcelIds).toEqual([first]);
    expect(plan(f).unassigned).toContainEqual({ parcelId: otherSide, reason: "needs_review" });
    f.now.setUTCMinutes(5);
    expect(plan(f).runs[0].stops[0]).toMatchObject({ kind: "shop", parcelIds: [first], late: true });
  });

  it("balances new stops deterministically, and leaves a balanced plan alone", () => {
    const f = fixture();
    const all = Array.from({ length: 8 }, () => submit(f));
    const proposal = plan(f);
    expect(plan(f)).toEqual(proposal);
    expect(ids(proposal).sort()).toEqual(all);
    expect(proposal.runs.map(r => r.load)).toEqual([4, 4]);
    for (const run of proposal.runs) expect(run.newParcelIds).toEqual(run.parcelIds);
    f.run(dispatch, command(proposal.runs));
    expect(plan(f).changed).toBe(false);
    for (const run of proposal.runs) {
      expect(runFor(f.s, user(run.driverId), run.driverId, day, f.now)?.load.open).toBe(4);
    }
  });

  it("keeps custody and puts a pickup before the next delivery", () => {
    const f = fixture();
    configure(f, other, { status: "suspended" });
    const picked = submit(f), next = submit(f);
    assign(f, [picked]);
    f.run(driver, { type: "markPickedUp", parcelId: picked });
    const proposal = plan(f);
    expect(proposal.runs).toMatchObject([{ driverId: driver, newParcelIds: [next] }]);
    expect(proposal.runs[0].stops.map(s => s.kind)).toEqual(["shop", "delivery", "delivery"]);
    expect(proposal.runs[0].stops[0].parcelIds).toEqual([next]);
    f.run(dispatch, command(proposal.runs));
    expect(nextStep(f.parcel(picked))).toBe("start_delivery");
    expect(f.parcel(picked).holder).toEqual(courier(driver));
    expect(f.parcel(next).holder).toEqual({ kind: "shop" });
    const run = runFor(f.s, user(driver), driver, day, f.now)!;
    expect(run.points.filter(p => !p.doneAt).map(p => p.kind)).toEqual(proposal.runs[0].stops.map(s => s.kind));
  });

  it("shortens an out-and-back detour without moving in-hand parcels to the idle driver", () => {
    const f = fixture();
    const far = onRoad(f, 0.03), near = onRoad(f, 0.001), middle = onRoad(f, 0.01);
    const proposal = plan(f);
    const run = proposal.runs.find(r => r.driverId === driver)!;
    expect(run.parcelIds).toEqual([near, middle, far]);
    expect(run.newParcelIds).toEqual([]);
    expect(run.after.distanceKm).toBeLessThan(run.before.distanceKm);
    expect(proposal.savedKm).toBeCloseTo(run.before.distanceKm - run.after.distanceKm, 1);
    expect(Date.parse(run.after.finishAt)).toBeLessThan(Date.parse(run.before.finishAt));
    const wrong = command([{ driverId: other, parcelIds: [near, middle, far] }]);
    expect(execute(f.s, dispatcher, wrong, f.env).ok).toBe(false);
    f.run(dispatch, command(proposal.runs));
    const actual = runFor(f.s, user(driver), driver, day, f.now)!;
    expect(actual.deliveries.map(p => p.id)).toEqual(run.parcelIds);
    expect(actual.deliveries.every(p => p.holder.kind === "driver" && p.holder.userId === driver)).toBe(true);
    expect(plan(f).changed).toBe(false);
  });

  it("waits for the opening in Hebron and avoids making a nearby urgent delivery late", () => {
    const f = fixture();
    const later = onRoad(f, 0.001), urgent = onRoad(f, 0.008);
    f.run(dispatch, { type: "changeWindow", parcelId: urgent, window: { ...window, from: "12:00" } });
    f.run(dispatch, { type: "changeWindow", parcelId: later, window: { day, from: "15:00", to: "17:00" } });
    const proposal = plan(f);
    const run = proposal.runs.find(r => r.driverId === driver)!;
    expect(run.parcelIds).toEqual([urgent, later]);
    expect(run.before.late).toBe(1);
    expect(run.after.late).toBe(0);
    expect(proposal.fewerLate).toBe(1);
    expect(Date.parse(run.after.finishAt)).toBeGreaterThanOrEqual(Date.parse(day + "T13:00:00Z"));
  });

  it("uses the area's center when a delivery pin is missing", () => {
    const f = fixture();
    f.out();
    const fallback = plan(f).runs.find(r => r.driverId === driver)!;
    expect(fallback.after.distanceKm).toBe(0);
    const pinned = structuredClone(f.s);
    pinned.parcels[0].buyer.mapPin = pinned.areas[0].center;
    const exact = suggestPlan(pinned, dispatcher, day, f.now)!.runs.find(r => r.driverId === driver)!;
    expect(fallback.after).toEqual(exact.after);
    expect(fallback.changed).toBe(false);
  });

  it("uses a known town centre consistently in the proposal and driver map", () => {
    const f = fixture();
    const locality = f.s.areas[0].localities.find(t => t.en === "Ein Sara")!;
    f.out({ ...draft, buyer: { ...draft.buyer, locality } });
    const centre = { lat: 31.542, lng: 35.093 };
    const run = runFor(f.s, user(driver), driver, day, f.now)!;
    expect(run.points.at(-1)?.at).toEqual(centre);
    const pinned = structuredClone(f.s);
    pinned.parcels[0].buyer.mapPin = centre;
    expect(plan(f).runs[0].after).toEqual(suggestPlan(pinned, dispatcher, day, f.now)!.runs[0].after);
  });

  it("estimates road distance and service time from the driver's current position", () => {
    const f = fixture();
    const { lat, lng } = f.s.areas[0].center;
    onRoad(f, 0.02);
    f.run(driver, { type: "shareLocation", source: "pretend", at: { lat: lat + 0.01, lng: lng + 0.02 } });
    const run = plan(f).runs[0];
    // 0.01° of latitude is ~1.11 km. At 1.35× and 30 km/h this takes ~3 min, plus 5 at the door.
    expect(run.after.distanceKm).toBeCloseTo(1.5, 2);
    expect((Date.parse(run.stops[0].at) - +f.now) / 60000).toBeCloseTo(3, 2);
    expect((Date.parse(run.after.finishAt) - +f.now) / 60000).toBeCloseTo(8, 2);
    expect(run.before).toEqual(run.after);
  });

  it("balances heavily uneven assignments, moving only parcels still at a handoff", () => {
    const f = fixture();
    const all = Array.from({ length: 6 }, () => submit(f));
    assign(f, all);
    f.run(driver, { type: "markPickedUp", parcelId: all[0] });
    const proposal = plan(f);
    const first = proposal.runs.find(r => r.driverId === driver)!;
    const second = proposal.runs.find(r => r.driverId === other)!;
    expect(first.parcelIds).toContain(all[0]);
    expect(Math.abs(first.load - second.load)).toBeLessThan(3);
    expect(second.newParcelIds).toEqual(second.parcelIds);
    expect(proposal.newlyAssigned).toBe(0);
    f.run(dispatch, command(proposal.runs));
    for (const id of second.parcelIds) expect(f.parcel(id).assignee).toEqual(courier(other));
    expect(plan(f).changed).toBe(false);
  });

  it("balances across overlapping areas in a single proposal", () => {
    const f = fixture();
    configure(f, driver, { areaIds: ["hebron"] });
    configure(f, "u-suspended", { status: "active", areaIds: ["bethlehem"] });
    assign(f, Array.from({ length: 5 }, () => submit(f)));
    assign(f, Array.from({ length: 3 }, () => submit(f, "bethlehem")), other);
    const proposal = plan(f);
    expect(proposal.runs.find(r => r.driverId === driver)!.load).toBeLessThan(5);
    expect(proposal.runs.find(r => r.driverId === "u-suspended")!.load).toBeGreaterThan(0);
    f.run(dispatch, command(proposal.runs));
    expect(plan(f).changed).toBe(false);
  });
});

describe("using the plan", () => {
  it("leaves an already good assignment untouched, even on explicit acceptance", () => {
    const f = fixture();
    const id = submit(f);
    assign(f, [id], other);
    const before = f.s;
    const proposal = plan(f);
    expect(proposal.changed).toBe(false);
    expect(proposal.runs).toMatchObject([{ driverId: other, changed: false, parcelIds: [id] }]);
    expect(f.run(dispatch, command(proposal.runs))).toEqual(before);
  });

  it("writes assignment history once per changed parcel and sends one message and audit per changed driver", () => {
    const f = fixture();
    configure(f, driver, { areaIds: ["hebron"] });
    configure(f, other, { areaIds: ["dura"] });
    const existing = submit(f, "dura");
    assign(f, [existing], other);
    const one = submit(f), two = submit(f);
    const proposal = plan(f);
    const before = f.s;
    const runs = proposal.runs.map(({ driverId, parcelIds }) => ({ driverId, parcelIds }));
    f.run(dispatch, command(runs));
    expect(f.s.audit.slice(before.audit.length)).toMatchObject([{ by: dispatch, action: "assignParcels" }]);
    expect(f.s.messages.slice(before.messages.length).filter(m => m.template === "driver_assigned")).toMatchObject([{
      template: "driver_assigned", to: { kind: "driver", address: f.s.users.find(u => u.id === driver)!.phone },
      values: { count: "2", parcelIds: [one, two].join(", "), windows: [day + " 12:00-15:00", day + " 12:00-15:00"].join(", ") },
    }]);
    expect(f.parcel(existing)).toEqual(before.parcels[0]);
    for (const id of [one, two]) {
      expect(f.parcel(id).history.filter(e => e.type === "assigned")).toMatchObject([{ by: dispatch }]);
    }
  });

  it("rejects a stale second driver atomically, even when a window edit leaves the same order", () => {
    const f = fixture();
    configure(f, driver, { areaIds: ["hebron"] });
    configure(f, other, { areaIds: ["dura"] });
    submit(f);
    submit(f, "dura");
    const proposal = plan(f);
    const parcelId = proposal.runs[1].parcelIds[0];
    f.run(shop, { type: "editParcel", parcelId, draft: { ...draft, pickupAt: day + "T11:00:00Z" } });
    expect(ids(plan(f))).toEqual(ids(proposal));
    const before = structuredClone(f.s);
    expect(execute(freeze(f.s), dispatcher, command(proposal.runs), f.env)).toMatchObject({
      ok: false, error: { code: "wrong_status", field: "plan" },
    });
    expect(f.s).toEqual(before);
    f.run(dispatch, { type: "placeHold", parcelId, reason: "other" });
    const plain = proposal.runs.map(({ driverId, parcelIds }) => ({ driverId, parcelIds }));
    expect(execute(freeze(f.s), dispatcher, command(plain), f.env)).toMatchObject({
      ok: false, error: { code: "wrong_status", field: "plan" },
    });
    expect(f.s.parcels.every(p => p.assignee === null)).toBe(true);
  });

  it("rejects duplicate drivers, duplicate parcels within and across runs and a replaced driver", () => {
    const f = fixture();
    submit(f);
    submit(f);
    const [a, b] = plan(f).runs;
    for (const runs of [[a, a], [a, { ...b, parcelIds: a.parcelIds }],
      [a, { ...b, parcelIds: [...b.parcelIds, ...b.parcelIds] }], [a, { ...b, driverId: "u-suspended" }]]) {
      expect(execute(f.s, dispatcher, command(runs), f.env).ok).toBe(false);
    }
  });

  it.each([driver, other])("keeps the other three assignments when %s is left out", excluded => {
    const f = fixture();
    const all = Array.from({ length: 6 }, () => submit(f));
    const selected = plan(f).runs.find(r => r.driverId !== excluded)!;
    expect(selected.parcelIds).toHaveLength(3);
    const partial = suggestPlan(f.s, dispatcher, day, f.now, [excluded])!;
    expect(ids(partial)).toEqual(selected.parcelIds);
    expect(partial.newlyAssigned).toBe(3);
    f.run(dispatch, command([{ driverId: selected.driverId, parcelIds: selected.parcelIds }]));
    for (const id of all) {
      expect(f.parcel(id).assignee).toEqual(selected.parcelIds.includes(id) ? courier(selected.driverId) : null);
    }
  });

  it.each([driver, other])("lets dispatch leave %s's seed run untouched", excluded => {
    const f = fixture(true);
    const before = freeze(f.s);
    expect(plan(f).runs.filter(r => r.changed)).toHaveLength(3);
    const partial = suggestPlan(before, dispatcher, day, f.now, [excluded])!;
    const changes = partial.runs.filter(r => r.changed);
    expect(changes).toHaveLength(2);
    expect(changes.map(r => r.driverId)).not.toContain(excluded);
    f.run(dispatch, command(changes));
    for (const p of before.parcels.filter(p => p.assignee?.kind === "driver" && p.assignee.userId === excluded)) {
      expect(f.parcel(p.id)).toEqual(p);
    }
    expect(f.s.audit.length - before.audit.length).toBe(2);
    expect(f.s.messages.slice(before.messages.length).filter(m => m.template === "driver_assigned").length).toBe(2);
  });

  it.each(["2026-12-25T22:05:00Z", "2026-07-02T19:45:00Z"])("suggests a usable plan for the seed at %s", iso => {
    const now = new Date(iso);
    let seq = 0;
    const state = createSeedState({ now: () => now, newId: () => "plan-" + ++seq });
    const result = suggestPlan(freeze(state), dispatcher, dayOf(now), now)!;
    expect(result.runs.filter(run => run.changed)).toHaveLength(3);
    expect(result.newlyAssigned).toBeGreaterThan(0);
  });

  it("covers the seed's actionable work once and updates the board and every driver together", () => {
    const f = fixture(true);
    const before = freeze(f.s);
    const proposal = plan(f);
    const available = before.parcels.filter(p => p.status === "submitted" && !p.hold && p.window!.day <= day);
    expect(proposal.newlyAssigned).toBe(available.length);
    expect(proposal.newlyAssigned).toBeGreaterThan(0);
    expect(new Set(ids(proposal)).size).toBe(ids(proposal).length);
    f.run(dispatch, command(proposal.runs));
    const board = dayBoard(f.s, dispatcher, day, f.now)!;
    for (const p of available) expect(board.unassigned.map(x => x.id)).not.toContain(p.id);
    for (const run of proposal.runs) {
      const live = runFor(f.s, user(run.driverId), run.driverId, day, f.now)!;
      const future = f.s.parcels.filter(p => p.assignee?.kind === "driver" && p.assignee.userId === run.driverId &&
        p.status === "confirmed" && p.window!.day > day);
      expect(live.load.open + future.length).toBe(run.load);
      expect(live.load.open).toBeLessThanOrEqual(live.load.max!);
      const assigned = [...live.pickups.flatMap(p => p.parcels), ...live.deliveries, ...live.returns];
      expect(assigned.sort((a, b) => a.stopOrder! - b.stopOrder!).map(p => p.id)).toEqual(run.parcelIds);
    }
    expect(f.s.audit.length - before.audit.length).toBe(3);
    expect(f.s.messages.slice(before.messages.length).filter(m => m.template === "driver_assigned").length).toBe(3);
    expect(plan(f).changed).toBe(false);
  });
});

it("plans 200 different addresses for 10 drivers in under 100 ms", () => {
  const f = fixture();
  const source = f.parcel(submit(f));
  const template = f.s.users.find(u => u.id === driver)!;
  const drivers = Array.from({ length: 10 }, (_, i) => ({ ...template, id: "test-driver-" + i }));
  const users = [...f.s.users.filter(u => !u.roles.includes("driver")), ...drivers];
  const parcels = Array.from({ length: 200 }, (_, i) => {
    const area = f.s.areas[i % f.s.areas.length];
    const mapPin = { lat: area.center.lat + i % 13 / 1000, lng: area.center.lng + i % 19 / 1000 };
    return { ...source, id: "ABU-" + i, shopId: f.s.shops[i % f.s.shops.length].id,
      buyer: { ...source.buyer, areaId: area.id, locality: area.name, mapPin } };
  });
  const state = freeze({ ...f.s, users, parcels });
  const read = () => suggestPlan(state, dispatcher, day, f.now)!;
  expect(read().runs.map(run => run.load)).toEqual(Array(10).fill(20));
  // Use the median to tolerate a collector pause or another test worker taking the CPU.
  const timings = Array.from({ length: 5 }, () => {
    const start = performance.now();
    read();
    return performance.now() - start;
  });
  expect(timings.sort((a, b) => a - b)[2]).toBeLessThan(100);
});
