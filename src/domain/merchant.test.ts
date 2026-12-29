import { describe, expect, it } from "vitest";
import { create, dispatch, draft, driver, finance, fixture, proof, receipt, shop, user, window } from "./fixtures";
import { execute, parcelFor } from "./index";
import { codFor, customersFor, inventoryFor, salesCsv, salesFor } from "./merchant";
import { inspectionFor, lastDropOffFor } from "./merchantHistory";

const item = { type: "saveStock", sku: "blue", quantity: 4, threshold: 1, name: "Shoes" } as const;
const other = "u-shop-phones";
const merchant = user(shop);
const parcelId = "ABU-1";
const order = (quantity: number, sku: string = item.sku) => ({ ...draft, stock: { sku, quantity } });

describe("merchant customers", () => {
  it("keeps the whole history, but shows the newest open shipment in the active view", () => {
    const f = fixture();
    f.run(shop, create);
    f.now.setMinutes(f.now.getMinutes() + 1);
    const buyer = { ...draft.buyer, name: "SAFA", phone: "0599000099", locality: { en: "Taffuh", ar: "تفوح" } };
    const id = f.out({ ...draft, buyer, invoiceNumber: "second" });
    f.run(driver, { type: "completeDelivery", parcelId: id, ...proof, receipt });
    const groups = customersFor(f.s, merchant, "الخليل");
    expect(groups.all).toHaveLength(1);
    expect(groups.repeat[0].latest.buyer.locality.en).toBe("Taffuh");
    expect(groups.active[0].latest.id).toBe(parcelId);
    expect(groups.active[0].parcels.map(p => p.id)).toEqual([id, parcelId]);
    for (const query of [parcelId, "S-150", " safa ", "+970 599 000 099", "٠٥٩٩٠٠٠٠٩٩"]) {
      expect(customersFor(f.s, merchant, query).repeat).toHaveLength(1);
    }
    f.run(shop, { type: "cancelParcel", parcelId, reason: "Change" });
    expect(customersFor(f.s, merchant).active).toHaveLength(0);
  });

  it("keeps same-name contacts separate and does not leak shipments across a user's roles", () => {
    const f = fixture();
    f.run(shop, create);
    f.run(shop, { ...create, submitKey: "another", draft: {
      ...draft, invoiceNumber: "second", buyer: { ...draft.buyer, phone: "0599000088" },
    } });
    f.run(other, { ...create, draft: { ...draft, invoiceNumber: "private" } });
    f.s.users.find(u => u.id === shop)!.roles.push("dispatcher");
    const groups = customersFor(f.s, merchant);
    expect(groups.all).toHaveLength(2);
    expect(groups.repeat).toHaveLength(0);
    expect(customersFor(f.s, merchant, "private").all).toHaveLength(0);
    expect(customersFor(f.s, user(dispatch)).all).toHaveLength(0);
    f.s.users.find(u => u.id === shop)!.status = "suspended";
    expect(customersFor(f.s, merchant).all).toHaveLength(0);
  });
});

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

  it("keeps stock reserved until the shop inspects a hand-back and marks it sellable", () => {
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
    const inspect = { type: "inspectReturn", parcelId, condition: "sellable" } as const;
    f.blocked(shop, inspect, "wrong_status");
    f.run(driver, hand);
    f.blocked(driver, hand, "wrong_status");
    expect(inventoryFor(f.s, merchant)[0].quantity).toBe(2);
    f.blocked(other, inspect, "not_found");
    f.blocked(driver, inspect, "not_allowed");
    f.blocked(shop, { ...inspect, condition: "unknown" as "sellable" }, "missing_field");
    const legacy = { ...f.s, parcels: [{ ...f.parcel(), inspectionPending: undefined }] };
    expect(execute(legacy, merchant, inspect, f.env)).toMatchObject({ ok: false, error: { code: "wrong_status" } });
    f.run(shop, inspect);
    expect(inspectionFor(f.s, merchant, parcelId)?.condition).toBe("sellable");
    expect(inspectionFor(f.s, user(other), parcelId)).toBeUndefined();
    expect(inspectionFor(f.s, user(driver), parcelId)).toBeUndefined();
    f.blocked(shop, inspect, "wrong_status");
    expect(inventoryFor(f.s, merchant)[0].quantity).toBe(4);
    expect(salesFor(f.s, merchant, "").count).toBe(0);
  });

  it.each(["sellable", "damaged", "missing"] as const)("handles a %s carrier return once", condition => {
    const f = fixture();
    f.run(shop, item);
    f.run(shop, { ...create, draft: order(4) });
    f.run(dispatch, { type: "confirmParcel", parcelId, window });
    f.run(dispatch, { type: "assignParcels", parcelIds: [parcelId], assignee: { kind: "carrier" } });
    f.run(dispatch, { type: "markPickedUp", parcelId });
    f.run(dispatch, { type: "startReturn", parcelId, reason: "Exchange" });
    f.run(dispatch, { type: "importCarrierReport", rows: [{ line: 1, parcelId, outcome: "returned",
      signedBy: "Sameer", at: f.now.toISOString(), amountAgorot: 0, method: "cash", receiptNumber: "" }] });
    expect(inventoryFor(f.s, merchant)[0].quantity).toBe(0);
    f.run(shop, { type: "inspectReturn", parcelId, condition });
    expect(f.parcel().inspectionPending).toBe(false);
    expect(inspectionFor(f.s, merchant, parcelId)?.condition).toBe(condition);
    expect(inventoryFor(f.s, merchant)[0].quantity).toBe(condition === "sellable" ? 4 : 0);
    f.blocked(shop, { type: "inspectReturn", parcelId, condition: "sellable" }, "wrong_status");
    expect(f.s.issues).toHaveLength(0);
  });
});

it("offers only the latest successful drop-off for that shop and exact normalized phone", () => {
  const f = fixture();
  f.out();
  const phone = draft.buyer.phone;
  expect(lastDropOffFor(f.s, merchant, phone)).toBeUndefined();
  f.run(driver, { type: "completeDelivery", parcelId, ...proof, receipt });
  const mapPin = { lat: 31.54, lng: 35.08 };
  const second = f.out({ ...draft, invoiceNumber: "S-151", buyer: { ...draft.buyer, mapPin } });
  f.run({ kind: "buyer", token: f.parcel(second).buyerToken }, { type: "buyerDirections", landmark: "Green gate" });
  f.now.setMinutes(f.now.getMinutes() + 1);
  f.run(driver, { type: "completeDelivery", parcelId: second, ...proof, receipt: { ...receipt, number: "C-02" } });
  f.out({ ...draft, invoiceNumber: "S-152" });
  for (const value of [phone, "+972 59-900-0099", "٠٥٩٩٠٠٠٠٩٩", "00970(0)599000099"]) {
    expect(lastDropOffFor(f.s, merchant, value)).toMatchObject({ landmark: "Green gate", mapPin });
  }
  for (const value of ["", "599000099", "059900009", "0599000091"]) {
    expect(lastDropOffFor(f.s, merchant, value)).toBeUndefined();
  }
  for (const actor of [user(other), user(dispatch), user(driver), user(finance)]) {
    expect(lastDropOffFor(f.s, actor, phone)).toBeUndefined();
  }
  const paused = { ...f.s, areas: f.s.areas.map(area => ({ ...area, active: false })) };
  expect(lastDropOffFor(paused, merchant, phone)).toBeUndefined();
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
