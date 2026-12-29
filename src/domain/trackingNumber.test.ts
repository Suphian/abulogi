import { describe, expect, it } from "vitest";
import { admin, approver, create, dispatch, draft, driver, finance, fixture, freeze, other, owner, shop, user } from "./fixtures";
import { parcelsFor, searchParcels, type AppState } from "./index";
import { newTrackingNumber, showTrackingNumber, trackingNumberFrom, withTrackingNumbers } from "./trackingNumber";

/** Data saved before parcels had a tracking number. */
function older(state: AppState): AppState {
  const copy = structuredClone(state);
  for (const p of copy.parcels) delete (p as Partial<typeof p>).trackingNumber;
  return copy;
}

describe("tracking numbers", () => {
  it("gives every parcel its own twelve digits, unrelated to the ABU number", () => {
    const f = fixture(true);
    f.run(shop, create);
    const numbers = f.s.parcels.map(p => p.trackingNumber);
    expect(new Set(numbers).size).toBe(f.s.parcels.length);
    for (const p of f.s.parcels) {
      expect(p.trackingNumber, p.id).toMatch(/^[1-9]\d{11}$/);
      expect(p.trackingNumber, p.id).not.toContain(p.id.replace("ABU-", ""));
    }
  });

  it("stays the same for the same seed", () => {
    const numbers = () => fixture(true).s.parcels.map(p => p.trackingNumber);
    expect(numbers()).toEqual(numbers());
    // Pinned on purpose. If this changes, numbers already sent to people stop working.
    expect(newTrackingNumber("3f2a9c1b", [])).toBe("467280605723");
  });

  it("says nothing about the next number, even when the tokens run in order", () => {
    const numbers = Array.from({ length: 3000 }, (_, i) => Number(newTrackingNumber("test-" + i, [])));
    expect(new Set(numbers).size).toBe(numbers.length);
    const steps = numbers.slice(1).map((n, i) => n - numbers[i]);
    expect(new Set(steps).size).toBe(steps.length);
    // Going up and going down are equally likely, and neighbors are nowhere near each other.
    const up = steps.filter(step => step > 0).length / steps.length;
    expect(up).toBeGreaterThan(.45);
    expect(up).toBeLessThan(.55);
    expect(steps.filter(step => Math.abs(step) < 1e6)).toEqual([]);
    for (let place = 1; place < 12; place++) {
      expect(new Set(numbers.map(n => String(n)[place])).size).toBe(10);
    }
  });

  it("tries again when a number is taken", () => {
    const f = fixture();
    f.run(shop, create);
    const p = f.parcel();
    const next = newTrackingNumber(p.buyerToken, [p]);
    expect(next).toMatch(/^[1-9]\d{11}$/);
    expect(next).not.toBe(p.trackingNumber);
  });

  it("survives a new phone number, which replaces the private link", () => {
    const f = fixture();
    f.run(shop, create);
    const { trackingNumber, buyerToken } = f.parcel();
    f.run(shop, { type: "editParcel", parcelId: "ABU-1", draft: { ...draft, buyer: { ...draft.buyer, phone: "0599000098" } } });
    expect(f.parcel().buyerToken).not.toBe(buyerToken);
    expect(f.parcel().trackingNumber).toBe(trackingNumber);
    expect(withTrackingNumbers(f.s)).toBe(f.s);
  });

  it("numbers parcels saved before this once, without touching anything else", () => {
    const current = fixture(true).s;
    const saved = freeze(older(current));
    const upgraded = withTrackingNumbers(saved);
    // Two tabs can upgrade the same data at the same time, so they must agree.
    expect(upgraded).toEqual(current);
    expect(withTrackingNumbers(saved)).toEqual(upgraded);
    expect(withTrackingNumbers(upgraded)).toBe(upgraded);
  });
});

describe("reading a tracking number", () => {
  it.each([
    "4827 3915 0648", "4827-3915-0648", "  482739150648 ", "4827 – 3915 – 0648", "٤٨٢٧ ٣٩١٥ ٠٦٤٨", "۴۸۲۷-۳۹۱۵-۰۶۴۸",
    "٤٨٢٧3915٠٦٤٨", "\u20664827 3915 0648\u2069", "no. 4827.3915.0648", "Track your parcel: 4827 3915 0648",
  ])("accepts %s", typed => expect(trackingNumberFrom(typed)).toBe("482739150648"));

  it.each(["", " ", "4827", "4827 3915 064", "4827 3915 0648 1", "ABU-1020", "abu-1020", "0827 3915 0648", "tracking"])(
    "rejects %j", typed => expect(trackingNumberFrom(typed)).toBeNull());

  it("shows it in fours and reads its own output", () => {
    expect(showTrackingNumber("482739150648")).toBe("4827 3915 0648");
    for (const { trackingNumber } of fixture(true).s.parcels) {
      expect(trackingNumberFrom(showTrackingNumber(trackingNumber))).toBe(trackingNumber);
    }
  });
});

describe("who sees the number", () => {
  const { s } = fixture(true);
  const p = s.parcels.find(p => p.id === "ABU-1020")!;

  // The number and the last digits of the phone open the private page. So it goes to the shop, which
  // sends it, and to dispatch, which already has the link. Everyone else gets a blank.
  it("reaches the shop and dispatch, and is blank for everyone who may not open the private link", () => {
    for (const id of [shop, dispatch]) {
      const rows = parcelsFor(s, user(id));
      expect(rows.length, id).toBeGreaterThan(0);
      expect(rows.every(row => /^\d{12}$/.test(row.trackingNumber)), id).toBe(true);
    }
    for (const id of [driver, other, owner, admin, finance, approver]) {
      const rows = parcelsFor(s, user(id));
      expect(rows.length, id).toBeGreaterThan(0);
      expect(rows.every(row => row.trackingNumber === ""), id).toBe(true);
    }
  });

  it("still finds the parcel for staff when someone reads the number out", () => {
    for (const typed of [p.trackingNumber, showTrackingNumber(p.trackingNumber), showTrackingNumber(p.trackingNumber).replaceAll(" ", "-")]) {
      for (const id of [shop, dispatch, owner, admin]) {
        expect(searchParcels(s, user(id), typed).map(row => row.id), id).toEqual([p.id]);
      }
      expect(searchParcels(s, user("u-shop-phones"), typed)).toEqual([]);
      expect(searchParcels(s, user(other), typed)).toEqual([]);
    }
    expect(searchParcels(s, user(owner), p.trackingNumber)[0].trackingNumber).toBe("");
  });
});
