import { expect, it } from "vitest";
import { pickupCancellation } from "./dispatch";
import { boardStatusFor, execute, nextStep, offersFor, parcelFor, runFor, suggestFee, suggestPlan, unclaimedFor, type ParcelDraft } from "./index";
import { admin, dispatch, draft, driver, fixture, other, shop, user, window } from "./fixtures";
import { boardNoticesFor } from "./board";
import { fits, vehicleKinds } from "./vehicles";
import { roadReview } from "./disruptions";
import { previewOrders } from "./orders";
import { emptyFilters, matchesOffer, sortOffers } from "./offerFilters";

function market() {
  const f = fixture();
  for (const u of f.s.users) if (u.roles.includes("driver")) u.online = true;
  function post(changes: Partial<ParcelDraft> = {}, who = shop) {
    const submitKey = String(f.s.nextParcelNumber);
    const order: ParcelDraft = { ...draft, invoiceNumber: submitKey, payment: changes.itemAgorot === 0 ? "prepaid" : "on_delivery",
      itemAgorot: 20000, feeAgorot: 2000, ...changes };
    f.run(who, { type: "createParcel", submitKey, draft: order });
    return f.s.parcels.at(-1)!.id;
  }
  const cards = (who = driver) => offersFor(f.s, user(who), f.now);
  const status = (id: string, who = shop) => boardStatusFor(f.s, user(who), id, f.now);
  return { f, post, cards, status };
}

it("orders all matching jobs independently of recommendation and keeps ties stable", () => {
  const { post, cards, f } = market();
  post();
  const base = cards()[0];
  const a = { ...base, payAgorot: 900, pickupKm: 4, addedKm: 20, deliveryWindows: [window] };
  const b = { ...base, payAgorot: 1100, pickupKm: 0, addedKm: 25,
    pickupAt: new Date(+f.now + 60000).toISOString(), deliveryWindows: [{ ...window, to: "12:00" }] };
  const c = { ...base, payAgorot: 900, pickupKm: undefined, addedKm: 3, deliveryWindows: [] };
  const jobs = [a, b, c];
  expect(sortOffers(jobs, "highestPay", f.now)).toEqual([b, a, c]);
  expect(sortOffers(jobs, "nearest", f.now)).toEqual([b, a, c]);
  expect(sortOffers(jobs, "shortest", f.now)).toEqual([c, a, b]);
  expect(sortOffers(jobs, "earliest", f.now)).toEqual([a, c, b]);
  expect(sortOffers(jobs, "dueFirst", f.now)).toEqual([b, a, c]);
  expect(sortOffers(jobs, "recommended", f.now)).toEqual([a, b, c]);
});

it("filters pickup distance using only a recent fix from this driver", () => {
  const { f, post, cards } = market();
  post();
  f.s.driverLocations = [];
  const nearby = { ...emptyFilters, pickup: "500" };
  expect(matchesOffer(cards()[0], nearby, f.now)).toBe(false);
  f.run(driver, { type: "shareLocation", source: "pretend", at: { lat: 31.53, lng: 35.1 } });
  const [offer] = cards();
  expect(offer.simulatedLocation).toBe(true);
  expect(matchesOffer(offer, nearby, f.now)).toBe(true);
  expect(cards(other).every(o => o.pickupKm == null)).toBe(true);
  f.s.driverLocations[0].at = new Date(+f.now - 301000).toISOString();
  expect(cards()[0].pickupKm).toBeUndefined();
});

it("combines trip terms and matches delivery days independently of pickup time", () => {
  const { f, post, cards } = market();
  post();
  const [o] = cards();
  const now = new Date("2026-12-25T22:15:00Z");
  const offer = { ...o, deliveryWindows: [{ ...window, day: "2026-12-27" }, { ...window, day: "2027-01-02" }] };
  const filters = { ...emptyFilters, pay: String(o.payAgorot / 100), route: String(o.addedKm),
    from: o.pickups[0].town.en, to: o.dropoffs[0].town.en, timing: "asap", day: "tomorrow" };
  expect(matchesOffer(offer, filters, now)).toBe(true);
  for (const patch of [{ day: "today" }, { timing: "scheduled" }, { pay: "9999" }, { to: "Elsewhere" }]) {
    expect(matchesOffer(offer, { ...filters, ...patch }, now)).toBe(false);
  }
  expect(matchesOffer(offer, { ...filters, day: "date", date: "2027-01-02" }, now)).toBe(true);
  expect(matchesOffer(offer, { ...filters, day: "week" }, now)).toBe(true);
  expect(o.deliveryWindows).toEqual([f.s.parcels.at(-1)!.window]);
});

it.each([
  { feeAgorot: 100 }, { size: "large" }, { pickupAt: "2026-12-26T08:00:00Z" },
  { pickup: { placeId: "shop-shoes-warehouse" } },
  { buyer: { ...draft.buyer, areaId: "dura", locality: { en: "Dura", ar: "دورا" } } },
] satisfies Partial<ParcelDraft>[])("requires a fresh answer after changing %j", changes => {
  const { f, post, cards } = market();
  const parcelId = post();
  const [old] = cards();
  f.run(shop, { type: "editParcel", parcelId, draft: { ...draft, itemAgorot: 20000, ...changes } });
  for (const type of ["acceptOffer", "passOffer"] as const) {
    const result = execute(f.s, user(driver), { type, parcelIds: old.parcelIds, terms: old.terms }, f.env);
    expect(result).toMatchObject({ ok: false, error: { field: "offer_changed" } });
  }
  const [fresh] = cards();
  expect(fresh.terms).not.toBe(old.terms);
  f.run(driver, { type: "acceptOffer", parcelIds: fresh.parcelIds, terms: fresh.terms });
  expect(f.parcel(parcelId).status).toBe("confirmed");
});

it("rejects an outdated bundle answer without passing on the higher price", () => {
  const { f, post, cards } = market();
  const parcelId = post();
  post();
  const [old] = cards();
  f.run(shop, { type: "raiseFee", parcelId, feeAgorot: 3000 });
  f.blocked(driver, { type: "passOffer", parcelIds: old.parcelIds, terms: old.terms }, "wrong_status");
  expect(cards()[0].payAgorot).toBe(5000);
  expect(f.s.offerAnswers ?? []).toHaveLength(0);
});

it("requires a new answer if the same bundle would visit the towns in reverse", () => {
  const { f, post, cards } = market();
  const buyer = { ...draft.buyer, locality: { en: "Taffuh", ar: "تفوح" } };
  post({ buyer });
  post({ buyer }, "u-shop-home");
  f.run(driver, { type: "shareLocation", at: f.s.areas[0].center, source: "pretend" });
  const [old] = cards();
  expect(old.parcelIds).toHaveLength(2);
  f.run(driver, { type: "shareLocation", at: f.s.areas[2].center, source: "pretend" });
  expect(cards()[0].parcelIds).toEqual(old.parcelIds.toReversed());
  expect(cards()[0].addedKm).not.toBe(old.addedKm);
  f.blocked(driver, { type: "acceptOffer", parcelIds: old.parcelIds, terms: old.terms }, "wrong_status");
});

it("requires a new answer when the office moves the shop's default door in the same town", () => {
  const { f, post } = market();
  const id = post({}, "u-shop-home");
  const old = f.offer(driver, id);
  const home = f.s.shops.find(s => s.id === "shop-home")!;
  f.run(admin, { type: "saveShop", shop: { ...home, at: { lat: 31.5081, lng: 35.0302 } } });
  f.blocked(driver, { type: "passOffer", ...old }, "wrong_status");
  expect(f.offer(driver, id).terms).not.toBe(old.terms);
});

it.each(["raiseFee", "editParcel"])("reopens a declined price when %s returns to that amount", command => {
  const { f, post, cards, status } = market();
  const parcelId = post();
  const [old] = cards();
  f.run(driver, { type: "passOffer", parcelIds: old.parcelIds, terms: old.terms });
  expect(cards()).toEqual([]);
  f.run(shop, { type: "editParcel", parcelId, draft: { ...draft, feeAgorot: 1000 } });
  if (command === "raiseFee") f.run(shop, { type: "raiseFee", parcelId, feeAgorot: old.payAgorot });
  else f.run(shop, { type: "editParcel", parcelId, draft: { ...draft, feeAgorot: old.payAgorot } });
  expect(status(parcelId)?.drivers).toBe(2);
  expect(cards()).toMatchObject([{ parcelIds: [parcelId], payAgorot: old.payAgorot }]);
});

it("uses only the shop and towns for cards, order, distances and answers until acceptance", () => {
  function seen(lat: number) {
    const { f, post, cards } = market();
    const once = { name: { en: "Private home", ar: "بيت خاص" }, landmark: "Blue gate", photoId: "private.jpg",
      at: { lat, lng: 35.102123 } };
    const id = post({ pickup: { once }, buyer: { ...draft.buyer, areaId: "dura", locality: f.s.areas[2].name } });
    post();
    const shown = cards();
    const job = shown.find(c => c.parcelIds.join() === id)!;
    expect(job.pickups).toEqual([{ name: f.s.shops[0].name, town: f.s.areas[0].name, parcelIds: [id] }]);
    expect(job.addedKm).toBe(10);
    for (const [who, type] of [[driver, "passOffer"], [other, "acceptOffer"]] as const) {
      const offer = cards(who).find(o => o.parcelIds.join() === id)!;
      f.run(who, { type, parcelIds: offer.parcelIds, terms: offer.terms });
    }
    expect(parcelFor(f.s, user(other), id)?.pickup).toMatchObject(once);
    const answers = f.s.offerAnswers;
    expect(answers).toMatchObject([{ addedKm: 10, tripKm: 10 }, { addedKm: 10, tripKm: 10 }]);
    expect(JSON.stringify({ shown, answers })).not.toMatch(/Private home|بيت خاص|Blue gate|private.jpg|35\.102123/);
    return { shown, answers };
  }
  expect(seen(31.530123)).toEqual(seen(31.536789));
});

it.each(vehicleKinds)("offers and plans a restricted shipment for %s using the same vehicle rule", kind => {
  const { f, post, cards, status } = market();
  f.run(admin, { type: "setVehicle", userId: driver, vehicle: { kind } });
  f.run(admin, { type: "setVehicle", userId: other });
  const id = post({ vehicles: [kind], fragile: true });
  expect(cards().map(c => c.parcelIds)).toEqual([[id]]);
  expect(cards(other)).toEqual([]);
  expect(status(id)?.drivers).toBe(1);
  const plan = suggestPlan(f.s, user(dispatch), window.day, f.now)!;
  expect(plan.runs).toMatchObject([{ driverId: driver, parcelIds: [id] }]);
  f.blocked(dispatch, { type: "assignParcels", parcelIds: [id],
    assignee: { kind: "driver", userId: other } }, "vehicle_not_allowed");
  f.run(dispatch, { type: "applyPlan", day: window.day, runs: plan.runs });
  expect(parcelFor(f.s, user(driver), id)).toMatchObject({ fragile: true, status: "confirmed" });
});

it("keeps the box limits, distinguishes no vehicle, and rejects a stale offer", () => {
  const { f, post, cards, status } = market();
  const id = post({ size: "large", vehicles: [vehicleKinds[0]] });
  const [card] = cards();
  for (const userId of [driver, other]) {
    f.run(admin, { type: "setVehicle", userId, vehicle: { kind: vehicleKinds[0] } });
    expect(fits(f.s.users.find(d => d.id === userId)!, f.parcel(id))).toBe(false);
    expect(cards(userId)).toEqual([]);
  }
  f.blocked(driver, { type: "acceptOffer", parcelIds: card.parcelIds, terms: card.terms }, "wrong_status");
  expect(suggestPlan(f.s, user(dispatch), window.day, f.now)?.unassigned)
    .toEqual([{ parcelId: id, reason: "no_vehicle" }]);
  f.now.setTime(+f.now + 300000);
  expect(status(id)?.raiseToAgorot).toBeUndefined();
});

it("returns a misfit to the board before pickup and keeps the same driver after pickup", () => {
  const { f, post, cards, status } = market();
  const waiting = post({ size: "large" }), held = post({ size: "large" });
  f.run(driver, { type: "acceptOffer", ...f.offer(driver, waiting, held) });
  f.run(driver, { type: "markPickedUp", parcelId: held });
  f.now.setTime(+f.now + 600000);
  f.run(admin, { type: "setVehicle", userId: driver, vehicle: { kind: vehicleKinds[0] } });
  expect(status(waiting)).toMatchObject({ state: "finding", since: f.now.toISOString(), drivers: 1 });
  expect(cards(other).map(c => c.parcelIds)).toEqual([[waiting]]);
  expect(f.parcel(held)).toMatchObject({ holder: { kind: "driver", userId: driver }, status: "picked_up" });
  expect(suggestPlan(f.s, user(dispatch), window.day, f.now)?.runs
    .find(r => r.driverId === driver)?.parcelIds).toEqual([held]);
  expect(f.parcel(waiting).cancelledDrivers).toBeUndefined();
  f.run(admin, { type: "setVehicle", userId: driver, vehicle: { kind: "van" } });
  expect(cards().map(c => c.parcelIds)).toEqual([[waiting]]);
  f.run(other, { type: "acceptOffer", ...f.offer(other, waiting) });
});

it("removes road holds from singles, groups, prompts and stale acceptances until released", () => {
  const { f, post, cards } = market();
  const first = post(), second = post(), third = post();
  const [group] = cards();
  const single = f.offer(driver, second);
  expect(group.parcelIds).toHaveLength(3);
  f.run(dispatch, { type: "placeHold", parcelId: first, reason: "road_closed" });
  const review = () => roadReview("hebron", [f.parcel(second), f.parcel(third)]);
  f.run(dispatch, { type: "placeHold", parcelId: second, reason: "road_closed", review: review() });
  f.now.setTime(+f.now + 300000);
  expect(cards()).toEqual([]);
  expect(boardNoticesFor(f.s, user(shop), f.now)).toEqual([]);
  expect(unclaimedFor(f.s, user(dispatch), f.now)).toEqual([]);
  f.blocked(driver, { type: "acceptOffer", parcelIds: group.parcelIds, terms: group.terms }, "wrong_status");
  f.blocked(driver, { type: "acceptOffer", ...single }, "wrong_status");
  f.blocked(shop, { type: "raiseFee", parcelId: second, feeAgorot: 3000 }, "on_hold");
  f.run(dispatch, { type: "liftHold", parcelId: second, review: review() });
  expect(cards()[0].parcelIds.toSorted()).toEqual([second, third]);
  expect(cards().flatMap(c => c.parcelIds)).not.toContain(first);
});

it("posts imported rows with each shop fee and keeps the live sheet format usable", () => {
  const { f, cards } = market();
  const rows: ParcelDraft[] = [draft, { ...draft, invoiceNumber: "next", itemAgorot: 0, payment: "prepaid", feeAgorot: 2345 },
    { ...draft, invoiceNumber: "paid", payment: "prepaid", prepaidAgorot: 9000, itemAgorot: 0 }];
  expect(previewOrders(f.s, user(shop), rows, f.now)).toEqual([null, null, null]);
  expect(f.s.parcels).toHaveLength(0);
  f.run(shop, { type: "importOrders", rows });
  const [first, second, third] = f.s.parcels;
  expect(cards()[0].parcelIds.toSorted()).toEqual([first.id, second.id, third.id]);
  expect(first.amountDueAgorot).toBe(draft.itemAgorot + draft.feeAgorot);
  expect(second.amountDueAgorot).toBe(2345);
  expect(third.amountDueAgorot).toBe(draft.feeAgorot);
  expect(cards()[0].payAgorot).toBe(first.feeAgorot + 2345 + third.feeAgorot);
});

it("posts a direct trip after hours, including the fee on a paid item", () => {
  const { f, post, cards } = market();
  f.now.setUTCHours(21, 59);
  f.s.areas[0].dailyCapacity = 0;
  const id = post({ itemAgorot: 0, feeAgorot: 2000, vehicles: [vehicleKinds.at(-1)!] });
  expect(f.parcel(id)).toMatchObject({ status: "submitted", assignee: null, amountDueAgorot: 2000,
    serviceFeeAgorot: 50, window: { from: "23:59", to: "23:59" } });
  expect(cards(other)).toEqual([]);
  expect(cards()[0]).toMatchObject({ payAgorot: 2000, parcelIds: [id] });
  f.now.setUTCHours(23, 59);
  expect(cards()).toHaveLength(1);
  f.run(driver, { type: "acceptOffer", ...f.offer(driver, id) });
  f.run(driver, { type: "markPickedUp", parcelId: id });
  expect(nextStep(f.parcel(id))).toBe("start_delivery");
  expect(runFor(f.s, user(driver), driver, "2026-12-26", f.now)?.points.map(pt => pt.kind)).toEqual(["shop", "delivery"]);
  f.blocked(driver, pickupCancellation(f.parcel(id)), "wrong_status");
  f.run(driver, { type: "startDelivery", parcelIds: [id] });
  expect(f.parcel(id).holder).toEqual({ kind: "driver", userId: driver });
});

it("never closes an expiring single or keeps a rejected price hidden after a raise", () => {
  const { f, cards, post } = market();
  const far = post({ feeAgorot: 2100, buyer: { ...draft.buyer, locality: { en: "Taffuh", ar: "تفوح" } } });
  const near = post();
  expect(cards()[0].parcelIds).toEqual([near]);
  f.run(driver, { type: "passOffer", ...f.offer(driver, far) });
  f.run(shop, { type: "raiseFee", parcelId: far, feeAgorot: 2200 });
  f.now.setTime(+f.now + 179 * 60000);
  expect(cards().map(c => c.parcelIds)).toEqual([[far], [near]]);
  f.now.setTime(+f.now + 3600000);
  expect(cards().map(c => c.parcelIds)).toEqual([[far], [near]]);
});

it("protects a booked pickup even if the new delivery is nearby", () => {
  const { f, post, cards } = market();
  const pickupAt = new Date(+f.now + 20 * 60000).toISOString();
  const a = post({ pickupAt });
  f.run(driver, { type: "acceptOffer", ...f.offer(driver, a) });
  const b = post({ pickupAt }, "u-shop-phones");
  expect(cards().flatMap(c => c.parcelIds)).not.toContain(b);
  expect(cards(other).flatMap(c => c.parcelIds)).toContain(b);
});

it("does not let dispatch planning trade a promised pickup for a new one", () => {
  const { f, post } = market();
  f.s.users.find(u => u.id === other)!.status = "suspended";
  const pickupAt = new Date(+f.now + 90 * 60000).toISOString();
  const a = post({ pickupAt });
  f.run(driver, { type: "acceptOffer", ...f.offer(driver, a) });
  const b = post({ pickupAt }, "u-shop-phones");
  const plan = suggestPlan(f.s, user(dispatch), "2026-12-25", f.now)!;
  expect(plan.runs[0].parcelIds).toEqual([a]);
  expect(plan.unassigned.map(u => u.parcelId)).toContain(b);
});

it("keeps the quoted rate across edits and raises, and locks the accepted trip", () => {
  const { f, post, status } = market();
  const pickup = { landmark: "", name: { en: "Door", ar: "A" }, at: { lat: 31.531, lng: 35.102 } };
  const id = post({ pickup: { once: pickup } });
  expect(f.parcel(id).boardSince).toBe(f.now.toISOString());
  f.run(admin, { type: "saveSettings", settings: { ...f.s.settings, serviceFeeBps: 500 } });
  const fields = { ...draft, invoiceNumber: f.parcel(id).invoiceNumber, itemAgorot: 18000 };
  f.run(shop, { type: "editParcel", parcelId: id, draft: fields });
  expect(f.parcel(id)).toMatchObject({ serviceFeeBps: 250, serviceFeeAgorot: 500 });
  f.now.setTime(+f.now + 300000);
  f.run(shop, { type: "raiseFee", parcelId: id, feeAgorot: 4000 });
  expect(f.parcel(id)).toMatchObject({ serviceFeeBps: 250, serviceFeeAgorot: 550, amountDueAgorot: 22000 });
  f.now.setTime(+f.now + 60000);
  f.run(driver, { type: "acceptOffer", ...f.offer(driver, id) });
  const since = f.now.toISOString();
  expect(f.parcel(id)).toMatchObject({ status: "confirmed", holder: { kind: "shop" }, pickup });
  expect(f.s.messages.slice(-2).map(m => m.template)).toEqual(["buyer_confirm_request", "pickup_accepted"]);
  f.blocked(shop, { type: "editParcel", parcelId: id, draft: fields }, "wrong_status");
  f.blocked(shop, { type: "editParcel", parcelId: id, draft: { ...fields, feeAgorot: 4000,
    pickup: { once: { ...pickup, at: { ...pickup.at, lat: 31.52 } } } } }, "wrong_status");
  f.now.setTime(+f.now + 60000);
  f.run(dispatch, { type: "reorderStops", driverId: driver, parcelIds: [id] });
  expect(status(id)?.since).toBe(since);
  f.run(driver, pickupCancellation(f.parcel(id)));
  expect(f.parcel(id)).toMatchObject({ status: "submitted", cancelledDrivers: [driver], boardSince: f.now.toISOString() });
  expect(f.parcel(id).raisedAt).toBeUndefined();
  expect(f.s.offerAnswers).toHaveLength(1);
});

it("shows each collection and delivery in the same order on the offer, plan and run", () => {
  const { f, post, cards } = market();
  const first = post();
  const later = post({ pickupAt: new Date(+f.now + 4 * 3600000).toISOString() });
  f.run(driver, { type: "acceptOffer", ...f.offer(driver, first) });
  const card = cards().find(c => c.parcelIds.includes(later))!;
  f.run(driver, { type: "acceptOffer", ...f.offer(driver, later) });
  const plan = suggestPlan(f.s, user(dispatch), window.day, f.now)!.runs.find(r => r.driverId === driver)!;
  const run = runFor(f.s, user(driver), driver, window.day, f.now)!;
  expect(card.finishAt).toBe("2026-12-25T14:10:00.000Z");
  expect(plan.before.finishAt > card.finishAt).toBe(true); // Door-to-door after acceptance.
  expect(run.points.map(p => [p.kind, ...p.parcelIds])).toEqual([
    ["shop", first], ["delivery", first], ["shop", later], ["delivery", later],
  ]);
  expect(plan.stops.map(p => [p.kind, ...p.parcelIds])).toEqual(run.points.map(p => [p.kind, ...p.parcelIds]));
  f.run(driver, { type: "markPickedUp", parcelId: first });
  expect(runFor(f.s, user(driver), driver, window.day, f.now)?.points.find(p => p.state === "current"))
    .toMatchObject({ kind: "delivery", parcelIds: [first] });
});

it("shows one town for three private pickups and visits each door after acceptance", () => {
  const { f, post, cards, status } = market();
  const ids = [0, 1, 2].map(i => post({ feeAgorot: 2000 + i,
    pickup: { once: { landmark: "", name: { en: "Stop " + i, ar: "A" }, at: { lat: 31.536 + i / 1000, lng: 35.098 } } } }));
  const [deal, ...singles] = cards();
  expect(deal.parcelIds.slice().sort()).toEqual(ids);
  expect(deal.pickups).toHaveLength(1);
  expect(deal.pickups[0].parcelIds).toEqual(deal.parcelIds);
  expect(deal.payAgorot).toBe(6003);
  expect(deal.dropoffs).toHaveLength(1);
  expect(Object.keys(deal.dropoffs[0]).sort()).toEqual(["parcelIds", "town"]);
  expect(JSON.stringify(deal)).not.toContain(draft.buyer.name);
  expect(singles.filter(o => o.parcelIds.length === 1).map(o => o.parcelIds[0]).sort()).toEqual(ids);
  f.run(driver, { type: "passOffer", parcelIds: deal.parcelIds, terms: deal.terms });
  expect(cards().some(o => o.id === deal.id)).toBe(false);
  expect(cards().filter(o => o.parcelIds.length === 1)).toHaveLength(3);
  f.run(other, { type: "acceptOffer", ...f.offer(other, ...ids) });
  expect(ids.reduce((sum, id) => sum + parcelFor(f.s, user(other), id)!.feeAgorot, 0)).toBe(deal.payAgorot);
  const run = runFor(f.s, user(other), other, window.day, f.now)!;
  expect(run.pickups).toHaveLength(3);
  expect(deal.addedKm).toBe(0);
  expect(run.estimateFrom!.distanceKm).toBeGreaterThan(deal.addedKm);
  expect(f.s.offerAnswers).toMatchObject([{ accepted: false, feeAgorot: 6003 },
    { accepted: true, feeAgorot: 6003, addedKm: deal.addedKm }]);
  expect(f.s.messages.filter(m => m.template === "pickup_accepted")).toHaveLength(3);
  expect(status(ids[0])).toMatchObject({ state: "accepted", drivers: 0,
    driver: { vehicle: f.s.users.find(u => u.id === other)!.vehicle } });
  expect(status(ids[0])!.driver!.name.en).not.toContain(" ");
});

it("rejects partial and stale combinations as a whole and excludes a cancelling driver permanently", () => {
  const { f, post, cards, status } = market();
  const a = post(), b = post();
  const group = f.offer(other, a, b);
  f.run(driver, { type: "acceptOffer", ...f.offer(driver, a) });
  expect(cards()[0].addedKm).toBeCloseTo(0);
  f.blocked(other, { type: "acceptOffer", ...group }, "wrong_status");
  expect(f.parcel(b).assignee).toBeNull();
  f.blocked(other, pickupCancellation(f.parcel(a)), "not_found");
  f.run(driver, pickupCancellation(f.parcel(a)));
  expect(f.s.messages.at(-1)?.template).toBe("pickup_cancelled_shop");
  f.run(shop, { type: "raiseFee", parcelId: a, feeAgorot: 2500 });
  expect(cards().flatMap(o => o.parcelIds)).not.toContain(a);
  expect(status(a)?.drivers).toBe(1);
  f.run(dispatch, { type: "assignParcels", assignee: { kind: "driver", userId: other }, parcelIds: [a] });
  expect(f.parcel(a).status).toBe("confirmed");
  f.blocked(shop, { type: "raiseFee", parcelId: a, feeAgorot: 2600 }, "wrong_status");
});

it("keeps future work visible, waits until pickup, and rejects conflicting appointments", () => {
  const { f, post, cards, status } = market();
  const pickupAt = "2026-12-26T13:00:00.000Z";
  const a = post({ pickupAt }), b = post({ pickupAt }, "u-shop-phones");
  expect(cards()).toHaveLength(2);
  expect(cards().every(c => c.pickupAt === pickupAt && c.finishAt > pickupAt)).toBe(true);
  f.now.setTime(Date.parse(pickupAt) - 7200001);
  expect(status(a)?.state).toBe("finding");
  f.now.setTime(+f.now + 1);
  expect(status(a)?.state).toBe("no_takers");
  f.run(driver, { type: "acceptOffer", ...f.offer(driver, a) });
  expect(cards().flatMap(o => o.parcelIds)).not.toContain(b);
  expect(cards(other).flatMap(o => o.parcelIds)).toContain(b);
});

it("counts real viewers, suggests a whole-shekel raise after five minutes and reopens rejected work", () => {
  const { f, post, cards, status } = market();
  const id = post({ feeAgorot: 1933 });
  expect(status(id, driver)).toBeNull();
  expect(status(id, "u-shop-phones")).toBeNull();
  expect(status(id, dispatch)?.drivers).toBe(2);
  for (const who of [driver, other]) f.run(who, { type: "passOffer", ...f.offer(who, id) });
  f.now.setTime(+f.now + 299999);
  expect(status(id)).toMatchObject({ state: "finding", drivers: 0 });
  f.now.setTime(+f.now + 1);
  const raise = status(id)!.raiseToAgorot!;
  expect(raise).toBeGreaterThan(1933);
  expect(raise % 100).toBe(0);
  expect(boardNoticesFor(f.s, user(shop), f.now)).toMatchObject([{ template: "raise_fee_shop", parcelId: id }]);
  expect(unclaimedFor(f.s, user(dispatch), f.now)).toMatchObject([{ parcelId: id, overdue: true, drivers: 0 }]);
  expect(unclaimedFor(f.s, user(driver), f.now)).toEqual([]);
  f.blocked("u-shop-phones", { type: "raiseFee", parcelId: id, feeAgorot: raise }, "not_found");
  for (const feeAgorot of [0, 1933, 2000.5]) f.blocked(shop, { type: "raiseFee", parcelId: id, feeAgorot }, "bad_amount");
  f.run(shop, { type: "raiseFee", parcelId: id, feeAgorot: raise });
  expect(status(id)).toMatchObject({ state: "finding", drivers: 2, since: f.now.toISOString() });
  expect(cards()[0].payAgorot).toBe(raise);
  expect(f.parcel().amountDueAgorot).toBe(20000 + raise);
  expect(f.parcel().serviceFeeAgorot).toBe(Math.round((20000 + raise) * 0.025));
  expect(f.s.messages.filter(m => m.to.kind === "buyer")).toEqual([]);
});

it("does not prompt for a raise without supply and updates only a current tracking link", () => {
  const { f, post, status } = market();
  for (const u of f.s.users) if (u.roles.includes("driver")) u.maxStops = 0;
  const id = post();
  f.s.messages.push({ id: "sent", at: f.now.toISOString(), to: { kind: "buyer", name: "A", address: draft.buyer.phone! },
    channel: "whatsapp", template: "tracking_buyer", link: "/b/" + f.parcel().buyerToken, parcelId: id, values: {} });
  f.now.setTime(+f.now + 300000);
  expect(status(id)?.state).toBe("no_takers");
  expect(status(id)?.raiseToAgorot).toBeUndefined();
  expect(boardNoticesFor(f.s, user(shop), f.now)).toEqual([]);
  f.run(shop, { type: "raiseFee", parcelId: id, feeAgorot: 3000 });
  expect(f.s.messages.at(-1)).toMatchObject({ to: { kind: "buyer" }, values: { amount: "23000" } });
});

it("prices distance, load, vehicle and hour, learning gradually from comparable answers", () => {
  const { f, post } = market();
  const quote = (changes = {}) => suggestFee(f.s, user(shop), { buyer: draft.buyer, size: "small", ...changes }, f.now)!;
  const base = quote().feeAgorot;
  expect(quote().km).toBeGreaterThan(0);
  for (const input of [{ weightGrams: 20000 }, { vehicles: [vehicleKinds.at(-1)] }, { size: "large" },
    { pickupAt: "2026-12-25T21:00:00Z" }, { buyer: { ...draft.buyer, mapPin: { lat: 31.7, lng: 35.1 } } }]) {
    expect(quote(input).feeAgorot).toBeGreaterThan(base);
  }
  const id = post({ feeAgorot: base });
  f.run(driver, { type: "passOffer", ...f.offer(driver, id) });
  expect(Math.abs(quote().feeAgorot - base)).toBeLessThanOrEqual(100);
  const answer = f.s.offerAnswers![0];
  f.s.offerAnswers = Array(30).fill(answer);
  expect(quote().feeAgorot).toBeGreaterThan(base);
  f.s.offerAnswers = Array(30).fill({ ...answer, accepted: true, feeAgorot: base / 2 });
  expect(quote().feeAgorot).toBeLessThan(base);
});

it("offers the same wherever in the town a recipient lives, from anywhere a driver stands", () => {
  function seen(at: { lat: number; lng: number }, mapPin?: { lat: number; lng: number }) {
    const { f, post, cards } = market();
    f.run(driver, { type: "acceptOffer", ...f.offer(driver, post()) });
    post({ buyer: { ...draft.buyer, mapPin } });
    post({ buyer: { ...draft.buyer, mapPin }, feeAgorot: 2500 });
    post({ buyer: { ...draft.buyer, phone: "0599000098" } });
    f.run(driver, { type: "shareLocation", at, source: "pretend" });
    const shown = cards();
    f.run(driver, { type: "passOffer", parcelIds: shown[0].parcelIds, terms: shown[0].terms });
    return { shown, saved: f.s.offerAnswers, next: cards() };
  }
  for (const at of [31.45, 31.53, 31.6].flatMap(lat => [35, 35.1, 35.2].map(lng => ({ lat, lng })))) {
    const town = seen(at);
    expect(town.shown.length).toBeGreaterThan(2);
    for (const pin of [{ lat: 31.5265, lng: 35.1001 }, { lat: 31.5602, lng: 35.0799 }]) expect(seen(at, pin)).toEqual(town);
  }
});
