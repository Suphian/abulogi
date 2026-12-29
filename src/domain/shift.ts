import { active, has, managesArea } from "./access";
import { fail, required, type Context } from "./context";
import { forDriver } from "./reads";
import { dayOf, isDay, isOpen } from "./rules";
import type { AppState, Actor, Command, Parcel } from "./types";

function onBoard(p: Parcel, driverId: string) {
  return p.holder.kind === "driver" && p.holder.userId === driverId && isOpen(p);
}

// Tomorrow's assigned pickups are not in the vehicle. A failed delivery still is.
export function driverLoad(state: AppState, actor: Actor) {
  const u = active(state, actor);
  if (!u || !has(u, "driver")) return [];
  return state.parcels.filter(p => onBoard(p, u.id)).map(p => forDriver(p, u.id));
}

export function closeCustody(ctx: Context, carry: Extract<Command, { type: "endShift" }>["carry"]) {
  const ids = ctx.state.parcels.filter(p => onBoard(p, ctx.by)).map(p => p.id);
  if (!ids.length && !carry) return;
  if (!ids.length || !carry || carry.parcelIds.length !== ids.length ||
      !ids.every(id => carry.parcelIds.includes(id))) fail("wrong_status", "parcelIds");
  if (!isDay(carry.until) || carry.until <= ctx.localTime().day) fail("missing_field", "until");
  const reason = required(carry.reason, "reason");
  (ctx.state.shiftCarry ??= []).push({ driverId: ctx.by, parcelIds: ids, until: carry.until, reason, at: ctx.at });
  ctx.audit("user", ctx.by, undefined, ids.join(", ") + " · " + carry.until);
}

export function carryFor(state: AppState, actor: Actor, now: Date) {
  const u = active(state, actor);
  if (!u) return [];
  const today = dayOf(now);
  const last = new Map<string, NonNullable<AppState["shiftCarry"]>[number]>();
  for (const entry of state.shiftCarry ?? []) for (const id of entry.parcelIds) last.set(id, entry);
  return state.parcels.flatMap(p => {
    const entry = last.get(p.id);
    if (!entry || !managesArea(u, p.buyer.areaId) || !onBoard(p, entry.driverId) ||
        p.holderSince > entry.at) return [];
    const driver = state.users.find(user => user.id === entry.driverId);
    return [{ id: p.id, driver: driver?.name, until: entry.until, due: today >= entry.until, reason: entry.reason }];
  }).sort((a, b) => a.until.localeCompare(b.until));
}
