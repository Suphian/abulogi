import { expect, it } from "vitest";
import { dispatch, draft, driver, finance, fixture, other, owner, proof, receipt, shop, user } from "./fixtures";
import { buyerView, dayOf, exceptionsFor, issuesFor, ownerReport, parcelFor, runFor } from "./index";
import { conversationsFor } from "./conversations";
import { driverHandovers } from "./reads";
import { inventoryFor, salesFor } from "./merchant";
import { deliveryPlan } from "./optimize";

it("routes buyer requests to the customer thread and counts current ratings only once", () => {
  const f = fixture();
  f.out();
  const buyer = { kind: "buyer", token: f.parcel().buyerToken } as const;
  f.run(buyer, { type: "buyerSupport", note: "Alternate entrance?" });
  f.run(buyer, { type: "buyerComplaint", note: "Damaged box" });
  f.run(buyer, { type: "buyerRating", stars: 2 });
  f.run(buyer, { type: "buyerRating", stars: 4 });
  const pending = conversationsFor(f.s, user(dispatch)).filter(thread => thread.needsAnswer);
  expect(pending.map(thread => thread.kind)).toEqual(["buyer"]);
  expect(pending[0].entries.filter(e => e.type === "question")).toMatchObject([
    { from: "buyer", canAnswer: true }, { from: "buyer", canAnswer: true },
  ]);
  for (const issue of f.s.issues) f.run(dispatch, { type: "resolveIssue", issueId: issue.id, resolution: "Reply for buyer" });
  expect(conversationsFor(f.s, user(dispatch)).find(t => t.kind === "buyer")?.needsAnswer).toBe(false);
  for (const id of [shop, driver]) {
    expect(JSON.stringify(conversationsFor(f.s, user(id)))).not.toMatch(/Alternate entrance|Damaged box|Reply for buyer/);
  }
  const day = dayOf(f.now);
  expect(ownerReport(f.s, user(owner), day, day)).toMatchObject({
    ratings: 1, averageRating: 4, complaints: 1, supportRequests: 1,
  });
  expect(ownerReport(f.s, user(owner), "2026-12-26", "2026-12-26")).toMatchObject({
    ratings: 0, averageRating: null, complaints: 0, supportRequests: 0,
  });
});

it("pauses route and cash collection when a customer or merchant intervenes at the door", () => {
  const f = fixture();
  const parcelId = f.out();
  const buyer = { kind: "buyer", token: f.parcel().buyerToken } as const;
  const route = () => runFor(f.s, user(driver), driver, dayOf(f.now), f.now)!;
  const complete = { type: "completeDelivery", parcelId, ...proof, receipt } as const;
  f.run(buyer, { type: "buyerReschedule", preferredDay: "2026-12-26" });
  f.blocked(driver, complete, "on_hold");
  expect(route()).toMatchObject({ deliveries: [], toCollectAgorot: 0 });
  expect(buyerView(f.s, buyer.token)?.stopsAhead).toBeNull();
  f.run(buyer, { type: "buyerConfirm" });
  expect(route().toCollectAgorot).toBe(15000);
  f.run(shop, { type: "requestReturn", parcelId, reason: "Change size" });
  f.blocked(driver, complete, "on_hold");
  expect(route()).toMatchObject({ deliveries: [], toCollectAgorot: 0 });
  f.run(dispatch, { type: "startReturn", parcelId, reason: "Change size" });
  expect(route().returns.map(p => p.id)).toEqual([parcelId]);
});

it("shows only the driver's own handover totals and the latest matching status", () => {
  const f = fixture();
  const parcelId = f.out();
  f.run(driver, { type: "completeDelivery", parcelId, ...proof, receipt });
  f.run(driver, { type: "endShift", countedAgorot: 14900, note: "Short" });
  const rows = (id: string) => driverHandovers(f.s, user(id), dayOf(f.now));
  expect(rows(driver)).toMatchObject([{ expectedAgorot: 15000, receivedAgorot: 14900, status: "submitted" }]);
  const remittanceId = rows(driver)[0].id;
  f.run(finance, { type: "matchRemittance", remittanceId });
  expect(rows(driver)[0].status).toBe("short");
  f.run(finance, { type: "resolveShortage", remittanceId, note: "Finance note" });
  expect(rows(driver)[0].status).toBe("matched");
  expect(rows(driver)[0]).not.toHaveProperty("resolution");
  for (const id of [other, dispatch, shop]) expect(rows(id)).toEqual([]);
});

it("keeps prepaid sales in the merchant's report and off the driver's collection list", () => {
  const f = fixture();
  const parcelId = f.out({ ...draft, payment: "prepaid", amountDueAgorot: 0, prepaidAgorot: 24999 });
  expect(parcelFor(f.s, user(driver), parcelId)?.prepaidAgorot).toBeUndefined();
  expect(buyerView(f.s, f.parcel().buyerToken)?.amountDueAgorot).toBe(0);
  f.run(driver, { type: "completeDelivery", parcelId, ...proof });
  expect(salesFor(f.s, user(shop), "")).toMatchObject({ recorded: 24999, prepaidTotal: 24999, paid: 0, missingValues: 0 });
});

it("keeps stock separate and detects stale counts", () => {
  const f = fixture();
  const stock = { type: "saveStock", name: "Shoe", sku: "blue", quantity: 4, threshold: 1 } as const;
  f.run(shop, stock);
  f.blocked(shop, stock, "wrong_status");
  f.blocked(shop, { ...stock, previous: 4, quantity: -1 }, "missing_field");
  f.run(shop, { ...stock, previous: 4, quantity: 1 });
  f.blocked(shop, { ...stock, previous: 4 }, "wrong_status");
  expect(inventoryFor(f.s, user(shop))).toMatchObject([{ sku: "BLUE", quantity: 1 }]);
  expect(inventoryFor(f.s, user("u-shop-phones"))).toEqual([]);
});

it("ties alerts, complaints and ratings to the private link and routes the complaint to dispatch", () => {
  const f = fixture();
  f.out();
  const token = f.parcel().buyerToken;
  const buyer = { kind: "buyer", token } as const;
  const complaint = { type: "buyerComplaint", note: "Box dented" } as const;
  f.run(buyer, complaint);
  f.blocked(buyer, complaint, "wrong_status");
  const issue = exceptionsFor(f.s, user(dispatch), f.now).find(i => i.issue)?.issue;
  expect(issue?.note).toBe(complaint.note);
  expect(issuesFor(f.s, user(shop))).toEqual([]);
  f.run(dispatch, { type: "resolveIssue", issueId: issue!.id, resolution: "Replacement sent" });
  f.blocked(buyer, { type: "buyerRating", stars: 6 }, "missing_field");
  f.run(buyer, { type: "buyerRating", stars: 4 });
  expect(buyerView(f.s, token)).toMatchObject({ stars: 4, complaints: [{ resolution: "Replacement sent" }] });
  f.out({ ...draft, invoiceNumber: "next" });
  expect(buyerView(f.s, f.parcel("ABU-2").buyerToken)?.complaints).toEqual([]);
  expect(buyerView(f.s, token)?.alerts.every(m => m.values.parcelId === "ABU-1")).toBe(true);
});

it("counts delivered COD and sends a completion alert without the signature", () => {
  const f = fixture();
  const parcelId = f.out();
  f.run(driver, { type: "completeDelivery", parcelId, receipt, ...proof });
  const alert = buyerView(f.s, f.parcel().buyerToken)?.alerts[0];
  expect(alert?.template).toBe("delivered_buyer");
  expect(alert?.values.signedBy).toBeUndefined();
  expect(salesFor(f.s, user(shop), "")).toMatchObject({ paid: 15000, count: 1 });
  expect(salesFor(f.s, user(shop), "2027")).toMatchObject({ paid: 0, count: 0 });
  expect(salesFor(f.s, user("u-shop-phones"), "").count).toBe(0);
});

it("shortens a driver's own route and rejects an outdated preview", () => {
  const f = fixture();
  const hub = f.s.settings.hub.at;
  for (const offset of [0.08, 0.01, 0.04]) {
    f.out({ ...draft, invoiceNumber: String(offset), buyer: { ...draft.buyer, mapPin: { ...hub, lat: hub.lat + offset } } });
  }
  const route = () => runFor(f.s, user(driver), driver, dayOf(f.now), f.now)!;
  const plan = deliveryPlan(route(), hub)!;
  expect(plan.after).toBeLessThan(plan.before);
  f.blocked(driver, { type: "optimizeRoute", expected: ["foreign"] }, "wrong_status");
  const expected = plan.order.map(p => p.id);
  f.run(driver, { type: "optimizeRoute", expected });
  expect(route().deliveries.map(p => p.id)).toEqual(expected);
});
