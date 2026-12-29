import { describe, expect, it } from "vitest";
import {
  admin, create, dispatch, draft, driver, finance, fixture, other, owner, shop, user, window,
} from "./fixtures";
import {
  buyerView, createSeedState, dayBoard, dayOf, parcelFor, placesFor, runFor, shopsFor, suggestPlan, trackFor,
  type AppState, type Command, type ParcelDraft, type PickupChoice, type PickupPlace,
} from "./index";
import { canChangePickup, pickupOf, pickupPlacesFor, placeTitle } from "./pickups";
import { publicTracking } from "./publicTracking";

const phones = "u-shop-phones", lina = "u-shop-home";
const town = { en: "Taffuh", ar: "تفوح" };
const at = { lat: 31.54012, lng: 35.05034 };
const garage: Omit<PickupPlace, "id"> = {
  name: { en: "Garage", ar: "الكراج" }, locality: town, landmark: "Behind the clinic", at,
};
const once: PickupChoice = { once: { name: { en: "Pinned spot", ar: "موقع محدد" }, landmark: "", at: { lat: 31.5312, lng: 35.1021 } } };
type Fixture = ReturnType<typeof fixture>;

const places = (f: Fixture, who = shop) => pickupPlacesFor(f.s, user(who));
const names = (f: Fixture, who = shop) => places(f, who).map(p => p.name.en);

function add(f: Fixture, place: Omit<PickupPlace, "id"> = garage, who = shop) {
  f.run(who, { type: "savePickupPlace", place });
  return places(f, who).at(-1)!;
}

function order(f: Fixture, pickup?: PickupChoice, who = shop, extra: Partial<ParcelDraft> = {}) {
  const id = "ABU-" + f.s.nextParcelNumber;
  f.run(who, { ...create, submitKey: id, draft: { ...draft, invoiceNumber: id, pickup, ...extra } });
  return id;
}

function accept(f: Fixture, parcelId: string) {
  f.run(dispatch, { type: "assignParcels", parcelIds: [parcelId], assignee: { kind: "driver", userId: driver } });
  return parcelId;
}

/** Confirmed and with a driver, ready to be collected. */
const ready = (f: Fixture, pickup?: PickupChoice, who = shop) => accept(f, order(f, pickup, who));

const run = (f: Fixture, id = driver) => runFor(f.s, user(id), id, window.day, f.now)!;
// The way every screen reads it: a parcel this person may see, then its place.
function seen(f: Fixture, who: string, id: string) {
  const p = parcelFor(f.s, user(who), id);
  return p && pickupOf(f.s, p);
}

// The shape browsers saved before shops had a list of their own.
function older(state: AppState): AppState {
  return JSON.parse(JSON.stringify(state, (key, value) =>
    key === "pickupPlaces" || key === "pickup" ? undefined : value)) as AppState;
}

describe("a shop's pickup places", () => {
  it("starts with the address the office saved", () => {
    const f = fixture();
    const home = f.s.shops.find(s => s.id === "shop-home")!;
    expect(home.pickupPlaces).toBeUndefined();
    expect(places(f, lina)).toEqual([
      { id: home.id, name: home.name, locality: home.address, landmark: "", at: home.at },
    ]);
  });

  it("adds, edits, sets a default and removes", () => {
    const f = fixture();
    expect(names(f, lina)).toEqual(["Dar Home Goods"]);
    const added = add(f, garage, lina);
    expect(names(f, lina)).toEqual(["Dar Home Goods", "Garage"]);
    f.run(lina, { type: "savePickupPlace", place: { ...added, landmark: "  Blue door ", photoId: "picture" } });
    expect(places(f, lina)[1]).toEqual({ ...added, landmark: "Blue door", photoId: "picture" });
    f.run(lina, { type: "setDefaultPickupPlace", placeId: added.id });
    expect(names(f, lina)).toEqual(["Garage", "Dar Home Goods"]);
    f.run(lina, { type: "removePickupPlace", placeId: "shop-home" });
    expect(names(f, lina)).toEqual(["Garage"]);
    f.blocked(lina, { type: "removePickupPlace", placeId: added.id }, "wrong_status");
  });

  it("needs a name, a town, and either a landmark or a pin", () => {
    const f = fixture();
    const refuse = (place: Partial<PickupPlace>, field: string) => {
      const command: Command = { type: "savePickupPlace", place: { ...garage, ...place } };
      f.blocked(shop, command, "missing_field");
      expect(() => f.run(shop, command)).toThrow(field);
    };
    refuse({ name: { en: " ", ar: " " } }, "name");
    refuse({ name: { en: " ", ar: " " }, locality: undefined, landmark: "", at: undefined }, "name");
    refuse({ locality: undefined, landmark: "", at: undefined }, "locality");
    refuse({ locality: undefined }, "locality");
    refuse({ landmark: " ", at: undefined }, "landmark");
    refuse({ at: { lat: 91, lng: 35 } }, "at");
    expect(add(f, { ...garage, landmark: "" })).toMatchObject({ landmark: "", at });
    expect(add(f, { ...garage, at: undefined }).at).toBeUndefined();
  });

  it("belongs to the shop's own people", () => {
    const f = fixture();
    const mine = add(f);
    const commands: Command[] = [
      { type: "savePickupPlace", place: mine }, { type: "setDefaultPickupPlace", placeId: mine.id },
      { type: "removePickupPlace", placeId: mine.id },
    ];
    for (const command of commands) {
      for (const who of [owner, admin, dispatch, finance, driver]) f.blocked(who, command, "not_allowed");
      f.blocked(phones, command, "not_found");
    }
    for (const who of [owner, admin, dispatch, finance, driver]) expect(places(f, who)).toEqual([]);
    expect(places(f, phones)).not.toContainEqual(mine);
    f.blocked(phones, { ...create, draft: { ...draft, pickup: { placeId: mine.id } } }, "not_found");
    const theirs = order(f, undefined, phones), ours = order(f);
    f.blocked(phones, { type: "changePickup", parcelId: ours, pickup: once }, "not_found");
    f.blocked(shop, { type: "changePickup", parcelId: theirs, pickup: once }, "not_found");
    f.run(admin, { type: "suspendUser", userId: shop });
    f.blocked(shop, commands[0], "not_allowed");
  });

  it("is left alone when the office edits the shop", () => {
    const f = fixture();
    add(f);
    const before = places(f);
    const forged = { ...f.s.shops[0], phone: "0599000098", pickupPlaces: [] };
    f.run(admin, { type: "saveShop", shop: forged });
    expect(f.s.shops[0].phone).toBe("0599000098");
    expect(places(f)).toEqual(before);
  });

  it("puts the shop and the place in one title, without repeating a name", () => {
    const f = fixture();
    const [shoes] = f.s.shops;
    expect(placeTitle(shoes, garage)).toEqual({ en: "Khutwa Shoes · Garage", ar: "أحذية خطوة · الكراج" });
    expect(placeTitle(shoes, shoes)).toBe(shoes.name);
  });
});

describe("where a parcel is collected", () => {
  it("takes the default, a saved place, or one spot for this parcel only", () => {
    const f = fixture();
    const mine = add(f);
    expect(seen(f, shop, order(f))).toEqual(places(f)[0]);
    expect(seen(f, shop, order(f, { placeId: mine.id }))).toEqual(mine);
    f.run(shop, { type: "setDefaultPickupPlace", placeId: mine.id });
    expect(seen(f, shop, order(f))).toEqual(mine);
    const before = places(f);
    const pinned = seen(f, shop, order(f, once))!;
    expect(pinned).toMatchObject({ name: { en: "Pinned spot" }, at: { lat: 31.5312, lng: 35.1021 } });
    expect(places(f)).toEqual(before);
    f.blocked(shop, { ...create, draft: { ...draft, pickup: { once: { ...garage, at: undefined } } } }, "missing_field");
    f.blocked(shop, { ...create, draft: { ...draft, pickup: { placeId: pinned.id } } }, "not_found");
    f.blocked(shop, { ...create, draft: { ...draft, pickup: { placeId: "" } } }, "not_found");
  });

  it("keeps its place when the shop removes it, and through later edits of the order", () => {
    const f = fixture();
    const mine = add(f), id = order(f, { placeId: mine.id });
    f.run(shop, { type: "removePickupPlace", placeId: mine.id });
    f.run(shop, { type: "editParcel", parcelId: id, draft: { ...draft, buyer: { ...draft.buyer, landmark: "Gate 2" } } });
    expect(f.parcel(id).buyer.landmark).toBe("Gate 2");
    expect(seen(f, shop, id)).toEqual(mine);
  });

  it("follows a correction until a driver accepts", () => {
    const f = fixture();
    const mine = add(f), accepted = ready(f, { placeId: mine.id }), waiting = order(f, { placeId: mine.id });
    const elsewhere = order(f);
    const moved = { ...mine, at: { lat: 31.541, lng: 35.052 } };
    const history = f.parcel(elsewhere).history.length;
    f.run(shop, { type: "savePickupPlace", place: moved });
    expect(seen(f, dispatch, waiting)).toEqual(moved);
    expect(f.parcel(waiting).history.at(-1)).toMatchObject({ type: "pickup_changed", by: shop });
    expect(seen(f, driver, accepted)).toEqual(mine);
    expect(f.parcel(elsewhere).history).toHaveLength(history);
    // Both drivers' agreements stand, even when the same saved place moved.
    accept(f, waiting);
    const stops = run(f).points.filter(p => p.kind === "shop");
    expect(stops.find(p => p.parcelIds.includes(waiting))).toMatchObject({ at: moved.at, parcelIds: [waiting] });
    expect(stops.find(p => p.parcelIds.includes(accepted))).toMatchObject({ at: mine.at, parcelIds: [accepted] });
  });

  it("follows the shop's address until the shop saves a list", () => {
    const f = fixture();
    const id = order(f, undefined, lina);
    const home = f.s.shops.find(s => s.id === "shop-home")!;
    const next = { lat: 31.5081, lng: 35.0302 };
    f.run(admin, { type: "saveShop", shop: { ...home, at: next } });
    expect(seen(f, dispatch, id)?.at).toEqual(next);
    add(f, garage, lina);
    expect(seen(f, dispatch, id)?.at).toEqual(next);
    f.run(lina, { type: "savePickupPlace", place: { ...garage, id: "shop-home" } });
    expect(seen(f, dispatch, id)).toMatchObject({ id: "shop-home", name: garage.name, at });
  });

  it("keeps the accepted shop address even when the office moves the shop", () => {
    const f = fixture();
    const id = ready(f, undefined, lina);
    const home = f.s.shops.find(s => s.id === "shop-home")!;
    f.run(admin, { type: "saveShop", shop: { ...home, at: garage.at } });
    expect(seen(f, driver, id)?.at).toEqual(home.at);
    expect(seen(f, dispatch, order(f, undefined, lina))?.at).toEqual(garage.at);
  });

  it("changes until a driver accepts, and not after", () => {
    const f = fixture();
    const mine = add(f), id = order(f), store = places(f)[0];
    const change = (pickup: PickupChoice): Command => ({ type: "changePickup", parcelId: id, pickup });
    const correct = (pickup?: PickupChoice): Command => ({ type: "editParcel", parcelId: id,
      draft: { ...draft, buyer: { ...draft.buyer, landmark: "Gate 2" }, invoiceNumber: id, pickup } });
    const reply = f.parcel(id).buyerReply;
    expect(canChangePickup(f.parcel(id))).toBe(true);
    f.run(shop, change({ placeId: mine.id }));
    expect(seen(f, dispatch, id)).toEqual(mine);
    expect(f.parcel(id)).toMatchObject({ status: "submitted", buyerReply: reply });
    const events = f.parcel(id).history.length;
    f.run(shop, change({ placeId: mine.id }));
    expect(f.parcel(id).history).toHaveLength(events);
    f.blocked(dispatch, change(once), "not_allowed");
    accept(f, id);
    expect(canChangePickup(f.parcel(id))).toBe(false);
    f.blocked(shop, change(once), "wrong_status");
    f.blocked(shop, change({ placeId: store.id }), "wrong_status");
    f.blocked(shop, correct(once), "wrong_status");
    f.blocked(shop, correct({ placeId: store.id }), "wrong_status");
    // The delivery directions can still be corrected, with or without naming the same place.
    f.run(shop, correct({ placeId: mine.id }));
    f.run(shop, correct());
    expect(f.parcel(id).buyer.landmark).toBe("Gate 2");
    expect(seen(f, driver, id)).toEqual(mine);
  });
});

describe("driver stops", () => {
  it("makes two places of one shop two stops, and two parcels at one place a single stop", () => {
    const f = fixture();
    const mine = add(f);
    const a = ready(f), b = ready(f, { placeId: mine.id }), c = ready(f), d = ready(f, { placeId: mine.id });
    const { pickups, points } = run(f);
    expect(pickups.map(group => group.parcels.map(p => p.id))).toEqual([[a, c], [b, d]]);
    expect(pickups.map(group => group.place.id)).toEqual([places(f)[0].id, mine.id]);
    expect(pickups.every(group => group.shop.id === "shop-shoes" && !group.shop.pickupPlaces)).toBe(true);
    const stops = points.filter(p => p.kind === "shop");
    expect(stops.map(p => p.at)).toEqual([places(f)[0].at, at]);
    expect(stops[1].name).toEqual({ en: "Khutwa Shoes · Garage", ar: "أحذية خطوة · الكراج" });
    expect(new Set(points.map(p => p.key)).size).toBe(points.length);
  });

  it("visits a repeated one-time pin once, keeping other pins and later bookings separate", () => {
    const f = fixture();
    const a = ready(f, once), b = ready(f, once);
    const c = ready(f, { once: garage });
    const d = accept(f, order(f, once, shop, { pickupAt: "2026-12-25T14:00:00Z" }));
    expect(run(f).pickups.map(group => group.parcels.map(p => p.id))).toEqual([[a, b], [c], [d]]);
    expect(run(f).points.filter(point => point.kind === "shop")).toHaveLength(3);
  });

  it("keeps a place without a pin in the list, with its words", () => {
    const f = fixture();
    const mine = add(f, { ...garage, at: undefined }), id = ready(f, { placeId: mine.id });
    const { pickups, points, left } = run(f);
    expect(pickups[0]).toMatchObject({ place: { landmark: "Behind the clinic", locality: town }, parcels: [{ id }] });
    expect(points[0]).toMatchObject({ kind: "shop", at: { lat: 31.539, lng: 35.049 }, state: "current" });
    expect(left).toBe(points.length);
  });

  it("returns a parcel to where it was collected", () => {
    const f = fixture();
    const mine = add(f);
    function back(pickup: PickupChoice) {
      const id = ready(f, pickup);
      f.run(driver, { type: "markPickedUp", parcelId: id });
      f.run(dispatch, { type: "startReturn", parcelId: id, reason: "Exchange" });
      return id;
    }
    const saved = back({ placeId: mine.id }), pinned = back(once);
    const target = (id: string) => run(f).points.find(p => p.kind === "return" && p.parcelIds[0] === id);
    expect(target(saved)).toMatchObject({ at, name: { en: "Khutwa Shoes · Garage" } });
    expect(target(pinned)?.at).toEqual({ lat: 31.5312, lng: 35.1021 });
    expect(seen(f, driver, saved)).toEqual(mine);
    f.run(shop, { type: "removePickupPlace", placeId: mine.id });
    expect(target(saved)?.at).toEqual(at);
  });

  it("puts each place on the day map", () => {
    const f = fixture();
    const mine = add(f), one = order(f), two = order(f, { placeId: mine.id }), three = order(f, { placeId: mine.id });
    const board = dayBoard(f.s, user(dispatch), window.day, f.now)!;
    const shown = placesFor(board.finding, shopsFor(f.s, user(dispatch)), f.s.areas);
    expect(shown.map(p => [p.key, p.at, p.parcels.map(x => x.id)])).toEqual([
      ["shop:shop-shoes", places(f)[0].at, [one]], ["shop:" + mine.id, at, [two, three]],
    ]);
    expect(shown[1].name.en).toBe("Khutwa Shoes · Garage");
  });
});

describe("planning", () => {
  const plan = (f: Fixture) => suggestPlan(f.s, user(dispatch), window.day, f.now)!;
  // One driver, so the plan cannot share the work out.
  function solo() {
    const f = fixture();
    f.run(admin, { type: "suspendUser", userId: other });
    return f;
  }

  it("drives to the place's pin and visits each place once", () => {
    const f = solo();
    const mine = add(f), a = order(f), b = order(f, { placeId: mine.id }), c = order(f, { placeId: mine.id });
    const stops = plan(f).runs[0].stops.filter(s => s.kind === "shop");
    expect(stops.map(s => [...s.parcelIds].sort())).toEqual(expect.arrayContaining([[a], [b, c]]));
    expect(stops).toHaveLength(2);
    expect(stops.map(s => s.name.en)).toContain("Khutwa Shoes · Garage");
    const near = plan(f).runs[0].after.distanceKm;
    f.run(shop, { type: "savePickupPlace", place: { ...mine, at: { lat: 31.397, lng: 35.066 } } });
    expect(plan(f).runs[0].after.distanceKm).toBeGreaterThan(near + 20);
  });

  it("uses the middle of the place's town when nobody has pinned it", () => {
    const f = solo();
    const far = add(f, { ...garage, at: undefined, locality: { en: "As-Samu", ar: "السموع" } });
    order(f, { placeId: far.id });
    const words = plan(f).runs[0].after.distanceKm;
    f.run(shop, { type: "savePickupPlace", place: { ...far, at: { lat: 31.397, lng: 35.066 } } });
    expect(plan(f).runs[0].after.distanceKm).toBeCloseTo(words, 6);
  });

  it("asks for a fresh plan after a place moves", () => {
    const f = solo();
    const mine = add(f), id = order(f, { placeId: mine.id });
    const { runs } = plan(f);
    f.run(shop, { type: "savePickupPlace", place: { ...mine, at: { lat: 31.541, lng: 35.052 } } });
    f.blocked(dispatch, { type: "applyPlan", day: window.day, runs }, "wrong_status");
    expect(plan(f).runs[0].parcelIds).toEqual([id]);
  });
});

describe("who sees the place", () => {
  it("shows staff, the shop and its driver, all the way", () => {
    const f = fixture();
    const mine = add(f), id = ready(f, { placeId: mine.id });
    const check = () => {
      for (const who of [owner, admin, dispatch, shop, driver]) expect(seen(f, who, id)).toEqual(mine);
      for (const who of [phones, other, "u-suspended", "nobody"]) expect(seen(f, who, id)).toBeNull();
    };
    check();
    f.run(driver, { type: "markPickedUp", parcelId: id });
    check();
  });

  it("keeps the shop's list to the shop", () => {
    const f = fixture();
    ready(f, { placeId: add(f).id });
    for (const who of [dispatch, driver, phones]) {
      expect(shopsFor(f.s, user(who)).find(s => s.id === "shop-shoes")?.pickupPlaces).toBeUndefined();
    }
    expect(shopsFor(f.s, user(shop))[0].pickupPlaces).toHaveLength(3);
  });

  it("tells staff and the shop the town it was collected in", () => {
    const f = fixture();
    const mine = add(f), id = ready(f, { placeId: mine.id });
    f.run(driver, { type: "markPickedUp", parcelId: id });
    const picked = (who: string) => trackFor(f.s, user(who), id).find(e => e.type === "picked_up")?.place?.en;
    expect([picked(dispatch), picked(shop)]).toEqual(["Taffuh", "Taffuh"]);
  });

  it("never tells the buyer, or anyone with the tracking number", () => {
    const f = fixture();
    const mine = add(f, { ...garage, photoId: "picture-of-garage" });
    const ids = [order(f, { placeId: mine.id }), order(f, once)];
    f.run(shop, { type: "savePickupPlace", place: { ...mine, landmark: "Behind the clinic, gate 2" } });
    for (const [i, id] of ids.entries()) {
      const parcelId = accept(f, id);
      f.run(driver, { type: "markPickedUp", parcelId });
      if (i) f.run(dispatch, { type: "startReturn", parcelId, reason: "Exchange" });
      const { buyerToken: token, trackingNumber } = f.parcel(parcelId);
      const page = JSON.stringify([
        buyerView(f.s, token), trackFor(f.s, { kind: "buyer", token }, parcelId), publicTracking(f.s, trackingNumber)!,
        f.s.messages.filter(m => m.to.kind === "buyer" && m.parcelId === parcelId),
      ]);
      expect(page).not.toMatch(/Garage|الكراج|Taffuh|تفوح|clinic|Pinned|موقع محدد|picture-of|31\.54|31\.53|35\.05|35\.10|pickup/);
      expect(page).toContain("Hebron");
    }
  });
});

describe("the demo", () => {
  const now = new Date("2026-12-26T09:00:00Z");
  let n = 0;
  const state = createSeedState({ now: () => now, newId: () => String(++n) });

  it("has a shop with a store and a warehouse in different towns, and a driver stopping at both", () => {
    for (const s of state.shops.filter(s => s.pickupPlaces)) {
      expect(s.pickupPlaces!.map(p => p.name.en)).toEqual(["Store", "Warehouse"]);
      expect(new Set(s.pickupPlaces!.map(p => p.locality?.en)).size).toBe(2);
      expect(s.pickupPlaces!.every(p => p.at && p.landmark)).toBe(true);
      expect(s.pickupPlaces![0]).toMatchObject({ id: s.id, at: s.at, locality: s.address });
    }
    expect(state.shops.filter(s => s.pickupPlaces).length).toBeGreaterThan(0);
    const board = dayBoard(state, user(dispatch), dayOf(now), now)!;
    expect(board.runs.some(r => new Set(r.pickups.map(p => p.shop.id)).size < r.pickups.length)).toBe(true);
  });

  it.each(["06:00", "08:00", "12:00", "15:30"])("accounts for every waiting parcel in the plan at %s, across locations", time => {
    const at = new Date('2026-12-27T' + time + ':00Z');
    const today = createSeedState({ now: () => at, newId: () => String(++n) });
    const waiting = today.parcels.filter(p => p.status === "submitted" && !p.hold);
    expect(waiting.length).toBeGreaterThan(0);
    for (const s of [today, older(today)]) {
      const plan = suggestPlan(s, user(dispatch), dayOf(at), at)!;
      const allocated = plan.runs.flatMap(r => r.newParcelIds);
      const accounted = allocated.concat(plan.unassigned.map(p => p.parcelId));
      expect(allocated.length).toBeGreaterThan(0);
      for (const p of waiting) expect(accounted.filter(id => id === p.id)).toEqual([p.id]);
    }
  });

  it("still works on data saved before pickup places existed", () => {
    const before = older(state);
    expect(JSON.stringify(before)).not.toMatch(/pickupPlaces|"pickup":/);
    for (const s of before.shops) {
      const who = "u-" + s.id;
      expect(pickupPlacesFor(before, user(who))).toEqual([expect.objectContaining({ id: s.id, at: s.at, locality: s.address })]);
    }
    const waiting = before.parcels.find(p => p.status === "confirmed" && p.assignee?.kind === "driver" && p.assignee.userId === other && !p.hold)!;
    const from = before.shops.find(s => s.id === waiting.shopId)!;
    expect(pickupOf(before, waiting)).toMatchObject({ id: from.id, at: from.at });
    const { pickups, points } = runFor(before, user(other), other, dayOf(now), now)!;
    expect(pickups.map(p => p.place.id)).toEqual(["shop-phones"]);
    expect(points.find(p => p.kind === "shop" && p.parcelIds.includes(waiting.id))).toMatchObject({ name: pickups[0].shop.name, at: pickups[0].shop.at });
    expect(suggestPlan(before, user(dispatch), dayOf(now), now)?.runs.length).toBeGreaterThan(0);
  });
});
