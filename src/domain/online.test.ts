import { expect, it } from "vitest";
import { pickupCancellation } from "./dispatch";
import {
  admin, dispatch, draft, driver, finance, fixture, other, owner, proof, receipt, shop, user, waiting, window,
} from "./fixtures";
import {
  driversFor, execute, offersFor, parcelFor, runFor, suggestPlan, unclaimedFor, type Actor, type Command,
} from "./index";
import { offerTaken, stopsOn } from "./online";

type Fixture = ReturnType<typeof fixture>;
const isOnline = (f: Fixture, id: string) => !!f.s.users.find(u => u.id === id)!.online;
const offers = (f: Fixture, who: string | Actor, state = f.s) =>
  offersFor(state, typeof who === "string" ? user(who) : who, f.now);
const unclaimed = (f: Fixture, who = dispatch) => unclaimedFor(f.s, user(who), f.now);
const pickups = (f: Fixture) => runFor(f.s, user(driver), driver, window.day, f.now)!
  .pickups.flatMap(group => group.parcels).map(p => p.id);

/** Karam is the only driver online unless a test says otherwise. */
function working() {
  const f = fixture();
  f.run(other, { type: "setOnline", online: false });
  f.run(driver, { type: "setOnline", online: true });
  return f;
}

it("keeps a driver offline until they turn it on themselves", () => {
  const f = fixture();
  expect(isOnline(f, driver)).toBe(false);
  for (const who of [owner, admin, dispatch, finance, shop]) f.blocked(who, { type: "setOnline", online: true }, "not_allowed");
  expect(isOnline(f, driver)).toBe(false);
  f.run(driver, { type: "setOnline", online: true });
  expect(isOnline(f, driver)).toBe(true);
  // A second tap changes nothing, so other tabs have nothing to redraw.
  const before = f.s;
  expect(f.run(driver, { type: "setOnline", online: true })).toBe(before);
  f.run(driver, { type: "setOnline", online: false });
  expect(isOnline(f, driver)).toBe(false);
});

it("starts an invited driver offline", () => {
  const f = fixture();
  f.run(admin, { type: "inviteUser", name: draft.buyer.locality, roles: ["driver"], phone: "0599000098", email: "new@example.test" });
  const { id } = f.s.users.at(-1)!;
  f.run(id, { type: "acceptInvite", userId: id });
  expect(isOnline(f, id)).toBe(false);
});

const endings: [string, string, Command][] = [
  ["ends the shift", driver, { type: "endShift", countedAgorot: 0 }],
  ["signs out", driver, { type: "signOutDevice", userId: driver, sessionId: "device" }],
  ["signs out everywhere", driver, { type: "signOutEverywhere", userId: driver }],
  ["is signed out by an admin", admin, { type: "signOutDevice", userId: driver, sessionId: "device" }],
  ["gets a new phone number", admin, { type: "changePhone", userId: driver, phone: "0599000098", verifiedWith: "Call" }],
  ["gets a new area", admin, { type: "changeRoles", userId: driver, roles: ["driver"], areaIds: ["hebron"] }],
  ["is suspended", admin, { type: "suspendUser", userId: driver }],
];

it.each(endings)("goes offline when the driver %s, and nobody else does", (_, by, command) => {
  const f = working();
  f.run(other, { type: "setOnline", online: true });
  const sessions = [{ id: "device", device: "Phone", lastSeenAt: "2026-12-25T09:00:00Z" }];
  const state = { ...f.s, users: f.s.users.map(u => u.id === driver ? { ...u, sessions } : u) };
  const result = execute(state, user(by), command, f.env);
  if (!result.ok) throw new Error(result.error.code);
  expect(result.value.users.filter(u => u.online).map(u => u.id)).toEqual([other]);
});

it("stays online through a delivery and a change of person elsewhere", () => {
  const f = working();
  const id = f.out();
  f.run(driver, { type: "completeDelivery", parcelId: id, ...proof, receipt });
  f.run(finance, { type: "signOutEverywhere", userId: finance });
  expect(isOnline(f, driver)).toBe(true);
});

it("drivers can still browse, accept and reject with the old offline flag", () => {
  const f = working();
  const mine = waiting(f);
  f.run(driver, { type: "acceptOffer", ...f.offer(driver, mine) });
  const open = waiting(f);
  expect(offers(f, driver).map(o => o.parcelIds)).toEqual([[open]]);

  const accepted = f.parcel(mine), last = f.offer(driver, open);
  f.run(driver, { type: "setOnline", online: false });
  expect(offers(f, driver).map(o => o.parcelIds)).toEqual([[open]]);
  expect(execute(f.s, user(driver), { type: "acceptOffer", ...last }, f.env).ok).toBe(true);
  f.run(driver, { type: "passOffer", ...last });
  expect(offers(f, driver)).toEqual([]);
  expect(f.parcel(mine)).toEqual(accepted);
  expect(pickups(f)).toEqual([mine]);
  // It is not back on the board for anyone else.
  f.run(other, { type: "setOnline", online: true });
  expect(offers(f, other).map(o => o.parcelIds)).toEqual([[open]]);

  f.run(driver, { type: "markPickedUp", parcelId: mine });
  f.run(driver, { type: "startDelivery", parcelIds: [mine] });
  f.run(driver, { type: "completeDelivery", parcelId: mine, ...proof, receipt });
  expect(f.parcel(mine).status).toBe("delivered");
  expect(isOnline(f, driver)).toBe(false);
});

it("offers work to active drivers only: their pay and both ends of the trip, nothing about the customer or the shop's money", () => {
  const f = working();
  const id = waiting(f);
  const { feeAgorot, amountDueAgorot, buyerToken } = f.parcel(id);
  const buyer = { kind: "buyer", token: buyerToken } as const;
  expect(offers(f, other)).toHaveLength(1);
  for (const who of [dispatch, owner, admin, shop, buyer]) expect(offers(f, who)).toEqual([]);
  const [offer] = offers(f, driver);
  const { name } = f.s.shops.find(s => s.id === "shop-shoes")!;
  expect(offer).toMatchObject({ parcelIds: [id], payAgorot: feeAgorot,
    pickups: [{ name, parcelIds: [id] }], dropoffs: [{ town: draft.buyer.locality, parcelIds: [id] }] });
  expect(offer.pickupAt).toBeUndefined();
  const shown = JSON.stringify(offer);
  for (const secret of [draft.buyer.name, "599000099", draft.buyer.landmark, String(amountDueAgorot), "serviceFee"]) {
    expect(shown).not.toContain(secret);
  }
  expect(parcelFor(f.s, user(driver), id)).toBeNull();
});

// Otherwise a driver could move around, watch the distance change and work out an address.
it("measures a card to the town, never to the customer's door", () => {
  const f = working();
  const pins = [{ lat: 31.51, lng: 35.06 }, { lat: 31.56, lng: 35.13 }];
  const ids = pins.map((mapPin, i) => waiting(f, shop,
    { buyer: { ...draft.buyer, mapPin, landmark: "Gate " + i, phone: "059900001" + i } }));
  const card = (id: string) => JSON.stringify(offers(f, driver).find(o => o.parcelIds.join() === id)!).replaceAll(id, "");
  const unpinned = { ...f.s, parcels: f.s.parcels.map(p => ({ ...p, buyer: { ...p.buyer, mapPin: undefined } })) };
  for (const at of [pins[0], pins[1], { lat: 31.6, lng: 35 }]) {
    f.run(driver, { type: "shareLocation", at, source: "phone" });
    expect(card(ids[0])).toBe(card(ids[1]));
    // The shared trip too, down to its place in the list.
    expect(offers(f, driver)).toEqual(offers(f, driver, { ...unpinned, driverLocations: f.s.driverLocations }));
  }
  for (const id of ids) f.run(driver, { type: "passOffer", ...f.offer(driver, id) });
  const [first, second] = f.s.offerAnswers!.map(answer => ({ ...answer, parcelIds: [] }));
  expect(first).toEqual(second);
  expect(first).toMatchObject({ addedKm: 0, tripKm: 0 });
});

it("puts accepted work in the driver's stops and tells the shop, like work dispatch assigned", () => {
  const f = working();
  const first = f.out();
  const id = waiting(f);
  f.run(driver, { type: "acceptOffer", ...f.offer(driver, id) });
  expect(f.parcel(id)).toMatchObject({ status: "confirmed", assignee: { kind: "driver", userId: driver } });
  expect([first, id].map(p => f.parcel(p).stopOrder).sort()).toEqual([1, 2]);
  expect(f.parcel(id).history.at(-1)).toMatchObject({ type: "assigned", by: driver });
  expect(f.s.audit.at(-1)).toMatchObject({ action: "assignParcels", by: driver, subject: { kind: "parcel", id } });
  expect(f.s.messages.filter(m => m.parcelId === id).map(m => m.template)).toContain("pickup_accepted");
  expect(pickups(f)).toEqual([id]);
  expect(offers(f, driver)).toEqual([]);
  expect(unclaimed(f)).toEqual([]);
  f.run(driver, { type: "markPickedUp", parcelId: id });
  expect(f.parcel(id).status).toBe("picked_up");
});

it("puts a cancelled pickup back on the board for everyone else", () => {
  const f = working();
  const id = waiting(f);
  f.run(driver, { type: "acceptOffer", ...f.offer(driver, id) });
  f.run(driver, pickupCancellation(f.parcel(id)));
  expect(f.parcel(id)).toMatchObject({ status: "submitted", assignee: null });
  expect(pickups(f)).toEqual([]);
  expect(offers(f, driver)).toEqual([]);
  f.run(other, { type: "setOnline", online: true });
  expect(offers(f, other)).toMatchObject([{ parcelIds: [id] }]);
});

it("counts one stop for each pickup place and each customer", () => {
  const f = working();
  const parcelIds = [shop, "u-shop-home", "u-shop-phones"].map(who => waiting(f, who));
  const card = { parcelIds, pickups: parcelIds.map(id => ({ name: draft.buyer.locality, town: draft.buyer.locality, parcelIds: [id] })) };
  // Three shops send something to one customer, then to three customers in the same town.
  expect(stopsOn(f.s, card)).toBe(4);
  const parcels = f.s.parcels.map((p, i) => ({ ...p, buyer: { ...p.buyer, phone: "", email: `buyer${i}@example.test` } }));
  expect(stopsOn({ ...f.s, parcels }, card)).toBe(6);
});

it("lets a driver take tomorrow's work today", () => {
  const f = working();
  const pickupAt = "2026-12-26T08:00:00.000Z";
  const id = waiting(f, shop, { pickupAt });
  expect(offers(f, driver)).toMatchObject([{ parcelIds: [id], pickupAt }]);
  f.run(driver, { type: "acceptOffer", ...f.offer(driver, id) });
  expect(f.parcel(id)).toMatchObject({ status: "confirmed", window: { day: "2026-12-26" } });
  expect(offers(f, driver)).toEqual([]);
});

it("never hands the same work to a second driver, and can say who was late", () => {
  const f = working();
  const id = waiting(f);
  expect(offerTaken(f.s, user(other), [id])).toBe(false);
  f.run(other, { type: "setOnline", online: true });
  const old = f.offer(other, id);
  f.run(driver, { type: "acceptOffer", ...f.offer(driver, id) });
  f.blocked(other, { type: "acceptOffer", ...old }, "wrong_status");
  expect(f.parcel(id).assignee).toEqual({ kind: "driver", userId: driver });
  expect(offerTaken(f.s, user(other), [id])).toBe(true);
  expect(offerTaken(f.s, user(driver), [id])).toBe(false);
  // Nobody else may use this to ask about a parcel.
  expect(offerTaken(f.s, user(shop), [id])).toBe(false);
});

it("refuses work the driver was not offered", () => {
  const f = working();
  const id = waiting(f), taken = f.out();
  for (const parcelIds of [[], [taken], [id, taken], [id, id], ["ABU-9999"]]) {
    expect(execute(f.s, user(driver), { type: "acceptOffer", parcelIds, terms: "" }, f.env).ok, parcelIds.join()).toBe(false);
  }
  expect(f.parcel(id).assignee).toBeNull();
});

it("removes a rejected offer for that driver only", () => {
  const f = working();
  const id = waiting(f);
  expect(unclaimed(f)).toMatchObject([{ parcelId: id, drivers: 2 }]);
  f.run(driver, { type: "passOffer", ...f.offer(driver, id) });
  expect(offers(f, driver)).toEqual([]);
  expect(unclaimed(f)).toMatchObject([{ parcelId: id, drivers: 1 }]);
  f.run(other, { type: "setOnline", online: true });
  expect(offers(f, other).flatMap(o => o.parcelIds)).toEqual([id]);
});

it("shows open work to dispatch only", () => {
  const f = working();
  const id = waiting(f);
  const [row] = unclaimed(f);
  expect(row.parcelId).toBe(id);
  expect(Number.isFinite(Date.parse(row.since))).toBe(true);
  expect(unclaimed(f, owner)).toHaveLength(1);
  for (const who of [driver, shop, finance]) expect(unclaimed(f, who)).toEqual([]);
});

it("lets dispatch see the switch, assign by hand and plan the day as if it were not there", () => {
  const f = working();
  const id = waiting(f);
  expect(driversFor(f.s, user(dispatch)).filter(d => d.online).map(d => d.id)).toEqual([driver]);
  const plan = suggestPlan(f.s, user(dispatch), window.day, f.now);
  expect(plan!.newlyAssigned).toBe(1);
  f.run(driver, { type: "setOnline", online: false });
  expect(suggestPlan(f.s, user(dispatch), window.day, f.now)).toEqual(plan);
  f.run(dispatch, { type: "assignParcels", parcelIds: [id], assignee: { kind: "driver", userId: driver } });
  expect(f.parcel(id)).toMatchObject({ status: "confirmed", assignee: { kind: "driver", userId: driver } });
});

it("opens on a sample driver with work to answer, so there is something to see", () => {
  const f = fixture(true);
  expect(f.s.users.filter(u => u.online).map(u => u.id)).toEqual([other, "u-driver-3"]);
  expect(offers(f, "u-driver-3").length).toBeGreaterThan(0);
  expect(offers(f, other).length).toBeGreaterThan(0);
  expect(offers(f, driver).length).toBeGreaterThan(0);
});
