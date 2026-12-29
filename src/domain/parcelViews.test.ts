import { describe, expect, it } from "vitest";
import { dispatch, driver, fixture, freeze, owner, shop, user } from "./fixtures";
import { balanceOf } from "./money";
import { parcelViews, views, type ParcelFilters } from "./parcelViews";
import { dayBoard } from "./runs";
import { dayOf, isOpen, windowEnd } from "./rules";

const viewer = user(dispatch);

describe("dispatch parcel views", () => {
  it("counts the filtered results, with the same late and unassigned rules as Today", () => {
    const { s, now } = fixture(true);
    const read = (filters: ParcelFilters) => parcelViews(freeze(s), viewer, now, filters)!;
    const counts = read({}).counts;
    const board = dayBoard(s, viewer, dayOf(now), now)!;
    expect(counts.late).toBe(board.late.length);
    expect(counts.free).toBe(board.unassigned.length);
    expect(read({ view: "open" }).parcels.every(isOpen)).toBe(true);
    for (const filters of [{}, { area: "hebron" }, { courier: driver }, { shop: "shop-shoes" }, { status: "hold" }, { q: "1020" }] as const) {
      for (const view of views) {
        expect(read({ ...filters, view }).parcels.length).toBe(read(filters).counts[view]);
      }
    }
    expect(read({ q: "ABU-1020", courier: driver, status: "out_for_delivery", area: "hebron", shop: "shop-shoes" })
      .parcels.map(p => p.id)).toEqual(["ABU-1020"]);
    expect(read({ q: "ABU-1020", courier: "carrier" }).counts.open).toBe(0);
    expect(read({ status: "hold" }).parcels.every(p => p.hold)).toBe(true);
    expect(read({ status: "delivered" }).parcels.length).toBeGreaterThan(counts.delivered);
  });

  it("counts by actual delivery time inside the Hebron week, not the promised day", () => {
    const { s } = fixture(true);
    const delivered = s.parcels.find(p => p.status === "delivered")!;
    s.parcels = ["2026-12-25T21:59:59Z", "2026-12-25T22:00:00Z", "2027-01-01T21:59:59Z", "2027-01-01T22:00:00Z"]
      .map((deliveredAt, i) => ({ ...delivered, id: "p" + i, deliveredAt }));
    const result = parcelViews(s, viewer, new Date("2027-01-01T21:59:59Z"), { view: "delivered" })!;
    expect(result.counts.delivered).toBe(2);
    expect(result.parcels.map(p => p.id).sort()).toEqual(["p1", "p2"]);
  });

  it("sorts by newest, earliest deadline with unscheduled last, or highest unpaid balance", () => {
    const { s, now } = fixture(true);
    const read = (filters: ParcelFilters) => parcelViews(freeze(s), viewer, now, filters)!.parcels;
    const created = read({}).map(p => Date.parse(p.createdAt));
    expect(created).toEqual([...created].sort((a, b) => b - a));
    const due = read({ sort: "due" }).map(p => p.window ? windowEnd(p.window) : Infinity);
    expect(due).toEqual([...due].sort((a, b) => a - b));
    const collect = read({ view: "collect", sort: "amount" });
    const amounts = collect.map(p => balanceOf(p).balanceAgorot);
    expect(amounts).toEqual([...amounts].sort((a, b) => b - a));
    expect(amounts.every(amount => amount > 0)).toBe(true);
    expect(collect.some(p => p.status === "delivered" && p.money === "part_paid")).toBe(true);
    expect(collect.some(p => p.payment === "prepaid" && p.amountDueAgorot === p.feeAgorot)).toBe(true);
    expect(collect.some(p => p.balanceWaived)).toBe(false);
  });

  it("denies non-dispatch readers and keeps a second role from widening a dispatcher's search", () => {
    const { s, now } = fixture(true);
    for (const actor of [null, user(""), user(shop), user("u-shop-phones"), user(driver), user("u-finance")]) {
      expect(parcelViews(s, actor, now, {})).toBeNull();
    }
    const person = s.users.find(u => u.id === dispatch)!;
    person.areaIds = ["dura"];
    person.roles.push("finance");
    expect(parcelViews(s, viewer, now, { q: "ABU-1020" })!.counts.open).toBe(0);
    expect(parcelViews(s, user(owner), now, { q: "ABU-1020" })!.counts.open).toBe(1);
    expect(parcelViews(s, viewer, now, {})!.areas.map(a => a.id)).toEqual(["dura"]);
  });
});
