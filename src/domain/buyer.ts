import { fail, required, type Context, type Handlers } from "./context";
import { shareDeliveryPin } from "./deliveryPin";
import { isDay } from "./rules";
import type { HoldReason, Issue, Parcel } from "./types";

export function canReply(p: Parcel) {
  return ["confirmed", "picked_up", "out_for_delivery", "attempt_failed"].includes(p.status)
    && p.buyerReply.state !== "refused";
}

function replying(ctx: Context) {
  const p = ctx.buyerParcel;
  return canReply(p) ? p : fail("wrong_status");
}

export function hold(ctx: Context, p: Parcel, reason: HoldReason, note?: string) {
  p.hold = { reason, note, at: ctx.at, by: ctx.by };
  ctx.event(p, "hold_placed", { note });
  ctx.delay(p, reason, "dispatch");
}

function feedback(ctx: Context) {
  const token = ctx.buyerParcel.buyerToken;
  const list = ctx.state.feedback ??= [];
  const existing = list.find(item => item.token === token);
  if (existing) return existing;
  const entry: (typeof list)[number] = { token, complaints: [] };
  list.push(entry);
  return entry;
}

function sendToSupport(ctx: Context, kind: Issue["kind"], note: string) {
  const p = ctx.buyerParcel;
  const record = feedback(ctx);
  const ids = kind === "help" ? (record.support ??= []) : record.complaints;
  if (ctx.state.issues.some(i => ids.includes(i.id) && i.status === "open")) fail("wrong_status");
  const id = ctx.env.newId();
  ctx.state.issues.push({ id, parcelId: p.id, kind, topic: "other", note: required(note, "note"),
    openedBy: "buyer", openedAt: ctx.at, status: "open" });
  ids.push(id);
  ctx.audit("issue", id);
  ctx.event(p, "issue_opened");
}

export const buyer = {
  buyerSupport(ctx, { note }) {
    sendToSupport(ctx, "help", note);
  },
  buyerComplaint(ctx, { note }) {
    sendToSupport(ctx, "claim", note);
  },
  buyerRating(ctx, { stars }) {
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) fail("missing_field", "stars");
    const record = feedback(ctx);
    ctx.audit("parcel", ctx.buyerParcel.id, record.stars?.toString(), stars.toString());
    record.stars = stars;
    record.ratedAt = ctx.at;
  },
  buyerConfirm(ctx) {
    const p = replying(ctx);
    p.buyerReply = { state: "confirmed", at: ctx.at };
    ctx.event(p, "buyer_confirmed");
  },
  buyerDirections(ctx, command) {
    const p = replying(ctx);
    if ("mapPin" in command) return shareDeliveryPin(ctx, p, command.driverKey, command.mapPin);
    p.buyer.landmark = required(command.landmark, "landmark");
    ctx.event(p, "buyer_directions");
  },
  buyerReschedule(ctx, { preferredDay, note }) {
    const p = replying(ctx);
    if (!isDay(preferredDay)) fail("missing_field", "preferredDay");
    if (preferredDay < ctx.localTime().day) fail("wrong_status", "preferredDay");
    p.buyerReply = { state: "reschedule_requested", at: ctx.at, preferredDay, note };
    ctx.event(p, "buyer_reschedule", { note });
  },
  buyerRefuse(ctx, { reason }) {
    const p = replying(ctx);
    p.buyerReply = { state: "refused", at: ctx.at, reason: required(reason, "reason") };
    ctx.event(p, "buyer_refused");
    hold(ctx, p, "buyer_refused");
  },
} satisfies Partial<Handlers>;
