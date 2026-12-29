import { assigned, canAssignDriver, currentBuyerIssue, inArea } from "./access";
import { hold } from "./buyer";
import { checkWindow, driverRecipient, fail, movable, required, status, uniqueIds, windowText, type Context, type Handlers } from "./context";
import { canReviseRoadStop, reviewedStops } from "./disruptions";
import { pickupOf } from "./pickups";
import { isCurrentPlan } from "./planner";
import { assignmentAllowed, isOpen } from "./rules";
import { shopTown } from "./shop";
import type { DeliveryWindow, Parcel, User } from "./types";
import { fits } from "./vehicles";

function driver(ctx: Context, id: string) {
  return ctx.state.users.find(u => u.id === id && canAssignDriver(ctx.user, u)) ?? fail("not_found");
}

/** Shared by manual assignments, day plans and a driver's offer acceptance. */
export function acceptPickup(ctx: Context, p: Parcel, assignee: NonNullable<Parcel["assignee"]>, order: number | null) {
  if (!assignmentAllowed(p)) fail("wrong_status", undefined, p.id);
  const first = p.status === "submitted";
  const changed = first || p.assignee?.kind !== assignee.kind ||
    (assignee.kind === "driver" && !assigned(p, assignee.userId));
  if (changed && !first) ctx.notifyCancellation(p);
  if (changed) delete p.deliveryPinId;
  p.assignee = assignee;
  p.stopOrder = order;
  p.status = "confirmed";
  if (first) {
    // Freeze even the fallback address, which the office can edit later.
    p.pickup ??= pickupOf(ctx.state, p);
    ctx.event(p, "confirmed", { place: shopTown(ctx, p) });
    ctx.notify(p, "buyer_confirm_request", "buyer");
  }
  if (changed) ctx.notify(p, "pickup_accepted", "shop", { pickupAt: p.pickupAt ?? "" });
}

function assign(ctx: Context, parcels: Parcel[], to: User | null, moving = new Set(parcels)) {
  const stops = to ? ctx.state.parcels.filter(p => assigned(p, to.id) && isOpen(p) && !moving.has(p)) : [];
  if (to && stops.length + parcels.length > (to.maxStops ?? Infinity)) fail("driver_full");
  let order = Math.max(0, ...stops.map(p => p.stopOrder ?? 0));
  for (const p of parcels) {
    if (to && !inArea(to, p.buyer.areaId)) fail("area_unavailable");
    if (to && !fits(to, p)) fail("vehicle_not_allowed", undefined, p.id);
    acceptPickup(ctx, p, to ? { kind: "driver", userId: to.id } : { kind: "carrier" }, to ? ++order : null);
  }
}

function reorder(driverId: string, parcels: Parcel[]) {
  // Keep slots belonging to another area or an omitted stop in place.
  const slots = parcels.map(p => p.stopOrder ?? 0).sort((a, b) => a - b);
  parcels.forEach((p, i) => {
    if (!assigned(p, driverId)) fail("not_found");
    if (!isOpen(p)) fail("wrong_status");
    p.stopOrder = slots[i];
  });
}

function notifyDriver(ctx: Context, u: User, parcels: Parcel[]) {
  ctx.send("driver_assigned", driverRecipient(u),
    { parcelIds: parcels.map(p => p.id).join(", "), count: String(parcels.length),
      windows: parcels.map(p => windowText(p.window)).join(", ") });
}

function notifyRun(ctx: Context, p: Parcel, template: "delivery_revised" | "road_held" | "road_resumed") {
  if (template !== "road_held") ctx.notify(p, template, "shop");
  if (template === "road_resumed") ctx.notify(p, template, "buyer");
  const to = p.assignee;
  if (to?.kind !== "driver") return;
  const user = ctx.state.users.find(u => u.id === to.userId && u.status === "active");
  if (!user) return;
  // Keep the same parcel/window pairing as driver assignments for scoped conversations.
  const window = windowText(p.window);
  ctx.send(template, driverRecipient(user),
    { parcelId: p.id, parcelIds: p.id, window, windows: window, count: "1" }, { parcelId: p.id });
}

function lift(ctx: Context, p: Parcel) {
  if (!p.hold) fail("wrong_status");
  if (p.hold.reason === "buyer_refused") p.buyerReply = { state: "waiting" };
  p.hold = null;
  ctx.event(p, "hold_lifted");
}

function reviseWindow(ctx: Context, p: Parcel, window: DeliveryWindow) {
  status(p, "confirmed", "picked_up", "out_for_delivery");
  checkWindow(ctx, p, window);
  p.window = window;
  if (p.buyerReply.state !== "refused") p.buyerReply = { state: "waiting" };
  ctx.event(p, "window_changed");
  ctx.notify(p, "buyer_confirm_request", "buyer");
  notifyRun(ctx, p, "delivery_revised");
}

function assignmentId(p: Parcel) {
  return p.history.findLast(e => e.type === "assigned")?.id;
}

/** Capture each assignment from the parcels shown when cancellation was opened. */
export function pickupCancellation(...parcels: Parcel[]) {
  return { type: "cancelPickup" as const, parcelIds: parcels.map(p => p.id),
    assignmentIds: Object.fromEntries(parcels.map(p => [p.id, assignmentId(p) ?? ""])) };
}

export const dispatch = {
  cancelPickup(ctx, { parcelIds, assignmentIds, reason }) {
    for (const p of ctx.parcels(parcelIds)) {
      status(p, "confirmed");
      if (!assignmentIds?.[p.id] || assignmentIds[p.id] !== assignmentId(p)) {
        fail("assignment_changed", undefined, p.id);
      }
      if (p.assignee?.kind === "driver") {
        const cancelled = p.cancelledDrivers ??= [];
        if (!cancelled.includes(p.assignee.userId)) cancelled.push(p.assignee.userId);
      }
      ctx.returnToBoard(p, "pickup_cancelled", reason?.trim() || undefined);
    }
  },
  changeWindow(ctx, { parcelId, window }) {
    reviseWindow(ctx, ctx.parcel(parcelId), window);
  },
  assignParcels(ctx, { parcelIds, assignee }) {
    const parcels = ctx.parcels(parcelIds);
    const u = assignee.kind === "driver" ? driver(ctx, assignee.userId) : null;
    assign(ctx, parcels, u);
    for (const p of parcels) ctx.event(p, "assigned");
    if (u) notifyDriver(ctx, u, parcels);
  },
  reorderStops(ctx, { driverId, parcelIds }) {
    driver(ctx, driverId);
    const parcels = ctx.parcels(parcelIds);
    reorder(driverId, parcels);
    for (const p of parcels) ctx.event(p, "assigned");
  },
  applyPlan(ctx, command) {
    const { runs } = command;
    const ids = runs.flatMap(r => r.parcelIds);
    if (ids.length) uniqueIds(ids);
    if (!isCurrentPlan(ctx.state, { kind: "user", userId: ctx.by }, command, new Date(ctx.at))) {
      fail("wrong_status", "plan");
    }

    // Count capacity after all transfers, even when both drivers started full.
    const routes = runs.map(({ driverId, parcelIds }) => {
      const user = driver(ctx, driverId);
      const parcels = parcelIds.map(id => ctx.parcel(id));
      return { user, parcels, incoming: parcels.filter(p => !assigned(p, driverId)) };
    });
    const moving = new Set(routes.flatMap(r => r.incoming));
    const outgoing = new Map<string, Parcel>();
    for (const p of moving) {
      if (p.assignee?.kind === "driver") outgoing.set(p.assignee.userId, p);
    }
    // Both ends of a transfer must be accepted, unless the former driver
    // can no longer be assigned a run by this dispatcher.
    for (const user of ctx.state.users) {
      if (outgoing.has(user.id) && canAssignDriver(ctx.user, user) && !routes.some(r => r.user.id === user.id)) {
        fail("wrong_status", "plan");
      }
    }
    for (const { user, parcels, incoming } of routes) {
      const before = parcels.map(p => p.stopOrder);
      if (incoming.length) assign(ctx, incoming, user, moving);
      reorder(user.id, parcels);
      const changed = parcels.filter((p, i) => moving.has(p) || p.stopOrder !== before[i]);
      // A run can lose its last stop. Only the receiving run logs the parcel event.
      const subject = changed[0] ?? outgoing.get(user.id);
      if (!subject) continue;
      for (const p of changed) ctx.event(p, "assigned");
      notifyDriver(ctx, user, parcels);
      ctx.writeAudit("assignParcels", { kind: "parcel", id: subject.id });
    }
    if (!ctx.changed.size) ctx.ignored = true;
  },
  placeHold(ctx, { parcelId, reason, note, review }) {
    if (review && reason !== "road_closed") fail("wrong_status", "review");
    const parcels = review ? reviewedStops(ctx, parcelId, review, false) : [ctx.parcel(parcelId)];
    required(reason, "reason");
    for (const p of parcels) {
      if (!isOpen(p) || p.hold) fail("wrong_status");
      hold(ctx, p, reason, note);
      if (reason === "road_closed") notifyRun(ctx, p, "road_held");
    }
  },
  liftHold(ctx, { parcelId, review }) {
    const parcels = review ? reviewedStops(ctx, parcelId, review, true) : [ctx.parcel(parcelId)];
    for (const p of parcels) {
      const paused = ctx.area(p.buyer.areaId).paused;
      const road = p.hold?.reason === "road_closed";
      if (paused && p.hold?.reason === "area_paused") fail("on_hold");
      if (review?.window && !canReviseRoadStop(p)) fail("wrong_status", "review", p.id);
      lift(ctx, p);
      if (paused) hold(ctx, p, "area_paused", paused.reason);
      else if (review?.window && windowText(p.window) !== windowText(review.window)) {
        reviseWindow(ctx, p, review.window);
        ctx.writeAudit("changeWindow", { kind: "parcel", id: p.id });
      } else if (road) notifyRun(ctx, p, "road_resumed");
    }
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
    notifyRun(ctx, p, "delivery_revised");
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
    if (currentBuyerIssue(ctx.state, issue)) ctx.notify(p, "support_reply_buyer", "buyer");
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
