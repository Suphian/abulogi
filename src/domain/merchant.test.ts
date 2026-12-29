import { describe, expect, it } from "vitest";
import { create, dispatch, draft, driver, finance, fixture, proof, receipt, shop, user } from "./fixtures";
import { execute } from "./index";
import { codFor, customersFor, salesCsv, salesFor } from "./merchant";
import { inspectionFor, lastDropOffFor } from "./merchantHistory";

const other = "u-shop-phones";
const merchant = user(shop);
const parcelId = "ABU-1";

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

describe("return inspection", () => {
  it("records the condition only once after hand-back by the driver", () => {
    const f = fixture();
    f.out();
    f.run(shop, { type: "requestReturn", parcelId, reason: "Exchange" });
    expect(codFor(f.s, merchant).paused.total).toBe(15000);
    f.run(dispatch, { type: "startReturn", parcelId, reason: "Exchange" });
    expect(codFor(f.s, merchant).paused.total).toBe(0);
    const hand = { type: "handBackReturn", parcelId, receivedBy: "Sameer" } as const;
    const inspect = { type: "inspectReturn", parcelId, condition: "sellable" } as const;
    f.blocked(shop, inspect, "wrong_status");
    f.run(driver, hand);
    f.blocked(driver, hand, "wrong_status");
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
    expect(salesFor(f.s, merchant, "").count).toBe(0);
  });

  it.each(["sellable", "damaged", "missing"] as const)("handles a %s carrier return once", condition => {
    const f = fixture();
    f.run(shop, create);
    f.run(dispatch, { type: "assignParcels", parcelIds: [parcelId], assignee: { kind: "carrier" } });
    f.run(dispatch, { type: "markPickedUp", parcelId });
    f.run(dispatch, { type: "startReturn", parcelId, reason: "Exchange" });
    f.run(dispatch, { type: "importCarrierReport", rows: [{ line: 1, parcelId, outcome: "returned",
      signedBy: "Sameer", at: f.now.toISOString(), amountAgorot: 0, method: "cash", receiptNumber: "" }] });
    f.run(shop, { type: "inspectReturn", parcelId, condition });
    expect(f.parcel().inspectionPending).toBe(false);
    expect(inspectionFor(f.s, merchant, parcelId)?.condition).toBe(condition);
    f.blocked(shop, { type: "inspectReturn", parcelId, condition: "sellable" }, "wrong_status");
    expect(f.s.issues).toHaveLength(0);
  });
});

it("offers only the latest successful drop-off for that shop and exact normalized phone", () => {
  const f = fixture();
  f.out();
  const phone = draft.buyer.phone!;
  expect(lastDropOffFor(f.s, merchant, phone)).toBeUndefined();
  f.run(driver, { type: "completeDelivery", parcelId, ...proof, receipt });
  const mapPin = { lat: 31.54, lng: 35.08 };
  const second = f.out({ ...draft, invoiceNumber: "S-151", buyer: { ...draft.buyer, mapPin } });
  f.run({ kind: "buyer", token: f.parcel(second).buyerToken }, { type: "buyerDirections", landmark: "Green gate" });
  f.now.setMinutes(f.now.getMinutes() + 1);
  f.run(driver, { type: "completeDelivery", parcelId: second, ...proof, receipt: { ...receipt, number: "C-02" } });
  f.out({ ...draft, invoiceNumber: "S-152" });
  for (const value of [phone, "599000099", "+972 59-900-0099", "٠٥٩٩٠٠٠٠٩٩", "00970(0)599000099"]) {
    expect(lastDropOffFor(f.s, merchant, value)).toMatchObject({ landmark: "Green gate", mapPin });
  }
  for (const value of ["", "059900009", "0599000091"]) {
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

it("reports separate expected and unpaid COD, waived balances and prepaid orders by delivery date", () => {
  const f = fixture();
  f.out({ ...draft, invoiceNumber: "=10+1" });
  const balances = () => codFor(f.s, merchant);
  expect(balances().expected.total).toBe(15000);
  expect(codFor(f.s, user(other)).expected.orders).toEqual([]);
  f.run(driver, { type: "completeDelivery", parcelId, ...proof,
    receipt: { ...receipt, amountAgorot: 9000 }, partReason: "Pay later" });
  expect(balances().expected.total).toBe(0);
  expect(balances().remaining).toMatchObject({ total: 6000, orders: [{ id: parcelId, balanceAgorot: 6000 }] });
  f.run(finance, { type: "waiveBalance", parcelId, reason: "Discount" });
  expect(balances().remaining.orders).toEqual([]);
  const id = f.out({ ...draft, invoiceNumber: "prepaid", payment: "prepaid", itemAgorot: 0 });
  expect(balances().expected.total).toBe(2000);
  f.run(driver, { type: "completeDelivery", parcelId: id, ...proof, receipt: { ...receipt, number: "PP", amountAgorot: 2000 } });
  expect(salesFor(f.s, merchant, "", "2026-12-24").count).toBe(0);
  const report = salesFor(f.s, merchant, "2026-12-25", "2026-12-25");
  expect(report).toMatchObject({ count: 2, paid: 11000, recorded: 13000, driverFees: 4000, serviceFees: 275, net: 6725, prepaid: 1, balance: 0, waived: 6000 });
  expect(salesCsv(report)).toContain('"\'=10+1","on_delivery","90.00","0.00","60.00","0.00","90.00","130.00","20.00","2.25","67.75"');
  expect(salesCsv(report)).toContain('"prepaid","20.00","0.00","0.00","0.00","20.00","","20.00","0.50",-0.5');
  expect(salesCsv(salesFor(f.s, user(other), ""))).not.toContain(parcelId);
});
