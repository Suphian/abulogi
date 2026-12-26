import { inArea, shopOf } from "./access";
import { checkWindow, fail, required, status, type Context, type Handlers } from "./context";
import { feeFor, isAmount, mobile, normalized, validPoint } from "./rules";
import type { Parcel, ParcelDraft } from "./types";

function order(ctx: Context, draft: ParcelDraft, shopId: string, editing?: Parcel) {
  const { state } = ctx;
  const invoiceNumber = required(draft.invoiceNumber, "invoiceNumber");
  if (state.parcels.some(p => p.shopId === shopId && p !== editing && p.status !== "cancelled" &&
    normalized(p.invoiceNumber) === normalized(invoiceNumber))) fail("duplicate_invoice", "invoiceNumber");

  const { buyer, size, payment, amountDueAgorot } = draft;
  const area = state.areas.find(a => a.id === buyer.areaId);
  if (!area?.active || area.paused) fail("area_unavailable", "areaId");
  const phone = mobile(buyer.phone) ?? fail("bad_phone", "phone");
  const name = required(buyer.name, "name");
  const landmark = required(buyer.landmark, "landmark");
  required(buyer.locality?.en, "locality");
  required(buyer.locality?.ar, "locality");
  if (buyer.mapPin && !validPoint(buyer.mapPin)) fail("missing_field", "mapPin");
  if (!["small", "medium", "large"].includes(size)) fail("missing_field", "size");
  if (!isAmount(amountDueAgorot) ||
    !(payment === "prepaid" ? amountDueAgorot === 0 : payment === "on_delivery" && amountDueAgorot > 0)) {
    fail("bad_amount", "amountDueAgorot");
  }
  if (amountDueAgorot > state.settings.maxAmountDueAgorot) fail("amount_over_limit", "amountDueAgorot");

  if (editing?.window && area.id !== editing.buyer.areaId) {
    checkWindow(ctx, editing, editing.window, area.id);
    const a = editing.assignee;
    if (a?.kind === "driver" && !state.users.some(u => u.id === a.userId && inArea(u, area.id))) {
      fail("area_unavailable", "areaId");
    }
  }
  return { shopId, invoiceNumber, contents: required(draft.contents, "contents"), size,
    buyer: { ...buyer, phone, name, landmark }, payment, amountDueAgorot,
    feeAgorot: feeFor(area, size, state.settings) };
}

export function shopTown(ctx: Context, p: Parcel) {
  return ctx.state.shops.find(s => s.id === p.shopId)!.address;
}

export const shop = {
  saveStock(ctx, data) {
    const shopId = shopOf(ctx.state, ctx.user)?.id ?? fail("not_allowed");
    const sku = required(data.sku, "sku").toUpperCase();
    const name = required(data.name, "name");
    const { quantity, threshold } = data;
    if (![quantity, threshold].every(n => Number.isSafeInteger(n) && n >= 0)) fail("missing_field", "quantity");
    const stock = ctx.state.inventory ??= [];
    const item = stock.find(i => i.shopId === shopId && i.sku === sku);
    if (item?.quantity !== data.previous) fail("wrong_status", "sku");
    ctx.audit("shop", shopId, item?.quantity.toString(), sku + " · " + quantity);
    if (item) Object.assign(item, { name, quantity, threshold });
    else stock.push({ shopId, sku, name, quantity, threshold });
  },
  createParcel(ctx, { draft, submitKey }) {
    const { state } = ctx;
    const shopId = shopOf(state, ctx.user)?.id ?? fail("not_allowed");
    required(submitKey, "submitKey");
    if (state.parcels.some(p => p.shopId === shopId && p.submitKey === submitKey)) {
      ctx.ignored = true;
      return;
    }
    const p: Parcel = {
      ...order(ctx, draft, shopId), id: `ABU-${state.nextParcelNumber++}`, submitKey,
      createdAt: ctx.at, status: "submitted", money: "to_collect", returnFeeAgorot: 0,
      hold: null, window: null, pickupRequested: false, assignee: null, stopOrder: null,
      holder: { kind: "shop" }, holderSince: ctx.at,
      buyerToken: ctx.env.newId(), buyerReply: { state: "waiting" }, attempts: [], retryUsed: false,
      returnRequest: null, entries: [], balanceWaived: null, history: [],
    };
    state.parcels.push(p);
    ctx.event(p, "submitted", { place: shopTown(ctx, p), holder: p.holder });
  },
  editParcel(ctx, { parcelId, draft }) {
    const p = ctx.parcel(parcelId);
    status(p, "submitted", "confirmed");
    const next = order(ctx, draft, p.shopId, p);
    if (next.buyer.phone !== p.buyer.phone) p.buyerToken = ctx.env.newId();
    Object.assign(p, next);
    p.buyerReply = { state: "waiting" };
    ctx.event(p, "edited");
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
