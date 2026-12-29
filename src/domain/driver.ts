import { has } from "./access";
import { fail, movable, required, status, type Context, type Handlers } from "./context";
import { collect, handOver } from "./entries";
import { shiftAmounts } from "./money";
import { goOffline } from "./online";
import { checkUpdate, shareUpdate } from "./driverChat";
import { deliveryPlan } from "./optimize";
import { runFor } from "./runs";
import { dayOf, nextStep, validPoint } from "./rules";
import { shopTown } from "./shop";
import { closeCustody } from "./shift";
import type { FailureOwner, FailureReason, Parcel, ReceiptInput } from "./types";

function courier(ctx: Context, p: Parcel) {
  return p.assignee?.kind === "carrier" ? "carrier" : ctx.by;
}

// Recheck the latest buyer/merchant request even when a driver has an old stop open.
function checkStop(p: Parcel) {
  movable(p);
  if (nextStep(p) === "decide") fail("on_hold", undefined, p.id);
}

export function pickedUp(ctx: Context, p: Parcel, at = ctx.at) {
  status(p, "confirmed");
  checkStop(p);
  if (!p.assignee) fail("wrong_status");
  p.status = "picked_up";
  p.pickedUpAt = at;
  ctx.event(p, "picked_up", { at, by: courier(ctx, p), place: shopTown(ctx, p), holder: p.assignee });
}

export function depart(ctx: Context, p: Parcel, at = ctx.at) {
  status(p, "picked_up");
  checkStop(p);
  if (!p.assignee) fail("wrong_status");
  const place = p.retryUsed ? p.buyer.locality : shopTown(ctx, p);
  p.status = "out_for_delivery";
  ctx.event(p, "out_for_delivery", { at, by: courier(ctx, p), place, holder: p.assignee });
  ctx.notify(p, "buyer_out_for_delivery", "buyer");
}

export function deliver(ctx: Context, p: Parcel, signedBy: string, signaturePath: string,
                        receipt?: ReceiptInput, partReason?: string, importedAt?: string) {
  status(p, "out_for_delivery");
  checkStop(p);
  if (!signedBy?.trim() || (!importedAt && !signaturePath?.trim())) fail("signature_required",
    signedBy?.trim() ? "signaturePath" : "signedBy");
  const at = importedAt ?? ctx.at;
  if (!receipt) fail("receipt_required");
  p.status = "delivered";
  p.deliveredAt = at;
  p.proof = { at, signedBy: signedBy.trim(), signaturePath };
  ctx.event(p, "delivered", { at, by: courier(ctx, p), place: p.buyer.locality, holder: { kind: "buyer" } });
  collect(ctx, p, receipt, false, false, partReason, at);
  ctx.notify(p, "delivered_buyer", "buyer", ctx.localTime(at));
  ctx.notify(p, "delivered_shop", "shop", { signedBy: p.proof.signedBy, ...ctx.localTime(at) });
}

export function failure(ctx: Context, p: Parcel, reason: FailureReason, owner: FailureOwner,
                        note?: string, at = ctx.at) {
  status(p, "out_for_delivery");
  required(reason, "reason");
  required(owner, "owner");
  const by = courier(ctx, p);
  p.status = "attempt_failed";
  p.attempts.push({ at, by, reason, owner, note });
  ctx.event(p, "attempt_failed", { at, by, note });
  if (reason === "buyer_refused" && p.hold?.reason !== "buyer_refused") {
    p.hold = { at, by, reason };
    ctx.event(p, "hold_placed", { at, by });
  }
  ctx.delay(p, reason, owner);
}

export function returned(ctx: Context, p: Parcel, receivedBy: string, at = ctx.at) {
  status(p, "returning");
  p.status = "returned";
  p.returnedTo = { name: required(receivedBy, "receivedBy"), at };
  p.inspectionPending = true;
  p.hold = null;
  p.returnFeeAgorot = ctx.state.settings.returnFeeAgorot;
  ctx.event(p, "returned", { at, by: courier(ctx, p), place: shopTown(ctx, p), holder: { kind: "shop" } });
  if (p.returnFeeAgorot) {
    ctx.money(p, "reconciled", -p.returnFeeAgorot);
    // A signed carrier return earns its fee without a receipt or bank transfer.
    if (p.assignee?.kind === "carrier") {
      ctx.state.remittances.push({
        id: ctx.env.newId(), source: p.assignee, parcelIds: [p.id], entryIds: [],
        driverFees: [{ parcelId: p.id, amountAgorot: p.returnFeeAgorot }], driverOwedAgorot: p.returnFeeAgorot,
        expectedAgorot: 0, receivedAgorot: 0, status: "matched",
        createdAt: ctx.at, day: dayOf(new Date(ctx.at)), createdBy: ctx.by,
      });
    }
  }
  ctx.notify(p, "returned_shop", "shop", { receivedBy, ...ctx.localTime(at) });
}

function stopSharing(ctx: Context) {
  ctx.state.driverLocations = ctx.state.driverLocations.filter(l => l.userId !== ctx.by);
}

export const driver = {
  optimizeRoute(ctx, { expected }) {
    const now = new Date(ctx.at);
    const run = runFor(ctx.state, { kind: "user", userId: ctx.by }, ctx.by, dayOf(now), now);
    const plan = run && deliveryPlan(run);
    if (expected && (!plan || expected.length !== plan.order.length ||
      plan.order.some((p, i) => p.id !== expected[i]))) fail("wrong_status");
    ctx.audit("user", ctx.by);
    if (plan && plan.after < plan.before) {
      plan.order.forEach((p, i) => { ctx.parcel(p.id).stopOrder = plan.slots[i]; });
    }
  },
  markPickedUp(ctx, { parcelId }) { pickedUp(ctx, ctx.parcel(parcelId)); },
  startDelivery(ctx, { parcelIds }) {
    for (const p of ctx.parcels(parcelIds)) depart(ctx, p);
  },
  completeDelivery(ctx, c) {
    deliver(ctx, ctx.parcel(c.parcelId), c.signedBy, c.signaturePath, c.receipt, c.partReason);
  },
  reportFailure(ctx, c) { failure(ctx, ctx.parcel(c.parcelId), c.reason, c.owner, c.note); },
  handBackReturn(ctx, c) { returned(ctx, ctx.parcel(c.parcelId), c.receivedBy); },
  recordPayment(ctx, { parcelId, receipt, partReason }) {
    const p = ctx.parcel(parcelId);
    status(p, "delivered");
    collect(ctx, p, receipt, true, has(ctx.user, "finance", "owner"), partReason);
  },
  endShift(ctx, { countedAgorot, note, carry }) {
    closeCustody(ctx, carry);
    const source = { kind: "driver", userId: ctx.by } as const;
    // Electronic payments went to the bank, not the driver's pocket. Finance matches them on their own.
    const shift = shiftAmounts(ctx.state, ctx.by);
    let feeBankId;
    if (shift.electronicAgorot) {
      feeBankId = handOver(ctx, source, ctx.state.parcels, shift.electronicAgorot, undefined, undefined, "electronic",
        shift.totalAgorot ? undefined : shift);
    }
    if (shift.totalAgorot || !shift.electronicAgorot) {
      handOver(ctx, source, ctx.state.parcels, countedAgorot, note, undefined, "cash", shift, feeBankId);
    } else if (countedAgorot !== 0) fail("nothing_to_hand_over");
    stopSharing(ctx);
    goOffline(ctx.user);
  },
  shareLocation(ctx, { at, source }) {
    if (!validPoint(at)) fail("missing_field", "at");
    stopSharing(ctx);
    ctx.state.driverLocations.push({ lat: at.lat, lng: at.lng, source, userId: ctx.by, at: ctx.at });
  },
  stopSharingLocation(ctx) { stopSharing(ctx); },
  sendDriverUpdate(ctx, { parcelIds, update }) {
    const { kind, minutesLate } = update;
    checkUpdate(update);
    const values: Record<string, string> = { kind };
    if (minutesLate !== undefined) values.minutesLate = String(minutesLate);
    for (const p of ctx.parcels(parcelIds)) {
      status(p, "picked_up", "out_for_delivery");
      if (p.history.some(e => e.update?.kind === kind && e.update.minutesLate === minutesLate &&
        Date.parse(ctx.at) - Date.parse(e.at) < 120000)) continue;
      ctx.event(p, "driver_update", { update: { kind, minutesLate } });
      shareUpdate(ctx, p, update);
      ctx.notify(p, "driver_update_buyer", "buyer", values);
      ctx.notify(p, "driver_update_dispatch", "dispatch", values);
    }
    if (!ctx.changed.size) ctx.ignored = true;
  },
} satisfies Partial<Handlers>;
