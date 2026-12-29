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

  it("groups a booking only once, keeps work on days off and schedules every new order", () => {
    const { s, now } = fixture(true);
    const week = weekFor(freeze(s), viewer, now)!;
    const friday = week.days[6];
    expect(friday.off).toBe(true);
    expect(friday.late).toBeGreaterThan(0);
    expect(friday.drivers.map(d => d.key)).toEqual(expect.arrayContaining([driver, "carrier", "none"]));
    expect(friday.drivers.reduce((sum, row) => sum + row.count, 0)).toBe(friday.parcels.length);
    const all = week.days.flatMap(d => d.parcels).concat(week.unscheduled);
    expect(new Set(all.map(p => p.id)).size).toBe(all.length);
    expect(week.unscheduled).toEqual([]);
    expect(all.some(p => p.status === "cancelled" || p.status === "returned")).toBe(false);
    const groups = windowGroups(friday, null);
    const ranges = groups.map(g => g.range);
    expect(ranges).toEqual([...new Set(ranges)].sort());
    expect(ranges).toContain("11:00–14:00");
    for (const row of friday.drivers) {
      const parcels = windowGroups(friday, row.key).flatMap(g => g.parcels);
      expect(parcels).toHaveLength(row.count);
      expect(parcels.every(p => (p.assignee?.kind === "driver" ? p.assignee.userId : p.assignee?.kind ?? "none") === row.key)).toBe(true);
    }
    expect(weekFor(s, viewer, now, "2026-12-26")!.days[0].parcels.map(p => p.id)).toContain("ABU-1037");
  });

  it("checks only open stops against each driver's limit", () => {
    const { s, now } = fixture(true);
    const order = s.parcels.find(p => p.id === "ABU-1020")!;
    const delivered = s.parcels.find(p => p.status === "delivered" && p.assignee?.kind === "driver"
      && p.assignee.userId === driver && p.window?.day === order.window?.day)!;
    const person = s.users.find(u => u.id === driver)!;
    s.parcels = [order, delivered, { ...order, status: "cancelled", id: "cancelled" }];
    person.maxStops = 1;
    expect(weekFor(s, viewer, now)!.days[6]).toMatchObject({
      drivers: [{ key: driver, count: 2, overBy: 0 }, { key: "none", count: 0 }],
    });
    person.maxStops = 0;
    expect(weekFor(s, viewer, now)!.days[6]).toMatchObject({
      drivers: [{ key: driver, overBy: 1 }, { key: "none", count: 0 }],
    });
  });

  it("scopes bookings, unscheduled parcels and totals to dispatch areas", () => {
    const { s, now } = fixture(true);
    for (const actor of [null, user(""), user(shop), user("u-shop-phones"), user(driver), { kind: "buyer" as const, token: s.parcels[0].buyerToken }]) {
      expect(weekFor(s, actor, now)).toBeNull();
    }
    s.users.find(u => u.id === dispatch)!.areaIds = ["hebron"];
    const scoped = weekFor(s, viewer, now)!;
    expect(scoped.days.flatMap(d => d.parcels).concat(scoped.unscheduled).every(p => p.buyer.areaId === "hebron")).toBe(true);
    expect(weekFor(s, user(owner), now)!.days[6].parcels.length).toBeGreaterThan(scoped.days[6].parcels.length);
  });
});
