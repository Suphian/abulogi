import { expect, it } from "vitest";
import {
  admin, approver, create, dispatch, draft, driver, finance, fixture, freeze, other, owner,
  proof, receipt, shop, user, waiting, window,
} from "./fixtures";
import {
  createSeedState, dayBoard, dayOf, driverLocationsFor, exceptionsFor, ownerReport, parcelFor, runFor, suggestPlan,
  type Actor, type DayBoard, type Parcel, type RunView,
} from "./index";

const day = window.day;
const dispatcher = user(dispatch);
const parcelId = "ABU-1", parcelIds = [parcelId];
type Fixture = ReturnType<typeof fixture>;

function submit(f: Fixture, merchant = shop, areaId = "hebron", pin = false) {
  const id = "ABU-" + f.s.nextParcelNumber;
  const buyer = { ...draft.buyer, areaId, mapPin: pin ? { lat: 31.53123, lng: 35.10123 } : undefined };
  f.run(merchant, { ...create, submitKey: id, draft: { ...draft, invoiceNumber: id, buyer } });
  return id;
}

function assign(f: Fixture, ids: string[], userId = driver) {
  f.run(dispatch, { type: "assignParcels", parcelIds: ids, assignee: { kind: "driver", userId } });
}

function run(f: Fixture, id = driver) {
  return runFor(f.s, user(id), id, day, f.now)!;
}

function placed(b: DayBoard) {
  return [...b.finding, ...b.confirmed, ...b.collected, ...b.onTheWay, ...b.problems];
}

function checkPoints(r: RunView) {
  const current = r.points.find(x => x.state !== "done");
  expect(r.points.filter(x => x.state === "current")).toEqual(current ? [current] : []);
  expect(r.points.every(x => (x.state === "done") === !!x.doneAt)).toBe(true);
  expect(new Set(r.points.map(x => x.key)).size).toBe(r.points.length);
  expect(r.done).toBe(r.points.filter(x => x.state === "done").length);
  expect(r.done + r.left).toBe(r.points.length);
  for (const [index, point] of r.points.entries()) {
    if (point.kind === "shop") continue;
    const pickup = r.points.findIndex(p => p.kind === "shop" && p.parcelIds.includes(point.parcelIds[0]));
    if (pickup >= 0) expect(pickup).toBeLessThan(index);
  }
}

it("groups shops once, falls back to town centres, and interleaves returns in stop order", () => {
  const f = fixture();
  delete f.s.shops[0].pickupPlaces![0].at;
  const one = submit(f, shop, "hebron", true);
  const two = submit(f, "u-shop-phones");
  const three = submit(f), four = submit(f);
  const five = submit(f, "u-shop-home"), six = submit(f);
  assign(f, [one, two, three, four, five, six]);
  for (const parcelId of [one, two, three]) f.run(driver, { type: "markPickedUp", parcelId });
  f.run(driver, { type: "startDelivery", parcelIds: [one, two, three] });
  f.run(dispatch, { type: "startReturn", parcelId: two, reason: "Exchange" });
  f.run(dispatch, { type: "reorderStops", driverId: driver, parcelIds: [three, two, one] });
  const r = run(f);
  expect(r.pickups.map(group => group.parcels.map(p => p.id))).toEqual([[four, six], [five]]);
  expect(r.pickups[0].shop.payoutAccount.bank).toBe("");
  expect(r.deliveries.map(p => p.id)).toEqual([three, one]);
  expect(r.returns.map(p => p.id)).toEqual([two]);
  expect(r.points.filter(x => x.kind === "shop")).toHaveLength(3);
  expect(r.points.find(p => p.state === "current")).toMatchObject({ kind: "shop", at: f.s.areas[0].center, state: "current", parcelIds: [three, one, four, six] });
  expect(r.points.slice(-6)).toMatchObject([
    { kind: "delivery", at: f.s.areas[0].center, parcelIds: [three] },
    { kind: "return", at: f.s.shops[1].at, parcelIds: [two] },
    { kind: "delivery", at: f.parcel(one).buyer.mapPin, parcelIds: [one] },
    ...[four, five, six].map(id => ({ kind: "delivery", parcelIds: [id] })),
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
  assign(f, [submit(f, "u-shop-home")]);
  expect(run(f).points[0].at).toEqual(at);
});

it("uses the last open window in Hebron summer time, excluding later finished stops", () => {
  const f = fixture();
  f.now.setTime(Date.parse("2026-07-01T07:00:00Z"));
  const today = dayOf(f.now);
  for (const [n, to] of ["12:00", "16:00", "14:00"].entries()) {
    const parcelId = "ABU-" + (n + 1);
    f.run(shop, { ...create, submitKey: parcelId, draft: { ...draft, invoiceNumber: parcelId } });
    assign(f, [parcelId]);
    f.run(dispatch, { type: "changeWindow", parcelId, window: { ...window, day: today, to } });
  }
  const end = () => runFor(f.s, user(driver), driver, today, f.now)?.expectedEnd;
  expect(end()).toBe("2026-07-01T13:00:00.000Z");
  f.run(shop, { type: "cancelParcel", parcelId: "ABU-2", reason: "Duplicate" });
  expect(end()).toBe("2026-07-01T11:00:00.000Z");
});

it("moves the current point from pickup to delivery and keeps only this driver's work", () => {
  const f = fixture();
  submit(f, shop, "hebron", true);
  assign(f, parcelIds);
  expect(run(f)).toMatchObject({ timing: "not_started", startedAt: null, expectedEnd: "2026-12-25T13:00:00.000Z" });
  f.run(driver, { type: "markPickedUp", parcelId });
  expect(run(f).points.map(x => x.state)).toEqual(["done", "current"]);
  f.now.setTime(+f.now + 60000);
  f.run(driver, { type: "startDelivery", parcelIds });
  expect(run(f)).toMatchObject({ timing: "on_time", left: 1 });
  expect(run(f).points[1]).toMatchObject({ state: "current", at: f.parcel().buyer.mapPin });
  f.run(driver, { type: "completeDelivery", parcelId, ...proof, receipt });
  expect(run(f)).toMatchObject({ timing: "finished", expectedEnd: null, inHandAgorot: 15000, left: 0 });
  expect(parcelFor(f.s, user(other), parcelId)).toBeNull();
  expect(parcelFor(f.s, user(driver), parcelId)?.buyer.phone).toBe("");
  const r = run(f);
  checkPoints(r);
  expect(r.doneToday.map(p => p.id)).toEqual(parcelIds);
  expect(run(f, other).points).toEqual([]);
  const serialized = JSON.stringify(r);
  for (const detail of [draft.buyer.name, f.parcel().buyer.phone, draft.buyer.landmark, proof.signaturePath,
    f.parcel().buyerToken, "31.53123", "35.10123"]) expect(serialized).not.toContain(detail);
  const tomorrow = new Date("2026-12-25T22:01:00Z");
  expect(runFor(f.s, user(driver), driver, dayOf(tomorrow), tomorrow)?.doneToday).toEqual([]);
  expect(runFor(f.s, dispatcher, driver, day, f.now)?.points.at(-1)?.at).toEqual(f.parcel().buyer.mapPin);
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
    expect(b.runs).toHaveLength(4);
    for (const id of [driver, other, null]) expect(b.runs).toContainEqual(runFor(s, a, id, day, f.now));
    expect(runFor(s, a, null, day, f.now)).toMatchObject({ who: { kind: "carrier" }, position: null,
      load: { max: null }, inHandAgorot: 14100 });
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
  f.now.setTime(Date.parse("2026-12-25T13:00:01Z"));
  counts(1);
  expect(run(f).timing).toBe("late");
  f.run(driver, { type: "completeDelivery", parcelId, ...proof, receipt });
  counts(0);
});

it("counts each open parcel once, carrying unfinished work over midnight and counting by booking day", () => {
  const f = fixture();
  const one = submit(f), two = submit(f), three = submit(f);
  assign(f, [one, two]);
  f.run(driver, { type: "markPickedUp", parcelId: one });
  f.run(dispatch, { type: "placeHold", parcelId: one, reason: "road_closed" });
  f.run(shop, { ...create, submitKey: "four", draft: { ...draft, invoiceNumber: "four" } });
  f.now.setTime(Date.parse("2026-12-25T22:01:00Z"));
  const b = dayBoard(f.s, dispatcher, dayOf(f.now), f.now)!;
  expect(placed(b).map(p => p.id).sort()).toEqual(f.s.parcels.map(p => p.id));
  expect(b.areas[0].planned).toBe(0);
  expect(b.late).toHaveLength(4);
  expect(b.unassigned.map(p => p.id)).toEqual([three, "ABU-4"]);
  expect(b.problems.map(p => p.id)).toEqual([one]);
});

it("keeps early pickups in the live flow on the right booking day", () => {
  const f = fixture();
  submit(f);
  assign(f, parcelIds);
  f.run(dispatch, { type: "changeWindow", parcelId, window: { ...window, day: "2026-12-26" } });
  f.run(driver, { type: "markPickedUp", parcelId });
  const b = dayBoard(f.s, dispatcher, day, f.now)!;
  expect(ids(placed(b))).toEqual(parcelIds);
  expect(b.areas[0].planned).toBe(0);
  expect(run(f).points.find(p => p.state === "current")?.kind).toBe("delivery");
  expect(run(f).expectedEnd).toBeNull();
  expect(dayBoard(f.s, dispatcher, "2026-12-26", f.now)?.areas[0].planned).toBe(1);
});

it("refuses delivery windows before the booked pickup, down to the local minute", () => {
  const f = fixture();
  const tomorrow = "2026-12-26";
  const id = waiting(f, shop, { pickupAt: tomorrow + "T10:30:00Z" });
  assign(f, [id]);
  const change = { type: "changeWindow", parcelId: id } as const;
  f.blocked(dispatch, { ...change, window }, "wrong_status");
  f.blocked(dispatch, { ...change, window: { ...window, day: tomorrow, from: "12:29" } }, "wrong_status");
  f.run(dispatch, { ...change, window: { ...window, day: tomorrow, from: "12:30" } });
});

it("uses the submission minute as the earliest start for an immediate pickup", () => {
  const f = fixture();
  f.now.setUTCSeconds(35);
  assign(f, [submit(f)]);
  const change = { type: "changeWindow", parcelId } as const;
  f.blocked(dispatch, { ...change, window: { ...window, from: "11:59" } }, "wrong_status");
  f.run(dispatch, { ...change, window: { ...window, from: "12:00" } });
});

it("keeps a pickup on today's run and plan when its delivery moves to tomorrow", () => {
  const f = fixture();
  const tomorrow = "2026-12-26";
  const id = waiting(f, shop, { pickupAt: day + "T11:00:00Z" });
  assign(f, [id]);
  f.run(dispatch, { type: "changeWindow", parcelId: id, window: { ...window, day: tomorrow } });
  const plan = (date: string) => suggestPlan(f.s, dispatcher, date, f.now)!.runs.flatMap(r => r.stops);
  const pickup = [{ kind: "shop", parcelIds: [id] }];
  expect(run(f).points).toMatchObject(pickup);
  expect(run(f).toCollectAgorot).toBe(0);
  expect(plan(day)).toMatchObject(pickup);
  f.run(driver, { type: "markPickedUp", parcelId: id });
  const dropoff = [{ kind: "delivery", parcelIds: [id] }];
  expect(runFor(f.s, user(driver), driver, tomorrow, f.now)?.points).toMatchObject(dropoff);
  expect(plan(tomorrow)).toMatchObject(dropoff);
});

function ids(ps: Parcel[]) {
  return ps.map(p => p.id).sort();
}

it.each(["2026-12-25T10:00:00Z", "2026-07-02T19:45:00Z", "2026-07-02T21:00:00Z", "2026-12-25T21:59:30Z"])(
  "seeds a usable map, single trips and pickup times at %s", iso => {
    let i = 0;
    const now = new Date(iso);
    const s = createSeedState({ now: () => now, newId: () => "demo-" + ++i });
    const b = dayBoard(s, dispatcher, dayOf(now), now)!;
    const open = s.parcels.filter(p => !["delivered", "returned", "cancelled"].includes(p.status));
    expect(ids(placed(b))).toEqual(ids(open));
    expect([b.finding, b.confirmed, b.collected, b.onTheWay, b.problems].every(list => list.length)).toBe(true);
    expect(s.schemaVersion).toBe(3);
    const mine = s.parcels.filter(p => p.shopId === "shop-shoes");
    for (const status of ["submitted", "confirmed", "picked_up", "out_for_delivery", "attempt_failed",
      "returning", "returned", "cancelled", "delivered"]) expect(mine.some(p => p.status === status)).toBe(true);
    const ages = mine.filter(p => p.status === "submitted" && !p.hold).map(p => +now - Date.parse(p.createdAt));
    expect(ages).toContain(60000);
    expect(ages.some(age => age > 600000)).toBe(true);
    const pickups = mine.filter(p => p.status === "confirmed" && !p.hold);
    expect(pickups.some(p => p.window?.day === dayOf(now))).toBe(true);
    expect(pickups.some(p => p.pickupAt && p.window?.day === dayOf(new Date(+now + 86400000)))).toBe(true);
    expect(s.parcels.every(p => p.status !== "submitted" || !p.assignee)).toBe(true);
    expect(s.parcels.every(p => p.status !== "confirmed" || !!p.assignee)).toBe(true);
    expect(b.runs.some(r => r.pickups.some(g => g.parcels.length === 4))).toBe(true);
    expect(b.runs.some(r => r.points.some(p => p.kind === "shop" && !p.doneAt && p.parcelIds.filter(id => s.parcels.find(x => x.id === id)?.status === "confirmed").length === 4))).toBe(true);
    expect(s.shops.every(shop => shop.at)).toBe(true);
    expect(s.parcels.filter(p => p.buyer.mapPin).length).toBeGreaterThan(s.parcels.length / 2);
    const swaps = s.parcels.filter(p => {
      const pickup = p.history.find(e => e.type === "picked_up")?.holder;
      return p.status === "delivered" && p.assignee?.kind === "driver" &&
        pickup?.kind === "driver" && pickup.userId !== p.assignee.userId;
    });
    expect(swaps).toEqual([]);
    for (const r of b.runs) {
      checkPoints(r);
      if (r.who.kind === "driver") {
        expect(r.who.user.vehicle?.plate).toBeTruthy();
        // The free driver has no stops and shares no location.
        if (!r.points.length) continue;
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
  submit(f);
  const cancelled = submit(f);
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
  expect(dayBoard(f.s, dispatcher, day, f.now)?.areas[0]).toMatchObject({ delivered: 3, planned: 4 });
});
