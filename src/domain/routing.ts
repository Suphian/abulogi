import { assigned } from "./access";
import type { PlanReason, PlanStop } from "./api";
import { pickupSpot, townPins } from "./places";
import { assignmentAllowed, dayOf, isDay, isOpen, isTime, nextStep, windowEnd } from "./rules";
import type { AppState, Area, Day, Id, LatLng, Parcel, Shop, User } from "./types";

// Estimates for the local map, without live traffic.
export const MINUTE = 60_000;
export const routing = { roadFactor: 1.35, speedKmh: 30, stopMinutes: 5, pickupGrace: 15, nearbyKm: 5 };
const degree = 111.195;
const longitude = degree * Math.cos(31.55 * Math.PI / 180);
export type Point = { x: number; y: number };
export const project = (p: LatLng): Point => ({ x: p.lng * longitude, y: p.lat * degree });
export const travel = (km: number) => km * 60 * MINUTE / routing.speedKmh;

export function distance(a: Point, b: Point) {
  const x = a.x - b.x, y = a.y - b.y;
  return Math.sqrt(x * x + y * y) * routing.roadFactor;
}

export function startPoint(state: AppState, driver: User, now: Date, useLocation = true) {
  const fix = useLocation && state.driverLocations.find(l => l.userId === driver.id &&
    dayOf(new Date(l.at)) === dayOf(now));
  return project(fix || defaultOrigin(state, driver));
}

export function defaultOrigin(state: AppState, driver: User) {
  const area = state.areas.find(a => a.id === driver.areaIds?.[0]) ?? state.areas[0];
  return area?.center ?? { lat: 31.53, lng: 35.1 };
}

export function destination(buyer: Pick<Parcel["buyer"], "locality" | "mapPin">, area: Area) {
  return buyer.mapPin ?? townPins[buyer.locality.en] ?? area.center;
}

export type Work = {
  parcel: Parcel;
  spot: ReturnType<typeof pickupSpot>;
  pickup: Point | null;
  pickupOnly?: boolean;
  scheduled: number;
  end: Point;
  from: number;
  to: number;
};

export const byOrder = (a: Work, b: Work) => (a.parcel.stopOrder ?? Infinity) - (b.parcel.stopOrder ?? Infinity);

// Keep overdue work in the run. A revised delivery day never moves the pickup.
export function openBy(p: Parcel, day: Day) {
  if (!isOpen(p)) return false;
  if (p.status === "submitted" || p.status === "confirmed") return dayOf(new Date(p.pickupAt ?? p.createdAt)) <= day;
  return (p.window?.day ?? dayOf(new Date(p.createdAt))) <= day;
}

export function routeTools(areas: readonly Area[] = [], day?: Day) {
  const times = new Map<string, number>();
  function instant(date: Day, time: string) {
    const key = date + time;
    if (!times.has(key)) times.set(key, windowEnd({ day: date, from: time, to: time }));
    return times.get(key)!;
  }
  function timesFor(p: Parcel) {
    const w = p.window;
    return !w || p.status === "returning" ? { from: 0, to: Infinity }
      : { from: instant(w.day, w.from), to: instant(w.day, w.to) };
  }
  function workFor(p: Parcel, shop: Shop, area: Area): Work {
    const spot = pickupSpot(p, shop, areas);
    const origin = spot.at ?? area.center;
    const back = p.status === "returning";
    const pickup = p.status === "submitted" || p.status === "confirmed" ? project(origin) : null;
    const pickupOnly = !!(pickup && day && p.window && p.window.day > day);
    return {
      parcel: p, spot, pickup, pickupOnly,
      scheduled: p.pickupAt ? Date.parse(p.pickupAt) : 0,
      end: project(back || pickupOnly ? origin : destination(p.buyer, area)),
      ...timesFor(p),
    };
  }
  return { instant, workFor, timesFor };
}

// Only offer bundles for nearby destinations with similar pickup times.
export function sameRound(first: Work, next: Work) {
  return Math.abs(first.scheduled - next.scheduled) <= routing.pickupGrace * MINUTE &&
    distance(first.end, next.end) <= routing.nearbyKm;
}

export function pickupKey(w: Work) {
  return w.scheduled ? w.spot.key + ":" + w.scheduled : w.spot.key;
}

export function estimate(work: Work[], start: Point, time: number, stops?: PlanStop[]) {
  const now = time;
  let position = start, distanceKm = 0, service = 0;
  const lateIds: Id[] = [], missedPickups: Id[] = [];
  function arrive(at: Point, from = 0) {
    const km = distance(position, at);
    distanceKm += km;
    position = at;
    const arrival = Math.max(time + travel(km), from);
    time = arrival + routing.stopMinutes * MINUTE;
    service += routing.stopMinutes;
    return arrival;
  }

  const ready = (w: Work) => w.pickup ? Math.max(now, w.scheduled) : now;
  const visited = new Map<string, { at: number; ids: Id[]; stop?: PlanStop }>();
  for (let i = 0; i < work.length;) {
    let end = i + 1;
    // Collect ready orders together, even if a shop has several destinations.
    // A later booking starts a new round after the earlier deliveries.
    const first = ready(work[i]);
    while (end < work.length && Math.abs(ready(work[end]) - first) <= routing.pickupGrace * MINUTE) end++;
    visited.clear();
    for (let j = i; j < end; j++) {
      const { pickup, spot, scheduled, parcel } = work[j];
      if (!pickup) continue;
      const key = pickupKey(work[j]);
      let visit = visited.get(key);
      if (!visit) {
        const at = arrive(pickup, scheduled);
        visit = { at, ids: [] };
        visited.set(key, visit);
        if (stops) {
          visit.stop = { kind: "shop", name: spot.name, parcelIds: visit.ids, at: new Date(at).toISOString(), late: false };
          stops.push(visit.stop);
        }
      }
      visit.ids.push(parcel.id);
      if (scheduled && visit.at > scheduled + routing.pickupGrace * MINUTE) {
        missedPickups.push(parcel.id);
        if (visit.stop) visit.stop.late = true;
      }
    }
    for (; i < end; i++) {
      const w = work[i], back = w.parcel.status === "returning";
      if (w.pickupOnly) continue;
      const at = arrive(w.end, w.from);
      if (at > w.to) lateIds.push(w.parcel.id);
      stops?.push({ kind: back ? "return" : "delivery", name: back ? w.spot.name : w.parcel.buyer.locality,
        parcelIds: [w.parcel.id], at: new Date(at).toISOString(), late: at > w.to });
    }
  }
  const late = missedPickups.length ? new Set([...lateIds, ...missedPickups]).size : lateIds.length;
  return { distanceKm, finish: time, late, lateIds, missedPickups,
    activeMinutes: travel(distanceKm) / MINUTE + service };
}

// A time limit never removes the only trip. With other work, compare
// individual commitments, since swapping one missed appointment for another
// could leave the total unchanged.
export function compatible(before: ReturnType<typeof estimate>, after: ReturnType<typeof estimate>,
                           additions: Work[], now: number) {
  if (before.activeMinutes === 0 && additions.length === 1) return true;
  return !after.missedPickups.some(id => !before.missedPickups.includes(id)) &&
    !after.lateIds.some(id => !before.lateIds.includes(id) &&
      !additions.some(w => w.parcel.id === id && w.to <= now));
}

// Keep every existing stop in order and test the gaps between them.
export function* insertions(work: Work[], items: Work[], start: Point, now: number, before = estimate(work, start, now)) {
  for (let index = 0; index <= work.length; index++) {
    const order = [...work.slice(0, index), ...items, ...work.slice(index)];
    const after = estimate(order, start, now);
    if (compatible(before, after, items, now)) yield { order, after, index };
  }
}

export function blocked(p: Parcel, area?: Area): PlanReason | null {
  if (!area?.active || area.paused) return "area_unavailable";
  if (p.hold) {
    if (p.hold.reason === "area_paused") return "area_unavailable";
    return p.hold.reason === "other" ? "on_hold" : p.hold.reason;
  }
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
  if (!w || !isDay(w.day) || !isTime(w.from) || !isTime(w.to) || w.from > w.to) return "missing_window";
  return null;
}
