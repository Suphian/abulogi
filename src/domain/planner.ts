import { active, assigned, can, canAssignDriver, dispatchScope, inArea, seesDriver } from "./access";
import type { DayPlan, DomainApi, PlanReason, PlanRun, PlanStop } from "./api";
import { pickupOf, placeTitle } from "./pickups";
import { townCentre, townPins } from "./places";
import { assignmentAllowed, dayOf, isDay, isOpen, isTime, nextStep, windowEnd } from "./rules";
import type { Actor, AppState, Area, Command, Day, Id, LatLng, Parcel, Settings, Text2, User } from "./types";
import { fits } from "./vehicles";

// Local estimates, not live road routing. Project lat/lng once around the hub.
const ROAD_FACTOR = 1.35;
const SPEED_KMH = 30;
const MINUTES_PER_STOP = 5;
const MINUTE = 60_000;
const KM_PER_DEGREE = 111.195;
const travel = (km: number) => km * 60 * MINUTE / SPEED_KMH;

type Point = { x: number; y: number };
type Work = {
  parcel: Parcel;
  /** The shop's end of the trip: where it is collected, or where a return goes. */
  place: { id: Id; name: Text2 };
  pickup: Point | null;
  hub: boolean;
  end: Point;
  from: number;
  to: number;
};
type Route = {
  driver: User;
  start: Point;
  original: Work[];
  work: Work[];
  load: number;
};

function distance(a: Point, b: Point) {
  const x = a.x - b.x, y = a.y - b.y;
  return Math.sqrt(x * x + y * y) * ROAD_FACTOR;
}

const hub = { x: 0, y: 0 };
const byOrder = (a: Work, b: Work) => (a.parcel.stopOrder ?? Infinity) - (b.parcel.stopOrder ?? Infinity);
const sameOrder = (a: Id[], b: Id[]) => a.length === b.length && a.every((id, i) => id === b[i]);

// The same stopOrder drives both the first appearance of each pickup place and the
// delivery list in runFor. Simulate both legs, including deliveries after pickup.
function estimate(work: Work[], start: Point, time: number, depot: Settings["hub"], stops?: PlanStop[]) {
  let position = start, distanceKm = 0, late = 0;
  function arrive(at: Point, from = 0) {
    const km = distance(position, at);
    distanceKm += km;
    position = at;
    const arrival = Math.max(time + travel(km), from);
    time = arrival + MINUTES_PER_STOP * MINUTE;
    return arrival;
  }
  const visited = new Map<Id, Id[]>();
  for (const { pickup, place, parcel } of work) {
    if (!pickup) continue;
    let ids = visited.get(place.id);
    if (!ids) {
      ids = [];
      visited.set(place.id, ids);
      const at = arrive(pickup);
      stops?.push({ kind: "shop", name: place.name, parcelIds: ids, at: new Date(at).toISOString(), late: false });
    }
    ids.push(parcel.id);
  }
  if (work.some(w => w.hub)) {
    const at = arrive(hub);
    stops?.push({ kind: "hub", name: depot.name, at: new Date(at).toISOString(), late: false,
      parcelIds: work.filter(w => w.hub).map(w => w.parcel.id) });
  }
  for (const w of work) {
    const at = arrive(w.end, w.from);
    const back = w.parcel.status === "returning";
    if (at > w.to) late++;
    stops?.push({ kind: back ? "return" : "delivery", name: back ? w.place.name : w.parcel.buyer.locality,
      parcelIds: [w.parcel.id], at: new Date(at).toISOString(), late: at > w.to });
  }
  return { distanceKm, finish: time, late };
}

// Prefer meeting windows. Don't disturb an equally good existing order.
type Score = ReturnType<typeof estimate>;
function better(a: Score, b: Score) {
  if (a.late !== b.late) return a.late < b.late;
  if (Math.round(a.distanceKm * 1000) !== Math.round(b.distanceKm * 1000)) return a.distanceKm < b.distanceKm;
  return a.finish + MINUTE < b.finish;
}

function shortest(route: Route, startAt: number, depot: Settings["hub"]) {
  const remaining = route.work.slice();
  const nearest: Work[] = [];
  let point = remaining.some(w => w.hub) ? hub : route.start;
  while (remaining.length) {
    let next = 0;
    for (let i = 1; i < remaining.length; i++) {
      if (distance(point, remaining[i].end) < distance(point, remaining[next].end)) next = i;
    }
    const [stop] = remaining.splice(next, 1);
    nearest.push(stop);
    point = stop.end;
  }
  const score = (order: Work[]) => estimate(order, route.start, startAt, depot);
  const order = route.work.slice();
  let best = score(order);
  // A deadline-first alternative avoids waiting on a nearby afternoon stop
  // while a morning stop further away is still reachable.
  for (const candidate of [nearest, nearest.slice().sort((a, b) => a.to - b.to)]) {
    const value = score(candidate);
    if (better(value, best)) {
      best = value;
      order.splice(0, order.length, ...candidate);
    }
  }
  // Compare every pair for ordinary runs. For unusually long runs, refine
  // nearby stops so the full window simulation stays fast on a phone.
  const reach = order.length > 50 ? 10 : order.length;
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < order.length; i++) {
      for (let j = i + 1; j < order.length && j <= i + reach; j++) {
        [order[i], order[j]] = [order[j], order[i]];
        const value = score(order);
        if (better(value, best)) {
          improved = true;
          best = value;
        } else {
          [order[i], order[j]] = [order[j], order[i]];
        }
      }
    }
  }
  return order;
}

function blocked(p: Parcel, area?: Area): PlanReason | null {
  if (!area?.active || area.paused) return "area_unavailable";
  if (p.hold) {
    if (p.hold.reason === "area_paused") return "area_unavailable";
    return p.hold.reason === "other" ? "on_hold" : p.hold.reason;
  }
  if (p.status === "submitted") return "unconfirmed";
  if (p.status === "attempt_failed") return "attempt_failed";
  if (p.buyerReply.state === "reschedule_requested" && p.status !== "returning") return "reschedule_requested";
  if (p.buyerReply.state === "refused" && p.status !== "returning") return "buyer_refused";
  if (nextStep(p) === "decide") return "return_requested";
  if (p.holder.kind === "driver") {
    if (!assigned(p, p.holder.userId) || !["picked_up", "out_for_delivery", "returning"].includes(p.status)) {
      return "needs_review";
    }
  } else if (!assignmentAllowed(p)) return "needs_review";
  const w = p.window;
  if (!w || !isDay(w.day) || !isTime(w.from) || !isTime(w.to) || w.from >= w.to) return "missing_window";
  return null;
}

const spare = (r: Route) => r.load < (r.driver.maxStops ?? Infinity);

// The area and the vehicle both count. What a driver already holds stays with them.
const covers = ({ driver }: Route, p: Parcel) => inArea(driver, p.buyer.areaId) &&
  (fits(driver, p) || (p.holder.kind === "driver" && p.holder.userId === driver.id));

const uncovered = (routes: Route[], p: Parcel): PlanReason =>
  routes.some(r => inArea(r.driver, p.buyer.areaId)) ? "no_vehicle" : "no_driver";

function nearestDriver(routes: Route[], stop: Work) {
  let best: Route | undefined, km = Infinity;
  for (const r of routes) {
    if (!spare(r) || (best && r.load > best.load)) continue;
    const d = distance(r.work.at(-1)?.end ?? r.start, stop.end);
    if (!best || r.load < best.load || d < km) {
      best = r;
      km = d;
    }
  }
  return best;
}

function transfer(w: Work, from: Route, to: Route) {
  from.work.splice(from.work.indexOf(w), 1);
  from.load--;
  to.work.push(w);
  to.load++;
}

// If everyone covering a town is full, try to free a slot by moving a
// transferable stop. Each driver is visited at most once per search.
function findSpace(routes: Route[], candidates: Route[], stop: Work, seen = new Set<Route>()): Route | undefined {
  const direct = nearestDriver(candidates, stop);
  if (direct) return direct;
  if (!routes.some(spare)) return;
  for (const from of candidates) {
    if (seen.has(from) || from.load !== from.driver.maxStops) continue;
    seen.add(from);
    for (const w of from.work) {
      if (!assignmentAllowed(w.parcel)) continue;
      const others = routes.filter(r => !seen.has(r) && covers(r, w.parcel));
      const to = findSpace(routes, others, w, seen);
      if (to) {
        transfer(w, from, to);
        return from;
      }
    }
  }
}

// Each move reduces overload or narrows a gap of at least three parcels.
// A driver already holding a parcel can only change its place in the order.
function balance(routes: Route[], overloadOnly = false) {
  let moved = true;
  while (moved) {
    moved = false;
    for (const from of routes.slice().sort((a, b) => b.load - a.load)) {
      for (const w of from.work.slice().reverse()) {
        if (!assignmentAllowed(w.parcel)) continue;
        const to = nearestDriver(routes.filter(r => r !== from && covers(r, w.parcel)
          && (from.load > (from.driver.maxStops ?? Infinity) || (!overloadOnly && from.load - r.load >= 3))), w);
        if (to) {
          transfer(w, from, to);
          moved = true;
        }
      }
    }
  }
}

// After a change in coverage, the old slot can be used by another parcel
// during the search. This allows two full drivers to exchange eligible stops.
function repairCoverage(routes: Route[]) {
  for (const from of routes) {
    for (const w of from.original) {
      if (covers(from, w.parcel) || !from.work.includes(w)) continue;
      from.work.splice(from.work.indexOf(w), 1);
      from.load--;
      const to = findSpace(routes, routes.filter(r => covers(r, w.parcel)), w) ?? from;
      to.work.push(w);
      to.load++;
    }
  }
}

// Dropping a driver must not redistribute their new work. Undo transfers at
// both ends, including any dependent assignments that no longer have room.
function leaveOut(routes: Map<Id, Route>, excluded: Set<Id>) {
  function restore(to: Route, w: Work) {
    const owner = w.parcel.assignee;
    const from = owner?.kind === "driver" && routes.get(owner.userId);
    if (from) transfer(w, to, from);
    else {
      to.work.splice(to.work.indexOf(w), 1);
      to.load--;
    }
  }
  for (const to of routes.values()) {
    for (const w of to.work.slice()) {
      const owner = w.parcel.assignee;
      if (!assigned(w.parcel, to.driver.id) &&
        (excluded.has(to.driver.id) || (owner?.kind === "driver" && excluded.has(owner.userId)))) restore(to, w);
    }
  }
  let overflow = true;
  while (overflow) {
    overflow = false;
    for (const to of routes.values()) {
      if (to.load <= (to.driver.maxStops ?? Infinity)) continue;
      const incoming = to.work.findLast(w => !assigned(w.parcel, to.driver.id));
      if (incoming) {
        restore(to, incoming);
        overflow = true;
      }
    }
  }
}

export const suggestPlan: DomainApi["suggestPlan"] = (state, actor, day, now, excludedDrivers = []) => {
  const viewer = active(state, actor);
  if (!viewer || !can(state, actor, "assignParcels") || !isDay(day)) return null;
  const { hub: depot, openFrom } = state.settings;
  const scale = KM_PER_DEGREE * Math.cos(depot.at.lat * Math.PI / 180);
  const project = (point: LatLng): Point => ({
    x: (point.lng - depot.at.lng) * scale, y: (point.lat - depot.at.lat) * KM_PER_DEGREE,
  });
  const times = new Map<string, number>();
  function instant(date: Day, time: string) {
    const key = date + time;
    if (!times.has(key)) times.set(key, windowEnd({ day: date, from: time, to: time }));
    return times.get(key)!;
  }
  const startAt = Math.max(instant(day, openFrom), dayOf(now) === day ? now.getTime() : 0);
  const excluded = new Set(excludedDrivers);
  const routes = new Map<Id, Route>();
  for (const driver of state.users) {
    if (!canAssignDriver(viewer, driver)) continue;
    const location = state.driverLocations.find(l => l.userId === driver.id && dayOf(new Date(l.at)) === day);
    const start = location && seesDriver(state, viewer, driver.id) ? project(location) : hub;
    routes.set(driver.id, { driver, start, original: [], work: [], load: 0 });
  }
  const all = [...routes.values()];
  const areas = new Map(state.areas.map(a => [a.id, a]));
  const shops = new Map(state.shops.map(s => [s.id, s]));
  const pending: { stop: Work; drivers: Route[] }[] = [];
  const unassigned: DayPlan["unassigned"] = [];
  const versions = [];
  for (const p of state.parcels) {
    if (!isOpen(p) || p.assignee?.kind === "carrier" || p.holder.kind === "carrier") continue;
    const current = p.assignee?.kind === "driver" ? routes.get(p.assignee.userId) : undefined;
    // Count all occupied slots, including held, future and out-of-scope work.
    if (current) current.load++;
    if (!dispatchScope(viewer, p.buyer.areaId) || (p.window?.day ?? dayOf(new Date(p.createdAt))) > day) continue;
    const area = areas.get(p.buyer.areaId);
    const shop = shops.get(p.shopId);
    const reason = blocked(p, area);
    // Commands append an event even when the parcel's status and order stay
    // the same. Keep only dispatch-visible identifiers and scheduling fields.
    versions.push([p.id, p.history.at(-1)?.id, p.status, p.holder, p.assignee, p.stopOrder, p.window, reason]);
    if (reason || !area || !shop || !p.window) {
      unassigned.push({ parcelId: p.id, reason: reason ?? "needs_review" });
      continue;
    }
    const local = townPins[p.buyer.locality.en] ?? area.center;
    const back = p.status === "returning";
    const place = pickupOf(state, p);
    const door = place.at ?? townCentre(place.locality, state.areas) ?? local;
    const stop: Work = {
      parcel: p, place: { id: place.id, name: placeTitle(shop, place) },
      pickup: p.status === "confirmed" ? project(door) : null,
      hub: p.status === "confirmed" || p.holder.kind === "hub" || nextStep(p) === "to_hub",
      end: project(back ? door : p.buyer.mapPin ?? local),
      from: back ? 0 : instant(p.window.day, p.window.from),
      to: back ? Infinity : instant(p.window.day, p.window.to),
    };
    if (current && (inArea(current.driver, area.id) || assignmentAllowed(p))) {
      current.original.push(stop);
    } else if (p.holder.kind === "driver") {
      unassigned.push({ parcelId: p.id, reason: "no_driver" });
    } else {
      pending.push({ stop, drivers: all.filter(r => covers(r, p)) });
    }
  }
  for (const r of all) r.work = r.original.sort(byOrder).slice();
  repairCoverage(all);
  if (all.some(r => r.load > (r.driver.maxStops ?? Infinity))) balance(all, true);
  // Reserve scarce coverage first. Tie-break by deadline, then input order.
  pending.sort((a, b) => a.drivers.length - b.drivers.length || a.stop.to - b.stop.to);
  for (const { stop, drivers } of pending) {
    const to = findSpace(all, drivers, stop);
    if (!to) {
      unassigned.push({ parcelId: stop.parcel.id, reason: drivers.length ? "driver_full" : uncovered(all, stop.parcel) });
    } else {
      to.work.push(stop);
      to.load++;
    }
  }
  balance(all);
  if (excluded.size) leaveOut(routes, excluded);
  const revision = JSON.stringify([day, versions, all.map(r => [r.driver.id, r.driver.maxStops, r.driver.areaIds, r.driver.vehicle?.kind])]);
  const runs: PlanRun[] = [];
  let savedKm = 0, fewerLate = 0, newlyAssigned = 0;
  for (const r of all) {
    const driverId = r.driver.id;
    // Unresolved coverage changes still occupy capacity but must not be
    // reordered, including when the receiving driver has been left out.
    for (const w of r.work.slice()) {
      if (covers(r, w.parcel)) continue;
      r.work.splice(r.work.indexOf(w), 1);
      r.original.splice(r.original.indexOf(w), 1);
      const others = all.filter(other => !excluded.has(other.driver.id));
      unassigned.push({ parcelId: w.parcel.id,
        reason: others.some(other => covers(other, w.parcel)) ? "driver_full" : uncovered(others, w.parcel) });
    }
    if (!r.original.length && !r.work.length) continue;
    const retained = new Set(r.work);
    r.work = [...r.original.filter(w => retained.has(w)), ...r.work.filter(w => !assigned(w.parcel, driverId))];
    const order = excluded.has(driverId) ? r.original : shortest(r, startAt, depot);
    newlyAssigned += order.filter(w => !w.parcel.assignee).length;
    const parcelIds = order.map(w => w.parcel.id);
    const newParcelIds = order.filter(w => !assigned(w.parcel, driverId)).map(w => w.parcel.id);
    const stops: PlanStop[] = [];
    function metrics(items: Work[], itinerary?: PlanStop[]) {
      const { distanceKm, finish, late } = estimate(items, r.start, startAt, depot, itinerary);
      return { distanceKm, finishAt: new Date(finish).toISOString(), late };
    }
    const before = metrics(r.original), after = metrics(order, stops);
    savedKm += before.distanceKm - after.distanceKm;
    fewerLate += before.late - after.late;
    runs.push({ driverId, name: r.driver.name, parcelIds, newParcelIds, stops, before, after,
      load: r.load, limit: r.driver.maxStops ?? null, revision,
      changed: !sameOrder(parcelIds, r.original.map(w => w.parcel.id)) });
  }
  return { day, revision, runs, unassigned, changed: runs.some(r => r.changed), newlyAssigned, savedKm, fewerLate };
};

/** Rebuild the selected proposal on the latest draft before any writes. */
export function isCurrentPlan(state: AppState, actor: Actor, command: Extract<Command, { type: "applyPlan" }>, now: Date) {
  const ids = new Set(command.runs.map(r => r.driverId));
  if (!ids.size || ids.size !== command.runs.length) return false;
  const viewer = active(state, actor);
  if (!viewer) return false;
  const excluded = state.users.filter(d => canAssignDriver(viewer, d) && !ids.has(d.id)).map(d => d.id);
  const plan = suggestPlan(state, actor, command.day, now, excluded);
  return !!plan && command.runs.every(({ driverId, parcelIds, revision }) => {
    const expected = plan.runs.find(r => r.driverId === driverId);
    return expected && (revision === undefined || revision === expected.revision) && sameOrder(parcelIds, expected.parcelIds);
  });
}
