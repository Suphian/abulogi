import { expect, it } from "vitest";
import {
  admin, approver, create, dispatch, draft, driver, finance, fixture, freeze, other, owner,
  proof, receipt, shop, user, window,
} from "./fixtures";
import {
  createSeedState, dayBoard, dayOf, driverLocationsFor, exceptionsFor, ownerReport, parcelFor, runFor,
  type Actor, type DayBoard, type Parcel, type RunView,
} from "./index";

const day = window.day;
const dispatcher = user(dispatch);
const parcelId = "ABU-1", parcelIds = [parcelId];
type Fixture = ReturnType<typeof fixture>;

function confirm(f: Fixture, merchant = shop, areaId = "hebron", pin = false) {
  const id = "ABU-" + f.s.nextParcelNumber;
  const buyer = { ...draft.buyer, areaId, mapPin: pin ? { lat: 31.53123, lng: 35.10123 } : undefined };
  f.run(merchant, { ...create, submitKey: id, draft: { ...draft, invoiceNumber: id, buyer } });
  f.run(dispatch, { type: "confirmParcel", parcelId: id, window });
  return id;
}

function assign(f: Fixture, ids: string[], userId = driver) {
  f.run(dispatch, { type: "assignParcels", parcelIds: ids, assignee: { kind: "driver", userId } });
}

function run(f: Fixture, id = driver) {
  return runFor(f.s, user(id), id, day, f.now)!;
}

function placed(b: DayBoard) {
  return [...b.toCheck, ...b.toPickUp, ...b.collected, ...b.atHub.map(h => h.parcel), ...b.onTheWay, ...b.problems];
}

function checkPoints(r: RunView) {
  const current = r.points.find(x => x.state !== "done");
  expect(r.points.filter(x => x.state === "current")).toEqual(current ? [current] : []);
  expect(r.points.every(x => (x.state === "done") === !!x.doneAt)).toBe(true);
  expect(new Set(r.points.map(x => x.key)).size).toBe(r.points.length);
  expect(r.done).toBe(r.points.filter(x => x.state === "done").length);
  expect(r.done + r.left).toBe(r.points.length);
  const kinds = ["shop", "hub", "delivery", "return"];
  const order = r.points.map(x => Math.min(2, kinds.indexOf(x.kind)));
  expect(order).toEqual([...order].sort());
}

it("groups shops once, keeps missing pins, then visits the hub and interleaves returns in stop order", () => {
  const f = fixture();
  delete f.s.shops[0].pickupPlaces![0].at;
  const one = confirm(f, shop, "hebron", true);
  const two = confirm(f, "u-shop-phones");
  const three = confirm(f), four = confirm(f);
  const five = confirm(f, "u-shop-home"), six = confirm(f);
  assign(f, [one, two, three, four, five, six]);
  for (const parcelId of [one, two, three]) f.run(driver, { type: "markPickedUp", parcelId });
  f.run(driver, { type: "arriveAtHub", parcelIds: [one, two, three] });
  f.run(driver, { type: "startDelivery", parcelIds: [one, two, three] });
  f.run(dispatch, { type: "startReturn", parcelId: two, reason: "Exchange" });
  f.run(dispatch, { type: "reorderStops", driverId: driver, parcelIds: [three, two, one] });
  const r = run(f);
  expect(r.pickups.map(group => group.parcels.map(p => p.id))).toEqual([[four, six], [five]]);
  expect(r.pickups[0].shop.payoutAccount.bank).toBe("");
  expect(r.deliveries.map(p => p.id)).toEqual([three, one]);
  expect(r.returns.map(p => p.id)).toEqual([two]);
  expect(r.points.filter(x => x.kind === "shop")).toHaveLength(3);
  expect(r.points[0]).toMatchObject({ kind: "shop", at: null, state: "current", parcelIds: [three, one, four, six] });
  expect(r.points.slice(-4)).toMatchObject([
    { kind: "hub", at: f.s.settings.hub.at },
    { kind: "delivery", at: f.s.areas[0].center, parcelIds: [three] },
    { kind: "return", at: f.s.shops[1].at, parcelIds: [two] },
    { kind: "delivery", at: f.parcel(one).buyer.mapPin, parcelIds: [one] },
  ]);
  expect(r.load).toEqual({ open: 6, max: 20 });
  expect(r.toCollectAgorot).toBe(5 * 15000);
  checkPoints(r);
});

it("validates shop coordinates before putting them on a route", () => {
  const f = fixture();
  f.blocked(admin, { type: "saveShop", shop: { ...f.s.shops[0], at: { lat: 91, lng: 35 } } }, "missing_field");
  const at = { lat: 31.537, lng: 35.1 };
  // This shop has no list of its own, so the office's pin is where drivers go.
  f.run(admin, { type: "saveShop", shop: { ...f.s.shops[2], at } });
  assign(f, [confirm(f, "u-shop-home")]);
  expect(run(f).points[0].at).toEqual(at);
});

it("uses the last open window in Hebron summer time, excluding later finished stops", () => {
  const f = fixture();
  f.now.setTime(Date.parse("2026-07-01T07:00:00Z"));
  const today = dayOf(f.now);
  for (const [n, to] of ["12:00", "16:00", "14:00"].entries()) {
    const parcelId = "ABU-" + (n + 1);
    f.run(shop, { ...create, submitKey: parcelId, draft: { ...draft, invoiceNumber: parcelId } });
    f.run(dispatch, { type: "confirmParcel", parcelId, window: { ...window, day: today, to } });
    assign(f, [parcelId]);
  }
  const end = () => runFor(f.s, user(driver), driver, today, f.now)?.expectedEnd;
  expect(end()).toBe("2026-07-01T13:00:00.000Z");
  f.run(shop, { type: "cancelParcel", parcelId: "ABU-2", reason: "Duplicate" });
  expect(end()).toBe("2026-07-01T11:00:00.000Z");
});

it("moves the current point from pickup through hub and delivery and keeps only this driver's work", () => {
  const f = fixture();
  confirm(f, shop, "hebron", true);
  assign(f, parcelIds);
  expect(run(f)).toMatchObject({ timing: "not_started", startedAt: null, expectedEnd: "2026-12-25T11:00:00.000Z" });
  f.run(driver, { type: "markPickedUp", parcelId });
  expect(run(f).points.map(x => x.state)).toEqual(["done", "current", "next"]);
  f.now.setTime(+f.now + 60000);
  f.run(dispatch, { type: "arriveAtHub", parcelIds });
  const hubAt = f.now.toISOString();
  assign(f, parcelIds, other);
  const pickup = run(f);
  expect(pickup.points.map(p => p.kind)).toEqual(["shop", "hub"]);
  expect(pickup.points[1].doneAt).toBe(hubAt);
  expect(pickup).toMatchObject({ left: 0, timing: "finished", load: { open: 0 }, toCollectAgorot: 0 });
  expect(run(f, other).points.map(p => p.kind)).toEqual(["hub", "delivery"]);
  expect(run(f, other).points[0].state).toBe("current");
  f.now.setTime(+f.now + 60000);
  f.run(other, { type: "startDelivery", parcelIds });
  expect(run(f, other)).toMatchObject({ startedAt: f.now.toISOString(), timing: "on_time", left: 1 });
  expect(run(f, other).points[1]).toMatchObject({ state: "current", at: f.parcel().buyer.mapPin });
  f.run(other, { type: "completeDelivery", parcelId, ...proof, receipt });
  expect(run(f, other)).toMatchObject({ timing: "finished", expectedEnd: null, inHandAgorot: 15000, left: 0 });
  expect(parcelFor(f.s, user(driver), parcelId)).toBeNull();
  expect(parcelFor(f.s, user(other), parcelId)?.buyer.phone).toBe("");
  for (const id of [driver, other]) {
    const r = run(f, id);
    checkPoints(r);
    expect(r.doneToday.map(p => p.id)).toEqual(parcelIds);
    const serialized = JSON.stringify(r);
    for (const detail of [draft.buyer.name, f.parcel().buyer.phone, draft.buyer.landmark, proof.signaturePath,
      f.parcel().buyerToken, "31.53123", "35.10123"]) expect(serialized).not.toContain(detail);
    const tomorrow = new Date("2026-12-25T22:01:00Z");
    expect(runFor(f.s, user(id), id, dayOf(tomorrow), tomorrow)?.doneToday).toEqual([]);
  }
  expect(run(f).doneToday[0].entries).toEqual([]);
  expect(runFor(f.s, dispatcher, other, day, f.now)?.points.at(-1)?.at).toEqual(f.parcel().buyer.mapPin);
});

it("applies location grants, area limits and the driver's own-run exception to every part of a run", () => {
  const f = fixture(true);
  const s = freeze(f.s);
  const buyer: Actor = { kind: "buyer", token: s.parcels[0].buyerToken };
  for (const a of [buyer, ...[shop, finance, approver, "u-suspended", "unknown"].map(user)]) {
    expect(dayBoard(s, a, day, f.now)).toBeNull();
    for (const id of [driver, other, null]) expect(runFor(s, a, id, day, f.now)).toBeNull();
  }
  expect(dayBoard(s, user(driver), day, f.now)).toBeNull();
  expect(runFor(s, user(driver), other, day, f.now)).toBeNull();
  expect(runFor(s, user(driver), null, day, f.now)).toBeNull();
  expect(run(f).position?.userId).toBe(driver);
  expect(runFor(s, dispatcher, "unknown", day, f.now)).toBeNull();
  for (const a of [dispatcher, user(admin), user(owner)]) {
    const b = dayBoard(s, a, day, f.now)!;
    expect(b.runs).toHaveLength(3);
    for (const id of [driver, other, null]) expect(b.runs).toContainEqual(runFor(s, a, id, day, f.now));
    expect(runFor(s, a, null, day, f.now)).toMatchObject({ who: { kind: "carrier" }, position: null,
      load: { max: null }, inHandAgorot: 11800 });
  }
  const limited = { ...s, users: s.users.map(u => u.id === dispatch ? { ...u, areaIds: ["bethlehem"] } : u) };
  const board = dayBoard(limited, dispatcher, day, f.now)!;
  expect(board.areas.map(x => x.area.id)).toEqual(["bethlehem"]);
  const locations = driverLocationsFor(limited, dispatcher);
  expect(board.runs.flatMap(r => r.position ?? [])).toEqual(locations);
  const output = JSON.stringify(board);
  for (const p of s.parcels.filter(p => p.buyer.areaId !== "bethlehem")) expect(output).not.toContain(p.id);
  const empty = { ...s, users: s.users.map(u => u.id === dispatch ? { ...u, areaIds: ["yatta"] } : u) };
  expect(runFor(empty, dispatcher, driver, day, f.now)).toBeNull();
  expect(dayBoard(empty, dispatcher, day, f.now)?.runs.every(r => r.who.kind === "carrier")).toBe(true);
});

it.each(["checkpoint", "road_closed", "running_late"] as const)("shares the lateness rule for %s and expired windows", kind => {
  const f = fixture();
  f.out();
  f.run(driver, { type: "sendDriverUpdate", parcelIds, update: { kind, minutesLate: 15 } });
  function counts(expected: number) {
    const b = dayBoard(f.s, dispatcher, day, f.now)!;
    expect(b.late).toHaveLength(expected);
    expect(run(f).late).toBe(expected);
    expect(exceptionsFor(f.s, dispatcher, f.now).filter(e => e.kind === "late")).toHaveLength(expected);
  }
  counts(kind === "running_late" ? 0 : 1);
  expect(run(f).latestUpdate).toEqual({ at: f.now.toISOString(), update: { kind, minutesLate: 15 } });
  f.now.setTime(Date.parse("2026-12-25T11:00:01Z"));
  counts(1);
  expect(run(f).timing).toBe("late");
  f.run(driver, { type: "completeDelivery", parcelId, ...proof, receipt });
  counts(0);
});

it("counts each open parcel once, carrying unfinished work over midnight and counting capacity by booking day", () => {
  const f = fixture();
  const one = confirm(f), two = confirm(f), three = confirm(f);
  assign(f, [one, two]);
  f.run(driver, { type: "markPickedUp", parcelId: one });
  f.run(driver, { type: "arriveAtHub", parcelIds: [one] });
  f.run(dispatch, { type: "placeHold", parcelId: one, reason: "road_closed" });
  f.run(shop, { ...create, submitKey: "four", draft: { ...draft, invoiceNumber: "four" } });
  f.now.setTime(Date.parse("2026-12-25T22:01:00Z"));
  const b = dayBoard(f.s, dispatcher, dayOf(f.now), f.now)!;
  expect(placed(b).map(p => p.id).sort()).toEqual(f.s.parcels.map(p => p.id));
  expect(b.areas[0].planned).toBe(0);
  expect(b.late).toHaveLength(3);
  expect(b.unassigned.map(p => p.id)).toEqual([three]);
  expect(b.problems.map(p => p.id)).toEqual([one]);
  expect(b.atHub).toEqual([]);
});

it("keeps early pickups in the live flow without charging today's area capacity", () => {
  const f = fixture();
  confirm(f);
  f.run(dispatch, { type: "changeWindow", parcelId, window: { ...window, day: "2026-12-26" } });
  assign(f, parcelIds);
  f.run(driver, { type: "markPickedUp", parcelId });
  const b = dayBoard(f.s, dispatcher, day, f.now)!;
  expect(ids(placed(b))).toEqual(parcelIds);
  expect(b.areas[0].planned).toBe(0);
  expect(run(f).points.find(p => p.state === "current")?.kind).toBe("hub");
  expect(run(f).expectedEnd).toBeNull();
  expect(dayBoard(f.s, dispatcher, "2026-12-26", f.now)?.areas[0].planned).toBe(1);
});

function ids(ps: Parcel[]) {
  return ps.map(p => p.id).sort();
}

it.each(["2026-12-25T10:00:00Z", "2026-07-02T19:45:00Z", "2026-07-02T21:00:00Z"])(
  "seeds a usable map, two-leg trips, a four-parcel pickup and distinct hub waits at %s", iso => {
    let i = 0;
    const now = new Date(iso);
    const s = createSeedState({ now: () => now, newId: () => "demo-" + ++i });
    const b = dayBoard(s, dispatcher, dayOf(now), now)!;
    const open = s.parcels.filter(p => !["delivered", "returned", "cancelled"].includes(p.status));
    expect(ids(placed(b))).toEqual(ids(open));
    expect([b.toCheck, b.toPickUp, b.collected, b.atHub, b.onTheWay, b.problems].every(list => list.length)).toBe(true);
    expect(b.problems.some(p => p.status === "attempt_failed" && p.holder.kind === "hub")).toBe(true);
    expect(new Set(b.atHub.map(h => h.since)).size).toBeGreaterThan(1);
    expect(b.atHub.every(h => h.parcel.holderSince === h.since)).toBe(true);
    expect(b.runs.some(r => r.pickups.some(g => g.parcels.length === 4))).toBe(true);
    expect(b.runs.some(r => r.points.some(p => p.kind === "shop" && !p.doneAt && p.parcelIds.length === 4))).toBe(true);
    expect(s.shops.every(shop => shop.at)).toBe(true);
    expect(s.parcels.filter(p => p.buyer.mapPin).length).toBeGreaterThan(s.parcels.length / 2);
    const swaps = s.parcels.filter(p => {
      const pickup = p.history.find(e => e.type === "picked_up")?.holder;
      return p.status === "delivered" && p.assignee?.kind === "driver" &&
        pickup?.kind === "driver" && pickup.userId !== p.assignee.userId;
    });
    expect(swaps.length).toBeGreaterThanOrEqual(2);
    for (const r of b.runs) {
      checkPoints(r);
      if (r.who.kind === "driver") {
        expect(r.who.user.vehicle?.plate).toBeTruthy();
        expect(r.position).toMatchObject({ source: "pretend", userId: r.who.user.id });
        expect(r.points.some(x => x.at && Math.hypot(x.at.lat - r.position!.lat, x.at.lng - r.position!.lng) < 0.03))
          .toBe(true);
      }
    }
  },
);

it("reports the median elapsed hours and each area's booked load over the inclusive date range", () => {
  const f = fixture();
  const report = (to = day) => ownerReport(f.s, user(owner), day, to)!;
  expect(report().medianHoursToDeliver).toBeNull();
  const orders = [1, 2, 3].map(n => f.out({ ...draft, invoiceNumber: "test-" + n }));
  confirm(f);
  const cancelled = confirm(f);
  f.run(shop, { type: "cancelParcel", parcelId: cancelled, reason: "Duplicate" });
  const start = +f.now;
  for (const [i, hours] of [0.5, 2, 8].entries()) {
    f.now.setTime(start + hours * 3600000);
    f.run(driver, { type: "completeDelivery", parcelId: orders[i], ...proof, receipt: { ...receipt, number: "R" + i } });
    expect(report().medianHoursToDeliver).toBe([0.5, 1.25, 2][i]);
  }
  expect(report().byArea[0]).toMatchObject({ delivered: 3, load: 4, capacity: 45 });
  expect(report().byArea[1]).toMatchObject({ delivered: 0, load: 0, capacity: 45 });
  expect(report("2026-12-26").byArea[0]).toMatchObject({ load: 4, capacity: 90 });
  expect(dayBoard(f.s, dispatcher, day, f.now)?.areas[0]).toMatchObject({ delivered: 3, planned: 4, capacity: 45 });
});
