import { expect, it } from "vitest";
import { dispatch, draft, driver, fixture, proof, receipt, shop, user } from "./fixtures";
import { buyerView, dayOf, exceptionsFor, issuesFor, runFor } from "./index";
import { inventoryFor, salesFor } from "./merchant";
import { deliveryPlan } from "./optimize";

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
