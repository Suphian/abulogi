import { active, managesArea, managesRuns } from "./access";
import { balanceOf } from "./money";
import { searchParcels } from "./reads";
import { dayOf, isOpen, lateSince, windowEnd } from "./rules";
import type { Actor, AppState, Parcel, ParcelStatus } from "./types";
import { courierKey, shiftDay, weekStart } from "./week";

export const views = ["open", "late", "free", "collect", "delivered"] as const;
export const sorts = ["newest", "due", "amount"] as const;
export const statuses = [
  "submitted", "confirmed", "picked_up", "out_for_delivery", "hold", "attempt_failed",
  "returning", "delivered", "returned", "cancelled",
] as const satisfies readonly (ParcelStatus | "hold")[];

export type ParcelFilters = {
  view?: typeof views[number];
  sort?: typeof sorts[number];
  status?: typeof statuses[number];
  q?: string;
  area?: string;
  shop?: string;
  courier?: string;
};

export function parcelViews(state: AppState, actor: Actor | null, now: Date,
  filters: ParcelFilters, search: typeof searchParcels = searchParcels) {
  const viewer = actor && active(state, actor);
  if (!actor || !viewer || !managesRuns(viewer)) return null;
  const start = weekStart(dayOf(now));
  const end = shiftDay(start, 7);
  const counts = { open: 0, late: 0, free: 0, collect: 0, delivered: 0 };
  const { status, area, shop, courier, view, sort } = filters;
  const found: { parcel: Parcel; created: number; due: number; amount: number }[] = [];

  // Count each ready-made view after applying the same search and field filters.
  for (const parcel of search(state, actor, filters.q ?? "")) {
    if (!managesArea(viewer, parcel.buyer.areaId)) continue;
    if (area && parcel.buyer.areaId !== area) continue;
    if (shop && parcel.shopId !== shop) continue;
    if (courier && courierKey(parcel.assignee) !== courier) continue;
    if (status === "hold" ? !parcel.hold : status && parcel.status !== status) continue;

    const open = isOpen(parcel);
    const delivered = parcel.deliveredAt && dayOf(new Date(parcel.deliveredAt));
    const amount = balanceOf(parcel).balanceAgorot;
    const matches = {
      open, late: !!lateSince(parcel, now),
      // Submitted parcels still need checking before a driver can take them.
      free: open && !parcel.assignee && parcel.status !== "submitted",
      collect: amount > 0,
      delivered: parcel.status === "delivered" && !!delivered && delivered >= start && delivered < end,
    };
    for (const key of views) if (matches[key]) counts[key]++;
    if (!view || matches[view]) found.push({
      parcel, created: Date.parse(parcel.createdAt), amount,
      due: sort === "due" && parcel.window ? windowEnd(parcel.window) : Infinity,
    });
  }

  found.sort((a, b) => {
    if (sort === "due" && a.due !== b.due) return a.due - b.due;
    if (sort === "amount" && a.amount !== b.amount) return b.amount - a.amount;
    return b.created - a.created || b.parcel.id.localeCompare(a.parcel.id, "en", { numeric: true });
  });
  return {
    counts, parcels: found.map(row => row.parcel),
    areas: state.areas.filter(area => managesArea(viewer, area.id)).map(({ id, name }) => ({ id, name })),
  };
}
