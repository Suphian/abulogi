import { shopOf } from "./access";
import { isHeavy, maxWeightGrams } from "./box";
import { buyerContact } from "./contact";
import { fail, required, RuleError, status, type Context, type Handlers } from "./context";
import { fileParcel } from "./customers";
import { buyerKeys } from "./identity";
import { itemDue, pricesFor } from "./money";
import { choosePlace } from "./pickups";
import { dayOf, timeOf, isAmount, nextInvoiceNumber, normalized, validPoint, validWeight } from "./rules";
import { feeChanged, sendTracking } from "./trackingMessage";
import { newTrackingNumber } from "./trackingNumber";
import type { Area, Parcel, ParcelDraft } from "./types";
import { allowedVehicles, releaseMisfit, vehicleKinds } from "./vehicles";

function pickupWindow(now: number, pickupAt?: string) {
  const start = pickupAt === undefined ? now : Date.parse(pickupAt);
  if (!Number.isFinite(start) || start < now || start > now + 14 * 86400000) {
    fail("bad_pickup_time", "pickupAt");
  }
  const date = new Date(start), end = new Date(start + 3 * 3600000);
  const day = dayOf(date);
  return { day, from: timeOf(date), to: dayOf(end) === day ? timeOf(end) : "23:59" };
}

function carrying(draft: ParcelDraft) {
  if (draft.vehicles?.some(kind => !vehicleKinds.includes(kind))) fail("missing_field", "vehicles");
  return { vehicles: allowedVehicles(draft.vehicles, draft.size, isHeavy(draft)), fragile: draft.fragile || undefined };
}

// A new vehicle restriction is checked separately against the assigned driver.
function checkAgreement(p: Parcel, draft: ParcelDraft) {
  const { buyer } = draft;
  if (buyer.areaId !== p.buyer.areaId) fail("wrong_status", "areaId");
  if (buyer.locality?.en !== p.buyer.locality.en || buyer.locality?.ar !== p.buyer.locality.ar) {
    fail("wrong_status", "locality");
  }
  if (draft.pickupAt !== p.pickupAt) fail("wrong_status", "pickupAt");
  if (draft.size !== p.size) fail("wrong_status", "size");
  if (draft.weightGrams !== p.weightGrams) fail("wrong_status", "weightGrams");
  if (draft.payment !== p.payment) fail("wrong_status", "payment");
  if (draft.prepaidAgorot !== p.prepaidAgorot) fail("wrong_status", "prepaidAgorot");
  if (draft.itemAgorot !== itemDue(p)) fail("wrong_status", "itemAgorot");
  if (draft.feeAgorot !== p.feeAgorot) fail("wrong_status", "feeAgorot");
}

function validateBuyer(buyer: ParcelDraft["buyer"], areas: readonly Area[]) {
  const contact = buyerContact(buyer);
  const name = required(buyer.name, "name");
  const landmark = buyer.mapPin || buyer.general ? buyer.landmark.trim() : required(buyer.landmark, "landmark");
  required(buyer.locality?.en, "locality");
  required(buyer.locality?.ar, "locality");
  if (buyer.mapPin && !validPoint(buyer.mapPin)) fail("missing_field", "mapPin");
  if (buyer.general && !areas.find(a => a.id === buyer.areaId)?.localities.some(t =>
    t.en === buyer.locality.en && t.ar === buyer.locality.ar)) fail("area_unavailable", "locality");
  return { ...buyer, ...contact, name, landmark };
}

function validateSize({ size, weightGrams }: ParcelDraft) {
  if (!["small", "medium", "large"].includes(size)) fail("missing_field", "size");
  if (weightGrams === undefined || !validWeight(weightGrams)) fail("bad_weight", "weight");
  if (weightGrams > maxWeightGrams) fail("weight_over_limit", "weight");
}

/** Give feedback before the merchant advances. The final command checks the entire order again. */
export function parcelStepError(step: "route" | "parcel", draft: ParcelDraft, areas: readonly Area[], now: Date) {
  try {
    if (step === "route") {
      pickupWindow(now.getTime(), draft.pickupAt);
      validateBuyer(draft.buyer, areas);
    } else validateSize(draft);
  } catch (error) {
    if (error instanceof RuleError) return error.detail;
    throw error;
  }
}

function order(ctx: Context, draft: ParcelDraft, shopId: string, editing?: Parcel) {
  const { state } = ctx;
  // An edit keeps its number. A new parcel gets the next one, unless the shop typed its own.
  const invoiceNumber = editing?.invoiceNumber ?? (draft.invoiceNumber.trim() || nextInvoiceNumber(state.parcels, shopId));
  if (!editing && state.parcels.some(p => p.shopId === shopId && p.status !== "cancelled" &&
    normalized(p.invoiceNumber) === normalized(invoiceNumber))) fail("duplicate_invoice", "invoiceNumber");

  const { buyer, size, payment, itemAgorot, feeAgorot, pickupAt, weightGrams } = draft;
  const window = editing && pickupAt === editing.pickupAt ? editing.window : pickupWindow(Date.parse(ctx.at), pickupAt);
  const area = state.areas.find(a => a.id === buyer.areaId);
  if (!area?.active || area.paused) fail("area_unavailable", "areaId");
  const recipient = validateBuyer(buyer, state.areas);
  validateSize(draft);
  if (!isAmount(itemAgorot) || !(payment === "prepaid" ? itemAgorot === 0 : payment === "on_delivery" && itemAgorot > 0)) {
    fail("bad_amount", "itemAgorot");
  }
  if (!isAmount(feeAgorot) || !feeAgorot) fail("bad_amount", "feeAgorot");
  const serviceFeeBps = editing?.serviceFeeBps ?? state.settings.serviceFeeBps;
  const prices = pricesFor(itemAgorot, feeAgorot, { ...state.settings, serviceFeeBps });
  if (prices.amountDueAgorot > state.settings.maxAmountDueAgorot) {
    fail("amount_over_limit", feeAgorot >= state.settings.maxAmountDueAgorot ? "feeAgorot" : "itemAgorot");
  }
  if (draft.prepaidAgorot !== undefined && (payment !== "prepaid" || !isAmount(draft.prepaidAgorot))) {
    fail("bad_amount", "prepaidAgorot");
  }

  return { shopId, invoiceNumber, size,
    ...carrying(draft),
    prepaidAgorot: draft.prepaidAgorot,
    pickup: choosePlace(ctx, shopId, draft.pickup, editing),
    buyer: recipient, payment, serviceFeeBps, pickupAt, window, weightGrams, ...prices };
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
      createdAt: ctx.at, boardSince: ctx.at, status: "submitted", money: "to_collect", returnFeeAgorot: 0,
      hold: null, assignee: null, stopOrder: null,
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
  editParcel(ctx, { parcelId, draft, expectedFeeAgorot, ...choice }) {
    const p = ctx.parcel(parcelId);
    status(p, "submitted", "confirmed");
    const oldFee = p.feeAgorot;
    if (p.status === "submitted" && (expectedFeeAgorot !== undefined ? expectedFeeAgorot !== oldFee
      : p.raisedAt && draft.feeAgorot !== oldFee)) fail("fee_changed", "feeAgorot");
    // Keep trip fields omitted by older forms. Explicit changes still go through the agreement.
    const fields = { pickupAt: p.pickupAt, weightGrams: p.weightGrams, ...draft };
    // Corrections never re-price a confirmed trip.
    if (p.status === "confirmed") {
      checkAgreement(p, fields);
      choosePlace(ctx, p.shopId, fields.pickup, p);
    }
    const next = p.status === "confirmed"
      ? { buyer: validateBuyer(fields.buyer, ctx.state.areas), ...carrying(fields) }
      : order(ctx, fields, p.shopId, p);
    if (fields.feeAgorot > p.feeAgorot) ctx.feeRaised(p);
    // Whoever had a contact that was corrected or removed must lose the private link.
    const kept = buyerKeys(next.buyer);
    if (buyerKeys(p.buyer).some(key => !kept.includes(key))) {
      p.buyerToken = ctx.env.newId();
      delete p.deliveryPinId;
    }
    if (!next.buyer.general) delete p.deliveryPinId;
    const before = p.buyer;
    Object.assign(p, next);
    fileParcel(ctx, p, choice, before);
    p.buyerReply = { state: "waiting" };
    ctx.event(p, "edited");
    if (p.feeAgorot !== oldFee) feeChanged(ctx, p);
    releaseMisfit(ctx, p);
    if (p.status === "confirmed") ctx.notify(p, "buyer_confirm_request", "buyer");
  },
  cancelParcel(ctx, { parcelId, reason }) {
    const p = ctx.parcel(parcelId);
    status(p, "submitted", "confirmed");
    ctx.notifyCancellation(p);
    if (p.assignee?.kind === "driver") p.lastDriver = p.assignee.userId;
    p.status = "cancelled";
    p.assignee = null;
    p.stopOrder = null;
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
  openIssue(ctx, { parcelId, kind, topic, note }) {
    const p = ctx.parcel(parcelId);
    const id = ctx.env.newId();
    ctx.state.issues.push({ id, parcelId, kind, topic, note: required(note, "note"),
      openedBy: ctx.by, openedAt: ctx.at, status: "open" });
    ctx.audit("issue", id);
    ctx.event(p, "issue_opened");
  },
} satisfies Partial<Handlers>;
