import { expect, it } from "vitest";
import { dispatch, draft, fixture, shop, user } from "./fixtures";
import { importedPickup, maxOrders, previewOrders } from "./orders";

it("previews with merchant rules, then saves the whole file exactly once", () => {
  const f = fixture();
  const rows = [draft, { ...draft, invoiceNumber: "Bulk-2", payment: "prepaid" as const, itemAgorot: 0, prepaidAgorot: 20000 }];
  const order = { type: "importOrders", rows } as const;
  const preview = (source = rows) => previewOrders(f.s, user(shop), source, f.now);
  expect(preview()).toEqual([null, null]);
  expect(preview([{ ...draft, feeAgorot: 0 }, { ...rows[1], feeAgorot: 0 }])).toEqual([
    { code: "bad_amount", field: "feeAgorot" }, { code: "bad_amount", field: "feeAgorot" },
  ]);
  expect(preview([{ ...draft, itemAgorot: f.s.settings.maxAmountDueAgorot }])[0]?.code).toBe("amount_over_limit");
  expect(preview([draft, { ...draft, invoiceNumber: " s-150 " }])).toEqual([null, { code: "duplicate_invoice", field: "invoiceNumber" }]);
  f.blocked(shop, { ...order, rows: [draft, draft] }, "duplicate_invoice");
  f.blocked(shop, { ...order, rows: [{ ...draft, invoiceNumber: "" }] }, "missing_field");
  f.blocked(shop, { ...order, rows: Array(maxOrders + 1).fill(draft) }, "missing_field");
  f.blocked(dispatch, order, "not_allowed");
  expect(f.s.parcels).toHaveLength(0);
  f.run(shop, order);
  expect(f.s.parcels.map(p => p.id)).toEqual(["ABU-1", "ABU-2"]);
  expect(f.s.parcels).toMatchObject([
    { amountDueAgorot: 15000, feeAgorot: 2000, serviceFeeAgorot: 375 },
    { amountDueAgorot: 2000, feeAgorot: 2000, serviceFeeAgorot: 50, prepaidAgorot: 20000 },
  ]);
  expect(f.s.parcels[0].buyerToken).not.toBe(f.s.parcels[1].buyerToken);
  f.blocked(shop, order, "duplicate_invoice");
  expect(f.s.nextParcelNumber).toBe(3);
});

it("reads equivalent Excel, Hebron and zoned dates without relying on the device clock", () => {
  for (const cell of ["46382.697916666664", "2026-12-26 16:45", "2026-12-26T14:45Z", "2026-12-26T16:45:00+02:00"]) {
    expect(importedPickup(cell)).toBe("2026-12-26T14:45:00.000Z");
  }
  expect(importedPickup("2026-07-01 16:45")).toBe("2026-07-01T13:45:00.000Z");
  expect(importedPickup("2026-02-30 16:45")).toBeNull();
});

it("puts blank and scheduled pickups on the board at once using local delivery windows", () => {
  const f = fixture();
  const rows = [{ ...draft, pickupAt: " " }, { ...draft, invoiceNumber: "Bulk-2", pickupAt: "2026-12-26 22:30" }];
  expect(previewOrders(f.s, user(shop), rows, f.now)).toEqual([null, null]);
  f.run(shop, { type: "importOrders", rows });
  expect(f.s.parcels).toMatchObject([
    { status: "submitted", assignee: null, window: { day: "2026-12-25", from: "12:00", to: "15:00" } },
    { status: "submitted", assignee: null, pickupAt: "2026-12-26T20:30:00.000Z",
      window: { day: "2026-12-26", from: "22:30", to: "23:59" } },
  ]);
  expect(f.parcel().pickupAt).toBeUndefined();
});

it.each(["bad", "2026-12-26 25:00", "2026-12-25 11:59", "2027-01-08T10:01:00Z"])(
  "reports invalid pickup %s on its row and saves none of the batch", pickupAt => {
    const f = fixture();
    const rows = [draft, { ...draft, invoiceNumber: "Bulk-2", pickupAt }];
    expect(previewOrders(f.s, user(shop), rows, f.now)).toEqual([null, { code: "bad_pickup_time", field: "pickupAt" }]);
    f.blocked(shop, { type: "importOrders", rows }, "bad_pickup_time");
    expect(f.s.parcels).toHaveLength(0);
  });
