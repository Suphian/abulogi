import { describe, expect, it } from "vitest";
import { dispatch, driver, fixture, freeze, owner, shop, user } from "./fixtures";
import { shiftDay, weekFor, weekStart, windowGroups } from "./week";

const viewer = user(dispatch);

describe("dispatch week", () => {
  it("starts on Saturday in Hebron, even across a year boundary, and respects configured days off", () => {
    const { s } = fixture();
    s.settings.workDays = [0, 2, 4, 6];
    const before = weekFor(s, viewer, new Date("2026-12-25T21:59:59Z"))!;
    const after = weekFor(s, viewer, new Date("2026-12-25T22:00:00Z"))!;
    expect(before.start).toBe("2026-12-19");
    expect(after.days.map(d => d.day)).toEqual([
      "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01",
    ]);
    expect(after.days.map(d => d.off)).toEqual([false, false, true, false, true, false, true]);
    expect(shiftDay(after.start, -7)).toBe(before.start);
    expect(weekStart("2028-02-29")).toBe("2028-02-26");
    expect(weekFor(s, viewer, new Date("2026-07-03T21:00:00Z"))!.start).toBe("2026-07-04");
  });

  it("groups a booking only once, keeps work on days off and separates unscheduled orders", () => {
    const { s, now } = fixture(true);
    const week = weekFor(freeze(s), viewer, now)!;
    const friday = week.days[6];
    expect(friday.off).toBe(true);
    expect(friday.late).toBeGreaterThan(0);
    expect(friday.drivers.map(d => d.key)).toEqual(expect.arrayContaining([driver, "carrier", "none"]));
    expect(friday.drivers.reduce((sum, row) => sum + row.count, 0)).toBe(friday.parcels.length);
    const all = week.days.flatMap(d => d.parcels).concat(week.unscheduled);
    expect(new Set(all.map(p => p.id)).size).toBe(all.length);
    expect(week.unscheduled.length).toBeGreaterThan(0);
    expect(week.unscheduled.every(p => !p.window && p.status === "submitted")).toBe(true);
    expect(all.some(p => p.status === "cancelled" || p.status === "returned")).toBe(false);
    const groups = windowGroups(friday, null);
    const ranges = groups.map(g => g.range);
    expect(ranges).toEqual([...new Set(ranges)].sort());
    expect(ranges).toContain("10:00–14:00");
    for (const row of friday.drivers) {
      const parcels = windowGroups(friday, row.key).flatMap(g => g.parcels);
      expect(parcels).toHaveLength(row.count);
      expect(parcels.every(p => (p.assignee?.kind === "driver" ? p.assignee.userId : p.assignee?.kind ?? "none") === row.key)).toBe(true);
    }
    expect(weekFor(s, viewer, now, "2026-12-26")!.days.every(d => !d.parcels.length)).toBe(true);
  });

  it("checks area bookings and open driver stops separately, including zero limits", () => {
    const { s, now } = fixture(true);
    const order = s.parcels.find(p => p.id === "ABU-1020")!;
    const delivered = s.parcels.find(p => p.status === "delivered" && p.assignee?.kind === "driver"
      && p.assignee.userId === driver && p.window?.day === order.window?.day)!;
    const area = s.areas.find(a => a.id === order.buyer.areaId)!;
    const person = s.users.find(u => u.id === driver)!;
    s.parcels = [order, delivered, { ...order, status: "cancelled", id: "cancelled" }];
    area.dailyCapacity = 2;
    person.maxStops = 1;
    expect(weekFor(s, viewer, now)!.days[6]).toMatchObject({
      overCapacity: [], drivers: [{ key: driver, count: 2, overBy: 0 }, { key: "none", count: 0 }],
    });
    area.dailyCapacity = 1;
    person.maxStops = 0;
    expect(weekFor(s, viewer, now)!.days[6]).toMatchObject({
      overCapacity: [{ area: area.name, overBy: 1 }], drivers: [{ key: driver, overBy: 1 }, { key: "none", count: 0 }],
    });
  });

  it("scopes bookings, unscheduled parcels, totals and capacity warnings to dispatch areas", () => {
    const { s, now } = fixture(true);
    for (const actor of [null, user(""), user(shop), user("u-shop-phones"), user(driver), { kind: "buyer" as const, token: s.parcels[0].buyerToken }]) {
      expect(weekFor(s, actor, now)).toBeNull();
    }
    s.users.find(u => u.id === dispatch)!.areaIds = ["hebron"];
    s.areas.forEach(a => { a.dailyCapacity = 0; });
    const scoped = weekFor(s, viewer, now)!;
    expect(scoped.days.flatMap(d => d.parcels).concat(scoped.unscheduled).every(p => p.buyer.areaId === "hebron")).toBe(true);
    expect(scoped.days.flatMap(d => d.overCapacity).every(row => row.area.en === "Hebron")).toBe(true);
    expect(weekFor(s, user(owner), now)!.days[6].parcels.length).toBeGreaterThan(scoped.days[6].parcels.length);
  });
});
