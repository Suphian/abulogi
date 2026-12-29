import { active, assigned, has, managesArea, managesRuns, seesDriver, shopOf } from "./access";
import type { DayBoard, DomainApi, PlanStop, RunPoint, RunView } from "./api";
import { defaultOrigin, estimate, openBy, pickupKey, project, routeTools, type Work } from "./routing";
import { stopCollection } from "./money";
import { pickupOf } from "./pickups";
import { pickupSpot, townPins } from "./places";
import { forDriver, visible, type DriverState } from "./reads";
import { areaLoad, dayOf, isOpen, lateSince, nextStep, windowEnd } from "./rules";
import type { AppState, Day, Holder, Parcel, Shop } from "./types";

const onDay = (at: string, day: Day) => dayOf(new Date(at)) === day;
const stopOrder = (a: Parcel, b: Parcel) => (a.stopOrder ?? Infinity) - (b.stopOrder ?? Infinity);

function courier(holder: Holder | undefined) {
  return holder?.kind === "driver" ? holder.userId : holder?.kind === "carrier" ? "carrier" : null;
}

function routeShop(shop: Shop): Shop {
  return { ...shop, pickupPlaces: undefined, payoutAccount: { bank: "", last4: "", updatedAt: "" } };
}

type Visit = { parcel: Parcel; doneAt: string | null };

function groupedPoint(key: string, place: Work["spot"],
                      visits: Visit[]): RunPoint {
  const doneAt = visits.every(v => v.doneAt) ? visits.map(v => v.doneAt!).sort().at(-1)! : null;
  return { key, kind: "shop", at: place.at ?? null, name: place.name, state: doneAt ? "done" : "next",
    doneAt, window: null, parcelIds: visits.map(v => v.parcel.id) };
}

function stopPoint(s: AppState, p: Parcel, kind: "delivery" | "return", doneAt: string | null): RunPoint {
  const spot = pickupSpot(p, s.shops.find(x => x.id === p.shopId)!, s.areas);
  const area = s.areas.find(a => a.id === p.buyer.areaId);
  return { key: kind + "-" + p.id, kind, state: doneAt ? "done" : "next", doneAt,
    at: kind === "return" ? spot.at : p.buyer.mapPin ?? townPins[p.buyer.locality.en] ?? area?.center ?? null,
    name: kind === "return" ? spot.name : p.buyer.locality, window: p.window, parcelIds: [p.id] };
}

export const runFor: DomainApi["runFor"] = (s: DriverState, actor, driverId, day, now) => {
  const viewer = active(s, actor);
  if (!viewer) return null;
  const own = driverId === viewer.id && has(viewer, "driver");
  const driver = s.users.find(u => u.id === driverId && u.status === "active" && has(u, "driver"));
  if (driverId !== null && !driver) return null;
  if (!own && !(driver ? seesDriver(s, viewer, driver.id) : managesRuns(viewer))) return null;

  const id = driverId ?? "carrier";
  const live = day === dayOf(now);
  const { workFor, instant } = routeTools(s.areas, day);
  const work: Work[] = [];
  const collected = new Map<string, Visit[]>();
  const shops = new Map(s.shops.map(shop => [shop.id, shop]));
  const areas = new Map(s.areas.map(area => [area.id, area]));
  const stops: RunPoint[] = [];
  const pickups: RunView["pickups"] = [];
  const deliveries: Parcel[] = [], returns: Parcel[] = [], doneToday: Parcel[] = [];
  let startedAt: string | null = null, expectedEnd: string | null = null;
  let latestUpdate: RunView["latestUpdate"] = null;
  let open = 0, late = 0, failed = 0, inHandAgorot = 0, toCollectAgorot = 0;

  for (const p of [...s.parcels].sort(stopOrder)) {
    if (!own && !managesArea(viewer, p.buyer.areaId)) continue;
    for (const e of p.entries) {
      if (e.by === id && e.stage === "held" && e.method === "cash") inHandAgorot += e.amountAgorot;
    }
    const assignedHere = driver ? assigned(p, driver.id) : p.assignee?.kind === "carrier";
    // An early pickup still needs a handoff, even if delivery is booked for tomorrow.
    const current = assignedHere && (openBy(p, day) || (live && courier(p.holder) === id));
    const events = p.history.filter(e => e.by === id && onDay(e.at, day));
    if (!current && !events.length) continue;
    const parcel = own ? forDriver(p, id, s) : visible(p, viewer, shopOf(s, viewer)?.id ?? "");
    const pickup = events.find(e => e.type === "picked_up");
    const outcome = events.findLast(e => ["returned", "delivered", "attempt_failed"].includes(e.type));
    for (const e of events) {
      if (courier(e.holder) === id && (!startedAt || e.at < startedAt)) startedAt = e.at;
      if (e.type === "attempt_failed") failed++;
      if (e.update && (!latestUpdate || e.at > latestUpdate.at)) latestUpdate = { at: e.at, update: e.update };
    }
    if (current) {
      open++;
      if (lateSince(p, now)) late++;
      if (p.window?.day === day) {
        const end = new Date(windowEnd(p.window)).toISOString();
        if (!expectedEnd || end > expectedEnd) expectedEnd = end;
      }
    }
    const actionable = current && nextStep(p) !== "decide";
    if (actionable && (!p.window || p.window.day <= day)) toCollectAgorot += stopCollection(p);
    if (pickup || actionable) {
      const w = workFor(parcel, shops.get(p.shopId)!, areas.get(p.buyer.areaId)!);
      if (pickup) {
        // A finished visit cannot be folded into a later collection at the same place.
        const key = (outcome || !actionable ? "done:" : "") + pickupKey(w);
        const visits = collected.get(key) ?? [];
        visits.push({ parcel, doneAt: pickup.at });
        collected.set(key, visits);
      }
      if (actionable) work.push(w);
    }
    if (actionable && p.status === "returning") returns.push(parcel);
    else if (actionable && (p.status === "picked_up" || p.status === "out_for_delivery")) deliveries.push(parcel);
    else if (outcome) {
      stops.push(stopPoint(s, parcel, outcome.type === "returned" ? "return" : "delivery", outcome.at));
    }
    if (!current && (outcome || pickup)) doneToday.push(parcel);
  }

  // Show both legs in the same order as the offer and dispatch estimate.
  // Only parcels already in hand appear in the actionable delivery list.
  const position = s.driverLocations.find(l => l.userId === driverId && onDay(l.at, day)) ?? null;
  const origin = position ?? (driver ? defaultOrigin(s, driver) : s.areas[0]?.center);
  const itinerary: PlanStop[] = [];
  const byId = new Map(work.map(w => [w.parcel.id, w]));
  const startAt = live ? +now : instant(day, "00:00");
  const distanceKm = work.length ? estimate(work, project(origin), startAt, itinerary).distanceKm : 0;
  const upcoming = itinerary.map(stop => {
    const first = byId.get(stop.parcelIds[0])!;
    if (stop.kind !== "shop") return stopPoint(s, first.parcel, stop.kind, null);
    const key = pickupKey(first);
    const visits = collected.get(key) ?? [];
    collected.delete(key);
    const shop = routeShop(shops.get(first.parcel.shopId)!);
    const place = pickupOf(s, first.parcel);
    const parcels = stop.parcelIds.map(id => byId.get(id)!.parcel);
    pickups.push({ shop, place, parcels });
    visits.push(...parcels.map(parcel => ({ parcel, doneAt: null })));
    return groupedPoint("shop-" + first.parcel.id, first.spot, visits);
  });
  if (own && s.driverSummary?.userId === id) inHandAgorot = s.driverSummary.shift.totalAgorot;
  const points: RunPoint[] = [];
  for (const visits of collected.values()) {
    const first = visits[0].parcel;
    points.push(groupedPoint("shop-" + first.id, pickupSpot(first, shops.get(first.shopId)!, s.areas), visits));
  }
  points.push(...stops, ...upcoming);
  const next = points.find(point => !point.doneAt);
  if (next) next.state = "current";
  const done = points.filter(point => point.doneAt).length;
  const left = points.length - done;
  const timing = done && !left ? "finished" : late ? "late" : startedAt ? "on_time" : "not_started";
  return {
    estimateFrom: origin && { origin, at: new Date(startAt).toISOString(), distanceKm },
    who: driver ? { kind: "driver", user: { ...driver, sessions: [] } } : { kind: "carrier" },
    day, pickups, deliveries, returns, doneToday, points, position, startedAt, expectedEnd, timing,
    done, left, failed, late, toCollectAgorot, inHandAgorot, load: { open, max: driver?.maxStops ?? null }, latestUpdate,
  };
};

export const dayBoard: DomainApi["dayBoard"] = (s, actor, day, now) => {
  const viewer = active(s, actor);
  if (!viewer || !managesRuns(viewer)) return null;
  const live = day === dayOf(now);
  const board: DayBoard = { day, finding: [], confirmed: [], collected: [], onTheWay: [],
    problems: [], delivered: [], late: [], unassigned: [], runs: [], areas: [] };
  for (const p of s.parcels) {
    if (!managesArea(viewer, p.buyer.areaId)) continue;
    if (p.deliveredAt && onDay(p.deliveredAt, day)) board.delivered.push(visible(p, viewer));
    // The live flow accounts for every open parcel. Area counts follow the booked day.
    if (!(live ? isOpen(p) : openBy(p, day))) continue;
    const parcel = visible(p, viewer);
    if (lateSince(p, now)) board.late.push(parcel);
    if (!p.assignee) board.unassigned.push(parcel);
    if (nextStep(p) === "decide" || p.status === "returning") board.problems.push(parcel);
    else if (p.status === "submitted") board.finding.push(parcel);
    else if (p.status === "confirmed") board.confirmed.push(parcel);
    else if (p.status === "picked_up") board.collected.push(parcel);
    else board.onTheWay.push(parcel);
  }
  for (const driver of s.users.filter(u => has(u, "driver"))) {
    const run = runFor(s, actor, driver.id, day, now);
    if (run) board.runs.push(run);
  }
  const carrier = runFor(s, actor, null, day, now);
  if (carrier) board.runs.push(carrier);
  board.areas = s.areas.filter(area => managesArea(viewer, area.id)).map(area => ({
    area, planned: areaLoad(s.parcels, area.id, day),
    delivered: board.delivered.filter(p => p.buyer.areaId === area.id).length,
  }));
  return board;
};
