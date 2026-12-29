import { expect, it } from "vitest";
import { conversationsFor } from "./conversations";
import { pickupCancellation } from "./dispatch";
import { create, dispatch, draft, driver, fixture, other, proof, receipt, shop, user, window } from "./fixtures";
import { sharesFor, shiftAmounts } from "./money";
import { boardStatusFor, execute, offersFor, parcelFor, suggestFee, suggestPlan, type Command, type ParcelDraft } from "./index";

const parcelId = "ABU-1";
const accept = { type: "assignParcels", parcelIds: [parcelId], assignee: { kind: "driver", userId: driver } } satisfies Command;

it("allows a new trip while waiting and locks the agreed trip details after acceptance", () => {
  const f = fixture();
  f.run(shop, create);
  const changed: ParcelDraft = { ...draft, pickupAt: "2026-12-25T12:00:00Z", size: "large",
    weightGrams: 3000, vehicles: ["van"], itemAgorot: 16000,
    buyer: { ...draft.buyer, areaId: "dura", locality: f.s.areas[2].name } };
  const edit = (changes: Partial<ParcelDraft>) => ({ type: "editParcel", parcelId, draft: { ...changed, ...changes } } as const);
  f.run(shop, edit({}));
  expect(f.parcel().window).toEqual({ ...window, from: "14:00", to: "17:00" });
  f.run(dispatch, accept);
  for (const diff of [{ size: "medium" }, { itemAgorot: 17000, feeAgorot: 1000 }, { pickupAt: undefined },
    { feeAgorot: 1000 }, { itemAgorot: 1 }, { weightGrams: 2500 }, { contents: "Books" }, { buyer: draft.buyer },
    { buyer: { ...changed.buyer, locality: draft.buyer.locality } }] satisfies Partial<ParcelDraft>[]) {
    f.blocked(shop, edit(diff), "wrong_status");
  }
  f.blocked(shop, edit({ pickup: { placeId: "other-place" } }), "wrong_status");
  const token = f.parcel().buyerToken;
  const buyer = { ...changed.buyer, name: "Safa A", phone: "0599000098", landmark: "School" };
  f.now.setTime(Date.parse(changed.pickupAt!) + 1000);
  f.run(shop, edit({ buyer }));
  expect(f.parcel().buyer).toEqual(buyer);
  expect(f.parcel().buyerToken).not.toBe(token);
  f.run(shop, { type: "cancelParcel", parcelId, reason: "Duplicate" });
  const inbox = (id: string) => conversationsFor(f.s, user(id)).flatMap(t => t.entries);
  expect(inbox(driver)).toMatchObject([{ type: "message", parcelIds: [],
    message: { template: "pickup_cancelled_driver", values: { parcelId } } }]);
  expect(inbox(dispatch)).toContainEqual(expect.objectContaining({ parcelIds: [parcelId],
    message: expect.objectContaining({ template: "pickup_cancelled_driver" }) }));
  expect(inbox(other)).toHaveLength(0);
  expect(f.s.messages.at(-1)).toMatchObject({ template: "pickup_cancelled_driver", parcelId,
    to: { kind: "driver", address: f.s.users.find(u => u.id === driver)!.phone } });
});

it("ties invalid pickup edits to the field and keeps the previous window", () => {
  const f = fixture();
  f.run(shop, create);
  const edit = { type: "editParcel", parcelId, draft: { ...draft, pickupAt: new Date(+f.now - 1).toISOString() } } as const;
  expect(execute(f.s, user(shop), edit, f.env)).toMatchObject({ ok: false, error: { field: "pickupAt" } });
  expect(f.parcel().window?.from).toBe("12:00");
});

it("skips a cancelling driver when planning again", () => {
  const f = fixture();
  f.run(shop, create);
  f.run(dispatch, accept);
  f.run(driver, pickupCancellation(f.parcel(parcelId)));
  const plan = suggestPlan(f.s, user(dispatch), window.day, f.now)!;
  expect(plan.runs.find(r => r.parcelIds.includes(parcelId))?.driverId).toBe(other);
  f.run(dispatch, { type: "applyPlan", day: window.day, runs: plan.runs });
  expect(f.parcel().status).toBe("confirmed");
  expect(f.s.messages.filter(m => m.template === "pickup_accepted")).toHaveLength(2);
});

it("uses only this driver's stops for the estimate when there is no location", () => {
  const f = fixture();
  const id = f.out();
  const distance = () => suggestPlan(f.s, user(dispatch), window.day, f.now)!.runs
    .find(r => r.parcelIds.includes(id))!.after.distanceKm;
  expect(distance()).toBeCloseTo(0);
  f.run(shop, { ...create, submitKey: "second", draft: { ...draft, invoiceNumber: "second",
    buyer: { ...draft.buyer, mapPin: { lat: 31.7, lng: 35.2 } } } });
  f.run(dispatch, { ...accept, parcelIds: ["ABU-2"], assignee: { kind: "driver", userId: other } });
  expect(distance()).toBeCloseTo(0);
});

it("keeps the accepted price when correcting directions after a settings change", () => {
  const f = fixture();
  f.run(shop, create);
  f.run(dispatch, accept);
  const state = { ...f.s, settings: { ...f.s.settings, maxAmountDueAgorot: 1, serviceFeeBps: 500 } };
  const buyer = { ...draft.buyer, mapPin: { lat: 31.55, lng: 35.09 } };
  const result = execute(state, user(shop), { type: "editParcel", parcelId, draft: { ...draft, buyer } }, f.env);
  expect(result).toMatchObject({ ok: true, value: { parcels: [{ buyer: { mapPin: buyer.mapPin },
    amountDueAgorot: f.parcel().amountDueAgorot, feeAgorot: f.parcel().feeAgorot,
    serviceFeeAgorot: f.parcel().serviceFeeAgorot, serviceFeeBps: 250 }] } });
});

it("takes a tracked warehouse shipment for a saved customer from quote to cash handover", () => {
  const f = fixture();
  f.s.users.find(u => u.id === driver)!.online = true;
  f.run(shop, { type: "saveCustomer", customer: draft.buyer });
  const customerId = f.s.customers![0].id;
  const [store, warehouse] = f.s.shops.find(s => s.id === "shop-shoes")!.pickupPlaces!;
  const pickup = { placeId: warehouse.id };
  const quote = suggestFee(f.s, user(shop), { ...draft, pickup }, f.now)!;
  expect(quote.km).toBeGreaterThan(suggestFee(f.s, user(shop), draft, f.now)!.km!);
  f.run(shop, { ...create, customerId, sendTracking: true, draft: { ...draft, pickup, feeAgorot: quote.feeAgorot } });
  const customers = f.s.customers;
  expect(customers).toMatchObject([{ id: customerId, parcelIds: [parcelId] }]);
  expect(f.parcel()).toMatchObject({ pickup: warehouse, amountDueAgorot: draft.itemAgorot + quote.feeAgorot });
  const card = () => offersFor(f.s, user(driver), f.now)[0];
  expect(card()).toMatchObject({ pickups: [{ town: warehouse.locality, name: { en: "Khutwa Shoes" } }],
    payAgorot: quote.feeAgorot });
  f.now.setMinutes(f.now.getMinutes() + 6);
  const status = boardStatusFor(f.s, user(shop), parcelId, f.now)!;
  expect(status.state).toBe("no_takers");
  const feeAgorot = status.raiseToAgorot!;
  expect(feeAgorot).toBeGreaterThan(quote.feeAgorot);
  f.run(shop, { type: "raiseFee", parcelId, feeAgorot });
  const total = draft.itemAgorot + feeAgorot, service = Math.round(total * 0.025);
  const messages = () => f.s.messages.filter(m => m.to.kind === "buyer");
  expect(messages()).toMatchObject([
    { template: "tracking_buyer", values: { tracking: f.parcel().trackingNumber } },
    { template: "fee_changed_buyer", values: { amount: String(total), tracking: f.parcel().trackingNumber } },
  ]);
  expect(f.s.customers).toEqual(customers);
  expect(card().payAgorot).toBe(feeAgorot);
  f.run(driver, { type: "acceptOffer", ...f.offer(driver, parcelId) });
  f.blocked(shop, { type: "changePickup", parcelId, pickup: { placeId: store.id } }, "wrong_status");
  expect(parcelFor(f.s, user(driver), parcelId)).toMatchObject({ pickup: warehouse, buyerToken: "",
    amountDueAgorot: total, feeAgorot, serviceFeeAgorot: 0, serviceFeeBps: 0 });
  expect(parcelFor(f.s, user(shop), parcelId)?.buyerToken).toBe("");
  f.run(driver, { type: "markPickedUp", parcelId });
  f.run(driver, { type: "startDelivery", parcelIds: [parcelId] });
  f.run(driver, { type: "completeDelivery", parcelId, ...proof, receipt: { ...receipt, amountAgorot: total } });
  expect(messages().filter(m => m.template === "fee_changed_buyer")).toHaveLength(1);
  expect(f.parcel()).toMatchObject({ status: "delivered", pickup: warehouse, serviceFeeAgorot: service });
  expect(sharesFor(f.parcel())).toMatchObject({ collectedAgorot: total, feeAgorot,
    serviceFeeAgorot: service, netAgorot: draft.itemAgorot - service });
  expect(shiftAmounts(f.s, driver)).toMatchObject({ collectedAgorot: total, earnedAgorot: feeAgorot,
    keepAgorot: feeAgorot, handOverAgorot: draft.itemAgorot, driverOwedAgorot: 0 });
});
