import { inArea, shopOf } from "./access";
import { buyerContact } from "./contact";
import { checkWindow, fail, required, status, type Context, type Handlers } from "./context";
import { fileParcel } from "./customers";
import { buyerKeys } from "./identity";
import { choosePlace } from "./pickups";
import { feeFor, isAmount, nextInvoiceNumber, normalized, validPoint } from "./rules";
import { sendTracking } from "./trackingMessage";
import { newTrackingNumber } from "./trackingNumber";
import type { Parcel, ParcelDraft } from "./types";
import { allowedVehicles, releaseMisfit, vehicleKinds } from "./vehicles";

function order(ctx: Context, draft: ParcelDraft, shopId: string, editing?: Parcel) {
  const { state } = ctx;
  // An edit keeps its number. A new parcel gets the next one, unless the shop typed its own.
  const invoiceNumber = editing?.invoiceNumber ?? (draft.invoiceNumber.trim() || nextInvoiceNumber(state.parcels, shopId));
  if (!editing && state.parcels.some(p => p.shopId === shopId && p.status !== "cancelled" &&
    normalized(p.invoiceNumber) === normalized(invoiceNumber))) fail("duplicate_invoice", "invoiceNumber");

  const { buyer, size, payment, amountDueAgorot } = draft;
  const area = state.areas.find(a => a.id === buyer.areaId);
  if (!area?.active || area.paused) fail("area_unavailable", "areaId");
  const contact = buyerContact(buyer);
  const name = required(buyer.name, "name");
  const landmark = required(buyer.landmark, "landmark");
  required(buyer.locality?.en, "locality");
  required(buyer.locality?.ar, "locality");
  if (buyer.mapPin && !validPoint(buyer.mapPin)) fail("missing_field", "mapPin");
  if (!["small", "medium", "large"].includes(size)) fail("missing_field", "size");
  if (draft.vehicles?.some(kind => !vehicleKinds.includes(kind))) fail("missing_field", "vehicles");
  if (!isAmount(amountDueAgorot) ||
    !(payment === "prepaid" ? amountDueAgorot === 0 : payment === "on_delivery" && amountDueAgorot > 0)) {
    fail("bad_amount", "amountDueAgorot");
  }
  if (amountDueAgorot > state.settings.maxAmountDueAgorot) fail("amount_over_limit", "amountDueAgorot");
  if (draft.prepaidAgorot !== undefined && (payment !== "prepaid" || !isAmount(draft.prepaidAgorot))) {
    fail("bad_amount", "prepaidAgorot");
  }

  if (editing?.window && area.id !== editing.buyer.areaId) {
    checkWindow(ctx, editing, editing.window, area.id);
    const a = editing.assignee;
    if (a?.kind === "driver" && !state.users.some(u => u.id === a.userId && inArea(u, area.id))) {
      fail("area_unavailable", "areaId");
    }
  }
  return { shopId, invoiceNumber, contents: required(draft.contents, "contents"), size,
    vehicles: allowedVehicles(draft.vehicles, size, false), fragile: draft.fragile || undefined,
    prepaidAgorot: draft.prepaidAgorot,
    pickup: choosePlace(ctx, shopId, draft.pickup, editing),
    buyer: { ...buyer, ...contact, name, landmark }, payment, amountDueAgorot,
    feeAgorot: feeFor(area, size, state.settings) };
}

export function shopTown(ctx: Context, p: Parcel) {
  return ctx.state.shops.find(s => s.id === p.shopId)!.address;
}

export const shop = {
  inspectReturn(ctx, { parcelId, condition }) {
    const p = ctx.parcel(parcelId);
    status(p, "returned");
    if (!p.inspectionPending || !p.returnedTo || p.holder.kind !== "shop" ||
      ctx.state.returnInspections?.some(item => item.parcelId === parcelId)) fail("wrong_status");
    if (!["sellable", "damaged", "missing"].includes(condition)) fail("missing_field", "condition");
    p.inspectionPending = false;
    (ctx.state.returnInspections ??= []).push({ parcelId, condition, at: ctx.at, by: ctx.by });
    ctx.audit("parcel", parcelId, undefined, condition);
  },
  createParcel(ctx, { draft, submitKey, sendTracking: sending, ...choice }) {
    const { state } = ctx;
    const shopId = shopOf(state, ctx.user)?.id ?? fail("not_allowed");
    required(submitKey, "submitKey");
    if (state.parcels.some(p => p.shopId === shopId && p.submitKey === submitKey)) {
      ctx.ignored = true;
      return;
    }
    const buyerToken = ctx.env.newId();
    const p: Parcel = {
      ...order(ctx, draft, shopId), id: `ABU-${state.nextParcelNumber++}`, submitKey,
      createdAt: ctx.at, status: "submitted", money: "to_collect", returnFeeAgorot: 0,
      hold: null, window: null, pickupRequested: false, assignee: null, stopOrder: null,
      holder: { kind: "shop" }, holderSince: ctx.at,
      buyerToken, trackingNumber: newTrackingNumber(buyerToken, state.parcels),
      buyerReply: { state: "waiting" }, attempts: [], retryUsed: false,
      returnRequest: null, entries: [], balanceWaived: null, history: [],
    };
    state.parcels.push(p);
    fileParcel(ctx, p, choice);
    ctx.event(p, "submitted", { place: shopTown(ctx, p), holder: p.holder });
    if (sending) sendTracking(ctx, p);
  },
  editParcel(ctx, { parcelId, draft, ...choice }) {
    const p = ctx.parcel(parcelId);
    status(p, "submitted", "confirmed");
    const next = order(ctx, draft, p.shopId, p);
    // Whoever had a contact that was corrected or removed must lose the private link.
    const kept = buyerKeys(next.buyer);
    if (buyerKeys(p.buyer).some(key => !kept.includes(key))) p.buyerToken = ctx.env.newId();
    const before = p.buyer;
    Object.assign(p, next);
    fileParcel(ctx, p, choice, before);
    p.buyerReply = { state: "waiting" };
    ctx.event(p, "edited");
    releaseMisfit(ctx, p);
    if (p.window) ctx.notify(p, "buyer_confirm_request", "buyer");
  },
  cancelParcel(ctx, { parcelId, reason }) {
    const p = ctx.parcel(parcelId);
    status(p, "submitted", "confirmed");
    p.status = "cancelled";
    p.hold = null;
    ctx.event(p, "cancelled", { note: required(reason, "reason") });
  },
  requestReturn(ctx, { parcelId, reason }) {
    const p = ctx.parcel(parcelId);
    status(p, "picked_up", "out_for_delivery", "attempt_failed");
    if (p.returnRequest) fail("wrong_status");
    p.returnRequest = { at: ctx.at, by: ctx.by, reason: required(reason, "reason") };
    ctx.event(p, "return_requested", { note: reason });
  },
  requestPickup(ctx, { parcelIds }) {
    for (const p of ctx.parcels(parcelIds)) {
      status(p, "submitted", "confirmed");
      if (p.pickupRequested) fail("wrong_status");
      p.pickupRequested = true;
      ctx.event(p, "pickup_requested");
    }
  },
  openIssue(ctx, { parcelId, kind, topic, note }) {
    const p = ctx.parcel(parcelId);
    const id = ctx.env.newId();
    ctx.state.issues.push({ id, parcelId, kind, topic, note: required(note, "note"),
      openedBy: ctx.by, openedAt: ctx.at, status: "open" });
    ctx.audit("issue", id);
    ctx.event(p, "issue_opened");
  },
} satisfies Partial<Handlers>;
