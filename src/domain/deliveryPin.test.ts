import { expect, it } from "vitest";
import { briefingFor } from "./briefing";
import { pickupCancellation } from "./dispatch";
import { driverChatsFor } from "./driverChat";
import { admin, create, dispatch, draft, driver, finance, fixture, other, owner, proof, receipt, shop, user, window } from "./fixtures";
import { parcelFor, runFor, type AppState, type LatLng } from "./index";
import { lastDropOffFor } from "./merchantHistory";
import { publicTracking } from "./publicTracking";
import { scopeState } from "./scope";
import { whereabouts } from "./whereabouts";

const parcelId = "ABU-1";
const general = { ...draft, buyer: { ...draft.buyer, landmark: "", general: true } };
const door = { lat: 31.533147, lng: 35.094712 };
const request = { type: "sendChat", contact: "recipient:" + parcelId, text: "", requestLocation: true } as const;
const share = (driverKey: string, mapPin: LatLng = door) => ({ type: "buyerDirections", mapPin, driverKey } as const);

function booking() {
  const f = fixture();
  f.run(shop, { ...create, draft: general });
  const buyer = { kind: "buyer", token: f.parcel().buyerToken } as const;
  const assign = (id: string | null = driver) => f.run(dispatch, { type: "assignParcels", parcelIds: [parcelId],
    assignee: id ? { kind: "driver", userId: id } : { kind: "carrier" } });
  const card = () => driverChatsFor(scopeState(f.s, buyer, f.now), buyer)[0];
  const job = (id = driver) => driverChatsFor(scopeState(f.s, user(id), f.now), user(id))[0];
  return { f, buyer, assign, card, job };
}

it("books a served town alone and leaves a saved customer with that town", () => {
  const { f } = booking();
  expect(f.parcel().buyer).toMatchObject({ general: true, locality: draft.buyer.locality, landmark: "" });
  expect(f.s.customers).toMatchObject([{ areaId: "hebron", locality: draft.buyer.locality }]);
  const outside = { ...general.buyer, locality: { en: "Unknown", ar: "غير معروف" } };
  f.blocked(shop, { type: "editParcel", parcelId, draft: { ...general, buyer: outside } }, "area_unavailable");
});

it("lets the assigned driver request the door and the recipient share and revise it privately", () => {
  const { f, buyer, assign, card, job } = booking();
  assign();
  const key = card().key;
  const booked = f.parcel().buyer;
  const checks = () => briefingFor(scopeState(f.s, user(dispatch), f.now), user(dispatch), f.now)!.deliveries[0].checks;
  expect(checks()).toContain("directions");
  expect(card().location).toMatchObject({ town: draft.buyer.locality, start: f.s.areas[0].center });
  expect(job().location?.pin).toBeUndefined();
  f.run(driver, request);
  f.run(driver, request);
  expect(card()).toMatchObject({ unread: 1, messages: [{ locationRequested: true, mine: false }] });
  expect(f.s.messages.at(-1)?.template).toBe("driver_message_buyer");
  f.run(buyer, share(key));
  f.run(buyer, share(key));
  expect(checks()).not.toContain("directions");
  expect(job().unread).toBe(1);
  expect(job().messages.at(-1)).toMatchObject({ locationShared: true, mine: false });
  expect(job().location?.pin).toEqual(door);
  expect(card().location?.pin).toEqual(door);
  expect(parcelFor(f.s, user(driver), parcelId)?.buyer.mapPin).toEqual(door);
  f.run(driver, { type: "readChat", contact: request.contact });
  f.run(driver, { type: "markPickedUp", parcelId });
  f.run(driver, { type: "startDelivery", parcelIds: [parcelId] });
  const newDoor = { lat: 31.534596, lng: 35.094561 };
  f.run(buyer, share(key, newDoor));
  f.run(dispatch, { type: "reorderStops", driverId: driver, parcelIds: [parcelId] });
  expect(card().key).toBe(key);
  expect(job().unread).toBe(1);
  expect(job().location?.pin).toEqual(newDoor);
  expect(f.parcel()).toMatchObject({ feeAgorot: draft.feeAgorot, amountDueAgorot: 15000, buyer: booked });
  expect(f.parcel().buyer.mapPin).toBeUndefined();
  function directions(state: AppState) {
    expect(parcelFor(state, user(driver), parcelId)?.buyer.mapPin).toEqual(newDoor);
    const route = runFor(state, user(driver), driver, window.day, f.now)!;
    expect(route.points.find(p => p.kind === "delivery")?.at).toEqual(newDoor);
  }
  const view = scopeState(f.s, user(driver), f.now);
  directions(f.s);
  directions(view);
  expect(JSON.stringify(view)).not.toContain(String(door.lat));
  for (const person of [shop, other, dispatch, admin, finance, owner]) {
    const copy = scopeState(f.s, user(person), f.now);
    for (const pin of [door, newDoor]) expect(JSON.stringify(copy), person).not.toContain(String(pin.lat));
  }
  const publicPage = publicTracking(f.s, f.parcel().trackingNumber);
  expect(publicPage?.town).toEqual(draft.buyer.locality);
  expect(JSON.stringify([publicPage, f.s.messages, f.s.audit, f.s.customers])).not.toContain(String(newDoor.lat));
  f.run(driver, { type: "completeDelivery", parcelId, ...proof, receipt });
  expect(job().location).toBeUndefined();
  expect(card().location).toBeUndefined();
  expect(parcelFor(f.s, user(driver), parcelId)?.buyer.mapPin).toBeUndefined();
  expect(lastDropOffFor(f.s, user(shop), draft.buyer.phone!)?.mapPin).toBeUndefined();
  f.blocked(buyer, share(key), "wrong_status");
});

it("accepts only a real pin in the booked service area from the private recipient", () => {
  const { f, buyer, assign, card } = booking();
  expect(card()).toBeUndefined();
  f.blocked(buyer, share("no driver"), "wrong_status");
  assign(null);
  f.blocked(buyer, share("carrier"), "wrong_status");
  assign();
  const key = card().key;
  f.blocked(shop, share(key), "not_allowed");
  f.blocked(driver, share(key), "not_allowed");
  f.blocked(other, request, "not_allowed");
  f.blocked(buyer, { ...request, contact: key }, "not_allowed");
  f.blocked(buyer, share(key, { ...door, lat: 91 }), "missing_field");
  f.blocked(buyer, share(key, { lat: 31.7054, lng: 35.2024 }), "area_unavailable");
  f.blocked(buyer, share(key, { lat: 30, lng: 34 }), "area_unavailable");
  expect(card().messages).toEqual([]);
  f.run(buyer, share(key));
  f.blocked(driver, request, "wrong_status");
  f.run(buyer, { type: "buyerRefuse", reason: "Wrong order" });
  f.blocked(buyer, share(key), "wrong_status");
  expect(card().location).toBeUndefined();
  expect(parcelFor(f.s, user(driver), parcelId)?.buyer.mapPin).toBeUndefined();
});

it("never carries a pin over a reassignment, cancellation or new private link", () => {
  const { f, buyer, assign, card, job } = booking();
  assign();
  const first = card().key;
  f.run(buyer, share(first));
  assign(other);
  expect(card().location?.pin).toBeUndefined();
  expect(job(other).location?.pin).toBeUndefined();
  expect(job()).toBeUndefined();
  f.blocked(buyer, share(first), "assignment_changed");
  f.run(buyer, share(card().key));
  f.run(other, pickupCancellation(f.parcel()));
  expect(card()).toBeUndefined();
  assign();
  f.blocked(buyer, share(first), "assignment_changed");
  expect(job().location?.pin).toBeUndefined();
  f.run(buyer, share(card().key));
  const updated = { ...general, buyer: { ...general.buyer, phone: "0569000998" } };
  f.run(shop, { type: "editParcel", parcelId, draft: updated });
  expect(job().location?.pin).toBeUndefined();
  expect(job().messages).toEqual([]);
  f.blocked(buyer, share(first), "not_found");
});

it("keeps another recipient from seeing the driver close to a privately shared door", () => {
  const f = fixture();
  const before = f.out({ ...draft, invoiceNumber: "Other" });
  const id = f.out(general);
  const buyer = { kind: "buyer", token: f.parcel(id).buyerToken } as const;
  f.run(buyer, share(driverChatsFor(f.s, buyer)[0].key));
  f.run(driver, { type: "shareLocation", source: "phone", at: { lat: 31.55, lng: 35.1 } });
  expect(whereabouts(f.s, before, "live", f.now)?.driver).not.toBeNull();
  f.run(driver, { type: "shareLocation", source: "phone", at: door });
  expect(whereabouts(f.s, before, "live", f.now)?.driver).toBeNull();
});
