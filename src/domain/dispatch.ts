import { assigned, has, inArea } from "./access";
import { hold } from "./buyer";
import { checkWindow, fail, movable, required, status, windowText, type Context, type Handlers } from "./context";
import { isOpen } from "./rules";
import { shopTown } from "./shop";
import type { Parcel } from "./types";

function driver(ctx: Context, id: string) {
  const u = ctx.state.users.find(u => u.id === id && has(u, "driver") && u.status === "active");
  if (!u || (u.areaIds?.length && !u.areaIds.some(a => has(ctx.user, "owner") || inArea(ctx.user, a)))) {
    fail("not_found");
  }
  return u;
}

function lift(ctx: Context, p: Parcel) {
  if (!p.hold) fail("wrong_status");
  if (p.hold.reason === "buyer_refused") p.buyerReply = { state: "waiting" };
  p.hold = null;
  ctx.event(p, "hold_lifted");
}

export const dispatch = {
  confirmParcel(ctx, { parcelId, window }) {
    const p = ctx.parcel(parcelId);
    status(p, "submitted");
    checkWindow(ctx, p, window);
    p.status = "confirmed";
    p.window = window;
    ctx.event(p, "confirmed", { place: shopTown(ctx, p) });
    ctx.notify(p, "pickup_accepted", "shop", { label: p.id });
    ctx.notify(p, "buyer_confirm_request", "buyer");
  },
  changeWindow(ctx, { parcelId, window }) {
    const p = ctx.parcel(parcelId);
    status(p, "confirmed", "picked_up", "out_for_delivery");
    checkWindow(ctx, p, window);
    p.window = window;
    if (p.buyerReply.state !== "refused") p.buyerReply = { state: "waiting" };
    ctx.event(p, "window_changed");
    ctx.notify(p, "buyer_confirm_request", "buyer");
  },
  assignParcels(ctx, { parcelIds, assignee }) {
    const parcels = ctx.parcels(parcelIds);
    const u = assignee.kind === "driver" ? driver(ctx, assignee.userId) : null;
    const stops = ctx.state.parcels.filter(p => u && assigned(p, u.id) && isOpen(p) && !parcels.includes(p));
    if (u && stops.length + parcels.length > (u.maxStops ?? Infinity)) fail("driver_full");
    let order = Math.max(0, ...stops.map(p => p.stopOrder ?? 0));
    for (const p of parcels) {
      if (p.holder.kind === "shop") status(p, "confirmed");
      else if (p.holder.kind === "hub") status(p, "picked_up", "attempt_failed", "returning");
      else fail("wrong_status", undefined, p.id);
      if (u && !inArea(u, p.buyer.areaId)) fail("area_unavailable");
      p.assignee = assignee;
      p.stopOrder = u ? ++order : null;
      ctx.event(p, "assigned");
    }
    if (u) ctx.send("driver_assigned", { kind: "driver", name: u.name.en, address: u.phone ?? u.id },
      { parcelIds: parcelIds.join(", "), count: String(parcels.length),
        windows: parcels.map(p => windowText(p.window)).join(", ") });
  },
  reorderStops(ctx, { driverId, parcelIds }) {
    driver(ctx, driverId);
    const parcels = ctx.parcels(parcelIds);
    // Keep slots belonging to another area or an omitted stop in place.
    const slots = parcels.map(p => p.stopOrder ?? 0).sort((a, b) => a - b);
    parcels.forEach((p, i) => {
      if (!assigned(p, driverId)) fail("not_found");
      if (!isOpen(p)) fail("wrong_status");
      p.stopOrder = slots[i];
      ctx.event(p, "assigned");
    });
  },
  placeHold(ctx, { parcelId, reason, note }) {
    const p = ctx.parcel(parcelId);
    if (!isOpen(p) || p.hold) fail("wrong_status");
    required(reason, "reason");
    hold(ctx, p, reason, note);
  },
  liftHold(ctx, { parcelId }) {
    const p = ctx.parcel(parcelId);
    const paused = ctx.area(p.buyer.areaId).paused;
    if (paused && p.hold?.reason === "area_paused") fail("on_hold");
    lift(ctx, p);
    if (paused) hold(ctx, p, "area_paused", paused.reason);
  },
  logContact(ctx, { parcelId, who, note }) {
    ctx.event(ctx.parcel(parcelId), "contacted", { note: who + " " + required(note, "note") });
  },
  scheduleRetry(ctx, { parcelId, window, buyerAgreed }) {
    const p = ctx.parcel(parcelId);
    status(p, "attempt_failed");
    movable(p);
    if (p.retryUsed) fail("retry_used");
    if (!buyerAgreed) fail("buyer_not_agreed");
    checkWindow(ctx, p, window);
    if (windowText(p.window) === windowText(window)) fail("missing_field", "window");
    p.status = "picked_up";
    p.window = window;
    p.retryUsed = true;
    p.buyerReply = { state: "confirmed", at: ctx.at };
    ctx.event(p, "retry_scheduled");
    ctx.notify(p, "retry_buyer", "buyer");
  },
  startReturn(ctx, { parcelId, reason }) {
    const p = ctx.parcel(parcelId);
    status(p, "picked_up", "out_for_delivery", "attempt_failed");
    p.status = "returning";
    p.hold = null;
    ctx.event(p, "return_started", { note: required(reason, "reason") });
  },
  resolveIssue(ctx, { issueId, resolution }) {
    const issue = ctx.state.issues.find(i => i.id === issueId) ?? fail("not_found");
    const p = ctx.parcel(issue.parcelId);
    if (issue.status !== "open") fail("wrong_status");
    issue.status = "resolved";
    issue.resolvedAt = ctx.at;
    issue.resolvedBy = ctx.by;
    issue.resolution = required(resolution, "resolution");
    ctx.audit("issue", issueId);
    ctx.event(p, "issue_resolved");
  },
  pauseArea(ctx, { areaId, reason }) {
    const area = ctx.area(areaId);
    if (area.paused) fail("wrong_status");
    area.paused = { at: ctx.at, by: ctx.by, reason: required(reason, "reason") };
    ctx.audit("area", area.id);
    for (const p of ctx.state.parcels) {
      // A prior hold must survive resuming the area.
      if (p.buyer.areaId === areaId && isOpen(p) && !p.hold) hold(ctx, p, "area_paused", reason);
    }
  },
  resumeArea(ctx, { areaId }) {
    const area = ctx.area(areaId);
    if (!area.paused) fail("wrong_status");
    area.paused = null;
    ctx.audit("area", area.id);
    for (const p of ctx.state.parcels) {
      if (p.buyer.areaId === areaId && p.hold?.reason === "area_paused") lift(ctx, p);
    }
  },
} satisfies Partial<Handlers>;
