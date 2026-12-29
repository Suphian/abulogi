import { expect, it } from "vitest";
import { dispatch, draft, fixture, shop, user } from "./fixtures";
import { maxOrders, previewOrders } from "./orders";

it("previews with merchant rules, then saves the whole file exactly once", () => {
  const f = fixture();
  const rows = [draft, { ...draft, invoiceNumber: "Bulk-2", payment: "prepaid" as const, amountDueAgorot: 0 }];
  const order = { type: "importOrders", rows } as const;
  const preview = (source = rows) => previewOrders(f.s, user(shop), source, f.now);
  expect(preview()).toEqual([null, null]);
  expect(preview([draft, { ...draft, invoiceNumber: " s-150 " }])).toEqual([null, { code: "duplicate_invoice", field: "invoiceNumber" }]);
  f.blocked(shop, { ...order, rows: [draft, draft] }, "duplicate_invoice");
  f.blocked(shop, { ...order, rows: [{ ...draft, invoiceNumber: "" }] }, "missing_field");
  f.blocked(shop, { ...order, rows: Array(maxOrders + 1).fill(draft) }, "missing_field");
  f.blocked(dispatch, order, "not_allowed");
  expect(f.s.parcels).toHaveLength(0);
  f.run(shop, order);
  expect(f.s.parcels.map(p => p.id)).toEqual(["ABU-1", "ABU-2"]);
  expect(f.s.parcels[0].buyerToken).not.toBe(f.s.parcels[1].buyerToken);
  f.blocked(shop, order, "duplicate_invoice");
  expect(f.s.nextParcelNumber).toBe(3);
});
