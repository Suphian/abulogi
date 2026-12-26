import { active, managesArea, managesRuns } from "./access";
import { driversFor, visible } from "./reads";
import { areaLoad, dayOf, isDay, isOpen, lateSince } from "./rules";
import type { Actor, AppState, Assignee, Day, Parcel, Text2 } from "./types";

// Shift calendar labels, never elapsed hours on the local clock.
export function shiftDay(day: Day, delta: number): Day {
  return new Date(Date.parse(day) + delta * 86400000).toISOString().slice(0, 10);
}

export function weekStart(day: Day): Day {
  return shiftDay(day, -((new Date(day).getUTCDay() + 1) % 7));
}

export function courierKey(assignee: Assignee | null) {
  return assignee?.kind === "driver" ? assignee.userId : assignee?.kind ?? "none";
}

export interface WeekDriver {
  key: string;
  name?: Text2;
  count: number;
  overBy: number;
}

export interface WeekDay {
  day: Day;
  off: boolean;
  parcels: Parcel[];
  late: number;
  drivers: WeekDriver[];
  overCapacity: { areaId: string; area: Text2; overBy: number }[];
}

// A booking belongs to one day. The live board also carries forward overdue stops,
// so combining seven live boards would show the same parcel multiple times.
export function weekFor(state: AppState, actor: Actor | null, now: Date, anchor?: Day) {
  const viewer = actor && active(state, actor);
  if (!actor || !viewer || !managesRuns(viewer)) return null;

  const start = weekStart(anchor && isDay(anchor) ? anchor : dayOf(now));
  const drivers = driversFor(state, actor);
  const areas = state.areas.filter(a => managesArea(viewer, a.id));
  const days = Array.from({ length: 7 }, (_, i): WeekDay => ({
    day: shiftDay(start, i), off: !state.settings.workDays.includes((i + 6) % 7),
    parcels: [], late: 0, drivers: [], overCapacity: [],
  }));
  const unscheduled: Parcel[] = [];
  for (const parcel of state.parcels) {
    if (!managesArea(viewer, parcel.buyer.areaId)) continue;
    if (!isOpen(parcel) && parcel.status !== "delivered") continue;
    if (!parcel.window) {
      unscheduled.push(visible(parcel, viewer));
      continue;
    }
    const day = days.find(d => d.day === parcel.window?.day);
    if (!day) continue;
    day.parcels.push(visible(parcel, viewer));
    if (lateSince(parcel, now)) day.late++;
  }

  for (const day of days) {
    const loads = new Map<string, { count: number; open: number }>();
    for (const p of day.parcels) {
      const key = courierKey(p.assignee);
      const load = loads.get(key) ?? { count: 0, open: 0 };
      load.count++;
      if (isOpen(p)) load.open++;
      loads.set(key, load);
    }
    // On booked days make it explicit when every parcel has a driver.
    if (loads.size && !loads.has("none")) loads.set("none", { count: 0, open: 0 });
    // A finished stop frees a driver's slot, but still occupies the area's booking.
    for (const [key, load] of loads) {
      const driver = drivers.find(d => d.id === key);
      day.drivers.push({
        key, count: load.count, name: key === "carrier" ? state.settings.carrierName : driver?.name,
        overBy: Math.max(0, load.open - (driver?.maxStops ?? Infinity)),
      });
    }
    day.drivers.sort((a, b) => Number(a.key === "none") - Number(b.key === "none"));
    for (const area of areas) {
      const overBy = areaLoad(state.parcels, area.id, day.day) - area.dailyCapacity;
      if (overBy > 0) day.overCapacity.push({ areaId: area.id, area: area.name, overBy });
    }
  }
  return { start, days, unscheduled };
}

export function windowGroups(day: WeekDay, courier: string | null) {
  const groups = new Map<string, Parcel[]>();
  for (const parcel of day.parcels) {
    if (!parcel.window || (courier && courierKey(parcel.assignee) !== courier)) continue;
    const range = parcel.window.from + "–" + parcel.window.to;
    const group = groups.get(range) ?? [];
    group.push(parcel);
    groups.set(range, group);
  }
  return [...groups.keys()].sort().map(range => ({ range, parcels: groups.get(range)! }));
}
