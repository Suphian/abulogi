import { active, assigned, can, dispatchScope, has, inArea } from "./access";
import type { DomainApi, DriverOffer } from "./api";
import { fail, uniqueIds, type Context, type Handlers } from "./context";
import { acceptPickup } from "./dispatch";
import { buyerKey } from "./identity";
import { driverPayFor } from "./money";
import { savedPickupId, townCentre } from "./places";
import { blocked, byOrder, destination, distance, estimate, insertions, MINUTE, pickupKey, project, routeTools, sameRound, startPoint, type Work } from "./routing";
import { isOpen } from "./rules";
import type { AppState, Area, Id, Parcel, Shop, Text2, User } from "./types";
import { fits } from "./vehicles";

export type OfferState = AppState & {
  driverOffers?: { userId: Id; cards: DriverOffer[] };
  eligible?: { id: Id; drivers: number; possible: number }[];
};

export const matching = { waitMinutes: 5, leadMinutes: 120, maxBundle: 3, kmCost: 80, minuteCost: 50 };

export function noTakersAt(p: Parcel) {
  return Math.max(Date.parse(p.boardSince ?? p.createdAt) + matching.waitMinutes * MINUTE,
    p.pickupAt ? Date.parse(p.pickupAt) - matching.leadMinutes * MINUTE : 0);
}

export function eligibleDriver(driver: User) {
  return driver.status === "active" && has(driver, "driver");
}

function key(ids: Id[], pay: number) {
  return JSON.stringify([pay, ...ids.slice().sort()]);
}

type Offered = Work & { town: Text2 };

type Candidate = {
  items: Offered[];
  order: Work[];
  addedKm: number;
  addedMinutes: number;
  pay: number;
  finish: number;
  score: number;
  raised: number;
};

function rank(a: Candidate, b: Candidate) {
  return b.raised - a.raised || b.score - a.score || b.pay - a.pay;
}

// One-time pins often have no town. Approximate those by the closest service
// area, then use only the town centre for ranking, eligibility and distance.
function boardPickup(w: Work, shop: Shop, areas: Area[]) {
  const town = w.parcel.pickup ? w.parcel.pickup.locality : shop.address;
  const at = townCentre(town, areas);
  if (town && at) return { town, at };
  const pin = w.spot.at ?? shop.at;
  if (!pin) return null;
  const point = project(pin);
  const nearest = areas.reduce((a, b) =>
    distance(point, project(a.center)) <= distance(point, project(b.center)) ? a : b);
  return { town: nearest.name, at: nearest.center };
}

export function prepareMarket(state: AppState, now: Date) {
  const { workFor } = routeTools(state.areas);
  const areas = new Map(state.areas.map(a => [a.id, a]));
  const shops = new Map(state.shops.map(s => [s.id, s]));
  const waiting: Offered[] = [];
  const held = new Map<Id, Work[]>();
  const loads = new Map<Id, number>();
  for (const p of state.parcels) {
    if (!isOpen(p)) continue;
    const area = areas.get(p.buyer.areaId), shop = shops.get(p.shopId);
    // A saved pickup already on the route needs no second visit. Compare
    // its shop and saved id here, without consulting the waiting parcel's pin.
    const saved = shop && savedPickupId(p, shop);
    const savedKey = saved && JSON.stringify([p.shopId, saved, p.pickup?.locality?.en ?? shop.address.en]);
    if (p.assignee?.kind === "driver") {
      const id = p.assignee.userId;
      loads.set(id, (loads.get(id) ?? 0) + 1);
      if (!area || !shop || p.hold || p.status === "attempt_failed") continue;
      if (!held.has(id)) held.set(id, []);
      const w = workFor(p, shop, area);
      if (savedKey) w.spot.key = savedKey;
      held.get(id)!.push(w);
    } else if (p.status === "submitted" && !p.assignee && p.holder.kind === "shop" &&
      area && shop?.status === "active" && !blocked(p, area)) {
      const w = workFor(p, shop, area);
      const pickup = boardPickup(w, shop, state.areas);
      if (!pickup) continue;
      const { town, at } = pickup;
      const spot = { name: shop.name, at, id: shop.id, key: savedKey || JSON.stringify([shop.id, "once", town.en]) };
      waiting.push({ ...w, spot, town, pickup: project(at), end: project(destination({ locality: p.buyer.locality }, area)) });
    }
  }
  const passes = new Map<Id, Set<string>>();
  const live = new Set(state.users.filter(eligibleDriver).map(d => d.id));
  for (const a of state.offerAnswers ?? []) {
    if (a.accepted || a.superseded || !live.has(a.driverId)) continue;
    if (!passes.has(a.driverId)) passes.set(a.driverId, new Set());
    passes.get(a.driverId)!.add(key(a.parcelIds, a.feeAgorot));
  }

  function forDriver(driver: User) {
    const room = eligibleDriver(driver) ? (driver.maxStops ?? Infinity) - (loads.get(driver.id) ?? 0) : 0;
    const original = (held.get(driver.id) ?? []).sort(byOrder);
    const start = startPoint(state, driver, now);
    const before = estimate(original, start, +now);
    const rejected = passes.get(driver.id);
    const passed = (items: Work[], pay: number) => rejected?.has(key(items.map(w => w.parcel.id), pay)) ?? false;

    // Try every insertion gap. Existing commitments keep their relative order.
    function insert(items: Offered[]): Candidate | undefined {
      let best: Candidate | undefined;
      const pay = items.reduce((sum, w) => sum + driverPayFor(w.parcel, state.settings), 0);
      for (const { order, after } of insertions(original, items, start, +now, before)) {
        const addedKm = after.distanceKm - before.distanceKm;
        const addedMinutes = after.activeMinutes - before.activeMinutes;
        const cost = addedKm * matching.kmCost + addedMinutes * matching.minuteCost;
        const score = pay / Math.max(1, cost);
        if (!best || score > best.score || (score === best.score && after.finish < best.finish)) {
          const raised = Math.max(...items.map(w => w.parcel.raisedAt ? Date.parse(w.parcel.raisedAt) : 0));
          best = { items, order, pay, addedKm, addedMinutes, score, raised, finish: after.finish };
        }
      }
      return best;
    }

    function single(w: Offered) {
      const p = w.parcel;
      if (room < 1 || !inArea(driver, p.buyer.areaId) || !fits(driver, p) || p.cancelledDrivers?.includes(driver.id)) return;
      return insert([w]);
    }

    function choices(combine = true) {
      const singles: Candidate[] = [];
      for (const w of waiting) {
        if (passed([w], driverPayFor(w.parcel, state.settings))) continue;
        const c = single(w);
        if (c) singles.push(c);
      }
      singles.sort(rank);
      if (!combine || room < 2) return singles;
      // Bound the search to nearby pickups. Keep all individual cards, even
      // when several different shops share one destination.
      const used = new Set<Work>(), bundles: Candidate[] = [];
      for (const a of singles) {
        const first = a.items[0];
        if (used.has(first)) continue;
        const near = singles.filter(b => b !== a && !used.has(b.items[0]) && sameRound(first, b.items[0]));
        const proximity = (c: Candidate) => distance(first.pickup!, c.items[0].pickup!);
        near.sort((x, y) => proximity(x) - proximity(y));
        let group = a, budget = a.addedKm;
        for (const next of near) {
          const w = next.items[0];
          if (group.items.some(item => !sameRound(item, w))) continue;
          const items = [...group.items, w];
          if (passed(items, group.pay + next.pay)) continue;
          let best: Candidate | undefined;
          for (let j = 0; j < items.length; j++) {
            const order = group.items.slice();
            order.splice(j, 0, w);
            const trial = insert(order);
            if (trial && (!best || rank(trial, best) < 0)) best = trial;
          }
          if (!best || best.addedKm > budget + next.addedKm + 0.001) continue;
          group = best;
          budget += next.addedKm;
          if (items.length >= Math.min(room, matching.maxBundle)) break;
        }
        if (group !== a) {
          bundles.push(group);
          for (const w of group.items) used.add(w);
        }
      }
      // Promote a shared trip ahead of its components. A newly raised fee
      // takes priority, including when there is no compatible group.
      return [...bundles, ...singles].sort((a, b) => b.raised - a.raised ||
        Number(b.items.length > 1) - Number(a.items.length > 1) || rank(a, b));
    }
    return { single, passed, choices, before };
  }
  return { waiting, forDriver };
}

// No pins, address text or customer information in a card, including its version.
// The edit event also distinguishes a corrected pickup in the same town.
function termsFor(items: Offered[], km: number) {
  return JSON.stringify([km, ...items.map(({ parcel: p, spot, town }) => [
    p.id, p.feeAgorot, spot.name, town, p.buyer.areaId, p.buyer.locality, p.pickupAt, p.window, p.size,
    p.weightGrams, p.fragile, p.vehicles, p.history.findLast(e => e.type === "pickup_changed" || e.type === "edited")?.id,
  ])]);
}

function tripKm(items: Offered[]) {
  return Math.round(estimate(items, items[0].pickup!, 0).distanceKm);
}

function card(c: Candidate, driver: User, fix?: AppState["driverLocations"][number]): DriverOffer {
  const pickups = new Map<string, DriverOffer["pickups"][number]>();
  const dropoffs: DriverOffer["dropoffs"] = [];
  const parcelIds: Id[] = [];
  let earliest = Infinity;
  for (const w of c.items) {
    const { parcel: p, spot, scheduled } = w;
    parcelIds.push(p.id);
    const place = pickupKey(w);
    if (!pickups.has(place)) pickups.set(place, { name: spot.name, town: w.town, parcelIds: [] });
    pickups.get(place)!.parcelIds.push(p.id);
    const { en, ar } = p.buyer.locality;
    if (dropoffs.at(-1)?.town.en !== en) dropoffs.push({ town: { en, ar }, parcelIds: [] });
    dropoffs.at(-1)!.parcelIds.push(p.id);
    earliest = Math.min(earliest, scheduled);
  }
  const addedKm = tripKm(c.items);
  const windows = c.items.flatMap(w => w.parcel.window ? [w.parcel.window] : []);
  const deliveryWindows = [...new Map(windows.map(w => [w.day + w.from + w.to, w])).values()];
  const terms = termsFor(c.items, addedKm);
  const customers = new Set(c.items.map(({ parcel: p }) => [buyerKey(p.buyer) ?? p.id, p.buyer.locality.en].join()));
  return {
    id: driver.id + ":" + terms, parcelIds, terms, sizes: c.items.map(w => w.parcel.size),
    stopCount: pickups.size + customers.size, pickups: [...pickups.values()], dropoffs, payAgorot: c.pay, addedKm,
    deliveryWindows,
    ...(fix && { pickupKm: Math.round(distance(project(fix), c.items[0].pickup!) * 10) / 10,
      simulatedLocation: fix.source === "pretend" }),
    ...(earliest && { pickupAt: new Date(earliest).toISOString() }), finishAt: new Date(c.finish).toISOString(),
  };
}

export const offersFor: DomainApi["offersFor"] = (state: OfferState, actor, now) => {
  const driver = active(state, actor);
  if (!driver || !eligibleDriver(driver)) return [];
  if (state.driverOffers) return state.driverOffers.userId === driver.id ? state.driverOffers.cards : [];
  const fix = state.driverLocations.find(l => l.userId === driver.id &&
    Date.parse(l.at) <= +now && +now - Date.parse(l.at) <= 5 * MINUTE);
  return prepareMarket(state, now).forDriver(driver).choices().map(c => card(c, driver, fix));
};

// A pass removes a viewer, but the driver could still see a higher offer.
export function audience(state: OfferState, now: Date, include: (p: Parcel) => boolean) {
  if (state.eligible) {
    const byId = new Map(state.eligible.map(row => [row.id, row]));
    return state.parcels.flatMap(parcel => {
      const row = byId.get(parcel.id);
      return row && include(parcel) ? [{ parcel, drivers: row.drivers, possible: row.possible }] : [];
    });
  }
  const market = prepareMarket(state, now);
  const rows = market.waiting.filter(w => include(w.parcel)).map(w => ({ w, drivers: 0, possible: 0 }));
  for (const driver of state.users.filter(eligibleDriver)) {
    const run = market.forDriver(driver);
    for (const row of rows) {
      if (!run.single(row.w)) continue;
      row.possible++;
      if (!run.passed([row.w], driverPayFor(row.w.parcel, state.settings))) row.drivers++;
    }
  }
  return rows.map(({ w, drivers, possible }) => ({ parcel: w.parcel, drivers, possible }));
}

export const unclaimedFor: DomainApi["unclaimedFor"] = (state, actor, now) => {
  const viewer = active(state, actor);
  if (!viewer || !can(state, actor, "assignParcels")) return [];
  return audience(state, now, p => dispatchScope(viewer, p.buyer.areaId))
    .map(({ parcel: p, drivers }) => ({ parcelId: p.id, since: p.boardSince ?? p.createdAt,
      drivers, overdue: +now >= noTakersAt(p) }))
    .sort((a, b) => Date.parse(a.since) - Date.parse(b.since));
};

function answer(ctx: Context, { parcelIds: ids, terms }: Pick<DriverOffer, "parcelIds" | "terms">, accepted: boolean) {
  if (!eligibleDriver(ctx.user)) fail("not_allowed");
  uniqueIds(ids);
  const market = prepareMarket(ctx.state, new Date(ctx.at));
  const run = market.forDriver(ctx.user);
  const current = run.choices().find(c => c.items.length === ids.length && c.items.every(w => ids.includes(w.parcel.id)));
  // Compare in today's driving order. An edit can also split a bundle entirely.
  const items = current?.items ?? ids.map(id =>
    market.waiting.find(w => w.parcel.id === id) ?? fail("wrong_status", "offer_unavailable"));
  const addedKm = tripKm(items);
  if (terms !== termsFor(items, addedKm)) fail("wrong_status", "offer_changed");
  if (!current) fail("wrong_status", "offer_unavailable");
  const first = current.items[0];
  (ctx.state.offerAnswers ??= []).push({
    driverId: ctx.by, at: ctx.at, accepted, parcelIds: ids.slice(), feeAgorot: current.pay,
    addedKm, areaId: first.parcel.buyer.areaId, size: first.parcel.size,
    tripKm: tripKm([first]),
  });
  return current;
}

export const acceptOffer: Handlers["acceptOffer"] = (ctx, command) => {
  const choice = answer(ctx, command, true);
  const parcels = choice.items.map(w => w.parcel);
  let order = Math.max(0, ...ctx.state.parcels.filter(p => assigned(p, ctx.by) && isOpen(p))
    .map(p => p.stopOrder ?? 0));
  for (const p of parcels) acceptPickup(ctx, p, { kind: "driver", userId: ctx.by }, ++order);
  const slots = choice.order.map(w => w.parcel.stopOrder!).sort((a, b) => a - b);
  choice.order.forEach((w, i) => { w.parcel.stopOrder = slots[i]; });
  for (const p of parcels) ctx.event(p, "assigned");
};

export const passOffer: Handlers["passOffer"] = (ctx, command) => {
  answer(ctx, command, false);
};
