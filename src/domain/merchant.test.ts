import { describe, expect, it } from "vitest";
import { create, dispatch, draft, driver, finance, fixture, proof, receipt, shop, user, window } from "./fixtures";
import { parcelFor } from "./index";
import { codFor, inventoryFor, salesCsv, salesFor } from "./merchant";

const item = { type: "saveStock", sku: "blue", quantity: 4, threshold: 1, name: "Shoes" } as const;
const other = "u-shop-phones";
const merchant = user(shop);
const parcelId = "ABU-1";
const order = (quantity: number, sku: string = item.sku) => ({ ...draft, stock: { sku, quantity } });

describe("stock on shipments", () => {
  it("reserves once, changes products atomically and releases only the latest quantity at cancellation", () => {
    const f = fixture();
    f.run(shop, item);
    f.run(shop, { ...item, sku: "red" });
    f.run(other, item);
    const submit = { ...create, draft: order(3) };
    f.run(shop, submit);
    f.run(shop, submit);
    const available = (sku: string) => inventoryFor(f.s, merchant).find(i => i.sku === sku)!.quantity;
    expect(available("BLUE")).toBe(1);
    expect(inventoryFor(f.s, merchant, parcelId).find(i => i.sku === "BLUE")?.quantity).toBe(4);
    expect(inventoryFor(f.s, user(other), parcelId)[0].quantity).toBe(4);
    expect(f.parcel().stock).toEqual({ sku: "BLUE", quantity: 3 });
    const edit = { type: "editParcel", parcelId, draft: order(4) } as const;
    f.run(shop, edit);
    expect(available("BLUE")).toBe(0);
    f.blocked(shop, { ...edit, draft: order(5, "red") }, "insufficient_stock");
    expect(available("BLUE")).toBe(0);
    f.run(shop, { ...edit, draft: order(2, "red") });
    expect(available("BLUE")).toBe(4);
    expect(available("RED")).toBe(2);
    const cancel = { type: "cancelParcel", parcelId, reason: "Change order" } as const;
    f.run(shop, cancel);
    f.blocked(shop, cancel, "wrong_status");
    expect(available("RED")).toBe(4);
    expect(codFor(f.s, merchant).expected.total).toBe(0);
  });

  it("rejects invalid quantities, shortages and another merchant's product without creating a shipment", () => {
    const f = fixture();
    f.run(other, item);
    f.blocked(shop, { ...create, draft: order(1) }, "insufficient_stock");
    f.run(shop, item);
    for (const n of [0, -2, 0.5, 5]) f.blocked(shop, { ...create, draft: order(n) }, "insufficient_stock");
    expect(f.s.parcels).toHaveLength(0);
    expect(inventoryFor(f.s, merchant)[0].quantity).toBe(4);
    f.run(shop, { ...create, draft: order(1) });
    f.run(shop, { type: "editParcel", parcelId, draft });
    expect(inventoryFor(f.s, merchant)[0].quantity).toBe(4);
    expect(f.parcel().stock).toBeUndefined();
  });

  it("keeps stock reserved until the driver hands it back to the shop", () => {
    const f = fixture();
    f.run(shop, item);
    f.out(order(2));
    expect(parcelFor(f.s, user(driver), parcelId)?.stock).toBeUndefined();
    expect(parcelFor(f.s, user(dispatch), parcelId)?.stock).toBeUndefined();
    f.run(shop, { type: "requestReturn", parcelId, reason: "Exchange" });
    expect(codFor(f.s, merchant).paused.total).toBe(15000);
    f.run(dispatch, { type: "startReturn", parcelId, reason: "Exchange" });
    expect(inventoryFor(f.s, merchant)[0].quantity).toBe(2);
    expect(codFor(f.s, merchant).paused.total).toBe(0);
    const hand = { type: "handBackReturn", parcelId, receivedBy: "Sameer" } as const;
    f.run(driver, hand);
    f.blocked(driver, hand, "wrong_status");
    expect(inventoryFor(f.s, merchant)[0].quantity).toBe(4);
    expect(salesFor(f.s, merchant, "").count).toBe(0);
  });

  it("also restores units on a carrier return", () => {
    const f = fixture();
    f.run(shop, item);
    f.run(shop, { ...create, draft: order(4) });
    f.run(dispatch, { type: "confirmParcel", parcelId, window });
    f.run(dispatch, { type: "assignParcels", parcelIds: [parcelId], assignee: { kind: "carrier" } });
    f.run(dispatch, { type: "markPickedUp", parcelId });
    f.run(dispatch, { type: "startReturn", parcelId, reason: "Exchange" });
    f.run(dispatch, { type: "importCarrierReport", rows: [{ line: 1, parcelId, outcome: "returned",
      signedBy: "Sameer", at: f.now.toISOString(), amountAgorot: 0, method: "cash", receiptNumber: "" }] });
    expect(inventoryFor(f.s, merchant)[0].quantity).toBe(4);
  });
});

it("holds collection on failed attempts and reschedule requests", () => {
  const f = fixture();
  f.out();
  f.run({ kind: "buyer", token: f.parcel().buyerToken }, { type: "buyerReschedule", preferredDay: "2026-12-26" });
  expect(codFor(f.s, merchant).paused.total).toBe(15000);
  const second = f.out({ ...draft, invoiceNumber: "second" });
  f.run(driver, { type: "reportFailure", parcelId: second, reason: "no_money", owner: "dispatch" });
  expect(codFor(f.s, merchant)).toMatchObject({ paused: { total: 30000 }, expected: { total: 0 } });
});

it("reports separate expected and unpaid COD, waived balances and prepaid units by delivery date", () => {
  const f = fixture();
  f.run(shop, item);
  f.out({ ...order(3), invoiceNumber: "=10+1" });
  const balances = () => codFor(f.s, merchant);
  expect(balances().expected.total).toBe(15000);
  expect(codFor(f.s, user(other)).expected.orders).toEqual([]);
  f.run(driver, { type: "completeDelivery", parcelId, ...proof,
    receipt: { ...receipt, amountAgorot: 9000 }, partReason: "Pay later" });
  expect(balances().expected.total).toBe(0);
  expect(balances().remaining).toMatchObject({ total: 6000, orders: [{ id: parcelId, balanceAgorot: 6000 }] });
  f.run(finance, { type: "waiveBalance", parcelId, reason: "Discount" });
  expect(balances().remaining.orders).toEqual([]);
  const id = f.out({ ...order(1), invoiceNumber: "prepaid", payment: "prepaid", amountDueAgorot: 0 });
  expect(balances().expected.orders).toEqual([]);
  f.run(driver, { type: "completeDelivery", parcelId: id, ...proof });
  expect(inventoryFor(f.s, merchant)[0].quantity).toBe(0);
  expect(salesFor(f.s, merchant, "", "2026-12-24").count).toBe(0);
  const report = salesFor(f.s, merchant, "2026-12-25", "2026-12-25");
  expect(report).toMatchObject({ count: 2, paid: 9000, units: 4, prepaid: 1, balance: 0, waived: 6000 });
  expect(salesCsv(report)).toContain('"\'=10+1","on_delivery","BLUE",3,"90.00","0.00","60.00","0.00","90.00"');
  expect(salesCsv(report)).toContain('"prepaid","BLUE",1,"","","","",""');
  expect(salesCsv(salesFor(f.s, user(other), ""))).not.toContain(parcelId);
});
