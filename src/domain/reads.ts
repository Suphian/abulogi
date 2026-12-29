import { active, assigned, dispatchScope, has, inArea, seesDriver, seesParcel, seesShopMoney, shopOf } from "./access";
import type { BuyerView, DomainApi, ExceptionItem, TrackEvent } from "./api";
import { canReply } from "./buyer";
import { withDeliveryPin } from "./deliveryPin";
import { hideCopies, maskMessage, privateText, withoutContacts } from "./redaction";
import { balanceOf, driverPayFor, itemDue, payable, paymentSteps, receiptShare, shiftAmounts } from "./money";
import { phoneMatches } from "./phone";
import { dayOf, isOpen, lateSince, normalized } from "./rules";
import { trackingNumberFrom } from "./trackingNumber";
import type { Actor, AppState, Buyer, MoneyEntry, Parcel, User } from "./types";

function driverEntry(e: MoneyEntry): MoneyEntry {
  const { id, kind, amountAgorot, method, number, paper, at, by } = e;
  return { id, kind, amountAgorot, method, number, paper, at, by, stage: "held" };
}

const needsBuyer = (p: Parcel, driverId: string) =>
  assigned(p, driverId) && ["confirmed", "picked_up", "out_for_delivery"].includes(p.status);

/** Never a way to reach the recipient, and no name or door once the job doesn't need them. */
export function buyerForDriver(p: Parcel, driverId: string): Buyer {
  const buyer: Buyer = withoutContacts(p.buyer);
  if (needsBuyer(p, driverId)) return buyer;
  delete buyer.mapPin;
  return { ...buyer, name: "", landmark: "" };
}

// The recipient and staff can type a number that isn't on file.
function noteForDriver<T extends { note?: string }>(item: T): T {
  return item.note ? { ...item, note: maskMessage(item.note) } : item;
}

function replyForDriver(reply: Parcel["buyerReply"]) {
  return reply.state === "refused" ? { ...reply, reason: maskMessage(reply.reason) }
    : reply.state === "reschedule_requested" ? noteForDriver(reply) : reply;
}

export function forDriver(p: Parcel, driverId: string, state?: AppState): Parcel {
  if (state) p = withDeliveryPin(state, p, driverId);
  const result: Parcel = {
    ...p, buyer: buyerForDriver(p, driverId), buyerToken: "", trackingNumber: "", submitKey: "", serviceFeeBps: 0, serviceFeeAgorot: 0, returnFeeAgorot: 0,
    feeAgorot: assigned(p, driverId) ? p.feeAgorot : 0,
    collectionBalanceAgorot: balanceOf(p).balanceAgorot,
    entries: p.entries.filter(e => e.kind === "payment" && e.by === driverId).map(driverEntry),
    history: p.history.filter(e => e.track === "parcel" ||
      (e.by === driverId && ["payment_collected", "part_payment", "balance_paid"].includes(e.type))),
  };
  delete result.cancelledDrivers;
  delete result.feePayoutId;
  delete result.prepaidAgorot;
  delete result.contents;
  if (needsBuyer(p, driverId)) {
    result.buyerReply = replyForDriver(p.buyerReply);
    result.history = result.history.map(noteForDriver);
    result.attempts = p.attempts.map(noteForDriver);
    result.hold = p.hold && noteForDriver(p.hold);
    result.returnRequest = p.returnRequest && { ...p.returnRequest, reason: maskMessage(p.returnRequest.reason) };
  } else {
    result.buyerReply = { state: "waiting" };
    delete result.proof;
    result.history = result.history.map(withoutNote);
    result.attempts = p.attempts.map(withoutNote);
    result.hold = p.hold && withoutNote(p.hold);
    result.returnRequest = p.returnRequest && { ...p.returnRequest, reason: "" };
    result.balanceWaived = p.balanceWaived && { ...p.balanceWaived, reason: "" };
  }
  result.money = p.status === "cancelled" || p.status === "returned" ? "closed"
    : !result.entries.length ? "to_collect"
    : balanceOf(p).balanceAgorot ? "part_paid" : "collected";
  return hideCopies(result, [p.buyer]);
}

function withoutNote<T extends { note?: string }>(item: T) {
  const copy = { ...item };
  delete copy.note;
  return copy;
}

export function visible(p: Parcel, user: User, shopId = user.shopId, state?: AppState): Parcel {
  const own = has(user, "merchant") && shopId === p.shopId;
  if (p.prepaidAgorot !== undefined && !own) {
    p = { ...p };
    delete p.prepaidAgorot;
  }
  if (has(user, "dispatcher") && inArea(user, p.buyer.areaId)) return { ...p };
  if (has(user, "owner", "finance", "admin", "payout_approver")) return { ...p, buyerToken: "", trackingNumber: "" };
  if (own) {
    return { ...p, cancelledDrivers: undefined, buyerToken: "", hold: p.hold && withoutNote(p.hold),
      history: p.history.map(withoutNote), attempts: p.attempts.map(withoutNote),
      entries: p.entries.map(withoutNote), balanceWaived: p.balanceWaived && { ...p.balanceWaived, reason: "" } };
  }
  return forDriver(p, user.id, state);
}

export const parcelsFor: DomainApi["parcelsFor"] = (s, a) => {
  const u = active(s, a);
  const shopId = u && shopOf(s, u)?.id;
  return u ? s.parcels.filter(p => seesParcel(s, u, p)).map(p => visible(p, u, shopId ?? "", s)) : [];
};

export const parcelFor: DomainApi["parcelFor"] = (s, a, id) => {
  const u = active(s, a);
  const p = s.parcels.find(p => p.id === id);
  return p && u && seesParcel(s, u, p) ? visible(p, u, shopOf(s, u)?.id ?? "", s) : null;
};

export const searchParcels: DomainApi["searchParcels"] = (s, a, query) => {
  const text = normalized(query);
  // The number a recipient reads out over the phone, matched in full.
  const number = trackingNumberFrom(query);
  const tracked = number && s.parcels.find(p => p.trackingNumber === number)?.id;
  return parcelsFor(s, a).filter(({ id, invoiceNumber, buyer }) => id === tracked ||
    [id, invoiceNumber, buyer.name, buyer.email].some(value => value && normalized(value).includes(text)) ||
    phoneMatches(query, buyer.phone, buyer.whatsapp));
};

function track(p: Parcel, canForecast = true): TrackEvent[] {
  const safe = ["submitted", "confirmed", "window_changed", "picked_up",
    "pickup_cancelled", "out_for_delivery", "driver_update", "delivered", "attempt_failed",
    "retry_scheduled", "return_started", "returned", "cancelled"] as const;
  const events: TrackEvent[] = [];
  for (const { id, at, type, place, update } of p.history) {
    const step = safe.find(t => t === type);
    if (step) events.push({ id, at, type: step, place, update });
  }
  // Stable ties put prepayment immediately after submission and collection after delivery.
  if (p.payment === "prepaid") events.splice(events.findIndex(e => e.type === "submitted") + 1, 0,
    { id: "prepaid", type: "paid_to_shop", at: p.createdAt });
  events.push(...paymentSteps(p, canForecast));
  return events.sort((a, b) => (a.at ? Date.parse(a.at) : Infinity) - (b.at ? Date.parse(b.at) : Infinity));
}

export const trackFor: DomainApi["trackFor"] = (s, a, id) => {
  const original = s.parcels.find(p => p.id === id);
  if (!original) return [];
  if (a.kind === "buyer") return a.token && original.buyerToken === a.token ? privateText(s, a, track(original)) : [];
  const u = active(s, a);
  if (!u || !seesParcel(s, u, original)) return [];
  const p = visible(original, u, shopOf(s, u)?.id ?? "");
  // A driver's view omits office receipts. Never infer a balance from incomplete collections.
  const collections = (parcel: Parcel) => parcel.entries.filter(e => e.kind === "payment").length;
  // A filtered driver view can already be missing later office receipts.
  const seesFullBalance = p.collectionBalanceAgorot === undefined ||
    p.collectionBalanceAgorot === balanceOf({ ...p, collectionBalanceAgorot: undefined }).balanceAgorot;
  const events = track(p, seesFullBalance && collections(p) === collections(original));
  // History keeps the shop's own town, which is all a buyer may know. Staff see where it was collected.
  const place = p.pickup?.locality;
  return place ? events.map(e => e.type === "picked_up" ? { ...e, place } : e) : events;
};

export function buyerView(s: AppState, token: string): BuyerView | null {
  const p = s.parcels.find(p => token && p.buyerToken === token);
  if (!p) return null;
  const shop = s.shops.find(shop => shop.id === p.shopId);
  if (!shop) return null;
  const steps = track(p);
  const latest = steps.findLast(e => e.update);
  const { paidAgorot, refundedAgorot, balanceAgorot } = balanceOf(p);
  const feedback = s.feedback?.find(entry => entry.token === token);
  const requests = (ids?: string[]) => s.issues
    .filter(i => i.openedBy === "buyer" && i.parcelId === p.id && ids?.includes(i.id))
    .map(({ note, status, resolution, openedAt, resolvedAt }) => ({ note, status, resolution, openedAt, resolvedAt })).reverse();
  const complaints = requests(feedback?.complaints);
  const support = requests(feedback?.support);
  const alerts = s.messages.filter(m => m.to.kind === "buyer" && m.parcelId === p.id && m.link === "/b/" + token &&
    m.template !== "driver_message_buyer")
    .map(({ at, template, values }) => ({ at, template, values })).reverse();
  return privateText(s, { kind: "buyer", token }, { stars: feedback?.stars, complaints, support, alerts, parcelId: p.id, trackingNumber: p.trackingNumber, shopName: shop.name, weightGrams: p.weightGrams, status: p.status,
    size: p.size, onHold: !!p.hold, window: p.window, itemAgorot: itemDue(p), feeAgorot: p.feeAgorot,
    amountDueAgorot: p.amountDueAgorot, payment: p.payment,
    landmark: maskMessage(p.buyer.landmark), locality: p.buyer.locality, reply: p.buyerReply,
    supportPhone: s.settings.supportPhone, canReply: canReply(p), track: steps,
    latestUpdate: latest?.update && latest.at ? { update: latest.update, at: latest.at } : null,
    paidAgorot, refundedAgorot, balanceAgorot });
}

export const issuesFor: DomainApi["issuesFor"] = (s, a) => {
  const u = active(s, a);
  if (!u) return [];
  return s.issues.filter(i => {
    const p = s.parcels.find(p => p.id === i.parcelId);
    return p && (has(u, "admin") || dispatchScope(u, p.buyer.areaId) || (i.openedBy !== "buyer" && shopOf(s, u)?.id === p.shopId));
  });
};

export function exceptionsFor(s: AppState, a: Actor, now: Date) {
  const u = active(s, a);
  const items: ExceptionItem[] = [];
  if (!u || !has(u, "owner", "admin", "dispatcher")) return items;
  const issues = issuesFor(s, a);
  for (const parcel of parcelsFor(s, a)) {
    if (!has(u, "admin") && !dispatchScope(u, parcel.buyer.areaId)) continue;
    for (const issue of issues.filter(i => i.parcelId === parcel.id && i.status === "open")) {
      items.push({ kind: "issue", parcel, issue, since: issue.openedAt });
    }
    if (!isOpen(parcel)) continue;
    if (parcel.hold) items.push({ kind: "hold", parcel, since: parcel.hold.at });
    if (parcel.returnRequest && parcel.status !== "returning") {
      items.push({ kind: "return_requested", parcel, since: parcel.returnRequest.at });
    }
    if (parcel.status !== "returning" && parcel.buyerReply.state === "reschedule_requested") {
      items.push({ kind: "reschedule", parcel, since: parcel.buyerReply.at });
    }
    if (parcel.status === "attempt_failed") {
      items.push({ kind: "failed", parcel, since: parcel.attempts.at(-1)?.at ?? parcel.createdAt });
    }
    const since = lateSince(parcel, now);
    if (since) items.push({ kind: "late", parcel, since });
  }
  return items;
}

export const usersFor: DomainApi["usersFor"] = (s, a) => {
  const u = active(s, a);
  return has(u, "owner", "admin") ? s.users : u ? [u] : [];
};

export const shopsFor: DomainApi["shopsFor"] = (s, a) => {
  const u = active(s, a);
  if (!u) return [];
  if (has(u, "owner", "admin", "finance", "payout_approver")) return s.shops;
  const own = shopOf(s, u);
  return s.shops.flatMap(shop => {
    if (shop.id === own?.id) return [shop];
    if (s.parcels.some(p => p.shopId === shop.id && seesParcel(s, u, p))) {
      return [{ ...shop, payoutAccount: { bank: "", last4: "", updatedAt: "" }, pickupPlaces: undefined }];
    }
    return [];
  });
};

export const driversFor: DomainApi["driversFor"] = (s, a) => {
  const u = active(s, a);
  if (!u || !has(u, "admin", "owner", "dispatcher", "finance")) return [];
  const all = has(u, "admin", "owner", "finance");
  return s.users.filter(d => has(d, "driver") && d.status === "active" &&
    (all || !d.areaIds?.length || d.areaIds.some(id => inArea(u, id)))).map(d => ({ ...d, sessions: [] }));
};

export const driverLocationsFor: DomainApi["driverLocationsFor"] = (s, a) => {
  const u = active(s, a);
  return u ? s.driverLocations.filter(l => seesDriver(s, u, l.userId)) : [];
};

export const remittancesFor: DomainApi["remittancesFor"] = (s, a) =>
  has(active(s, a), "owner", "admin", "finance") ? s.remittances : [];

function handovers(state: AppState, userId: string) {
  return state.remittances
    .filter(r => r.source.kind === "driver" && r.source.userId === userId)
    .map(({ id, day, createdAt, method, expectedAgorot, receivedAgorot, status, entryIds, driverOwedAgorot, driverPaid }) =>
      ({ day, receipt: { id, createdAt, method, expectedAgorot, receivedAgorot, status, driverOwedAgorot,
        paid: !!driverPaid, entryIds: [...entryIds] } }));
}

/** Drivers can check their shift totals without seeing finance notes or other drivers' deposits. */
export function driverHandovers(state: DriverState, actor: Actor, day: string) {
  const user = active(state, actor);
  if (!user || !has(user, "driver")) return [];
  const rows = state.driverSummary?.userId === user.id ? state.driverSummary.handovers : handovers(state, user.id);
  return rows.filter(row => row.day === day).map(row => row.receipt);
}

export const payoutsFor: DomainApi["payoutsFor"] = (s, a) => {
  const u = active(s, a);
  return s.payouts.filter(batch => seesShopMoney(s, u, batch.shopId));
};

export const payableParcels: DomainApi["payableParcels"] = (s, a, shopId) => {
  if (!seesShopMoney(s, active(s, a), shopId)) return [];
  return parcelsFor(s, a).filter(p => p.shopId === shopId && payable(p));
};

// A receipt taken by the office can earn a driver money. Only send the resulting
// totals, not office receipt numbers, settlement records or commission amounts.
function earnings(state: AppState, userId: string) {
  const days: Record<string, number> = {};
  const byParcel: [string, number][] = [];
  function add(at: string, amount: number) {
    if (!amount) return;
    const day = dayOf(new Date(at));
    days[day] = (days[day] ?? 0) + amount;
  }
  for (const p of state.parcels) {
    if (!assigned(p, userId)) continue;
    if (p.returnedTo) add(p.returnedTo.at, p.returnFeeAgorot);
    let paid = 0;
    for (const entry of p.entries) {
      const share = receiptShare(p, entry, paid);
      paid = share.paid;
      add(entry.at, share.driver);
    }
    byParcel.push([p.id, driverPayFor(p, state.settings)]);
  }
  return { days, byParcel };
}

export function driverSummary(state: AppState, userId: string) {
  const held = state.parcels.flatMap(p => p.entries.filter(e => e.by === userId && e.stage === "held").map(e => e.id));
  return { userId, held, shift: shiftAmounts(state, userId), earnings: earnings(state, userId),
    handovers: handovers(state, userId) };
}

export type DriverState = AppState & { driverSummary?: ReturnType<typeof driverSummary> };

export const cashInHand: DomainApi["cashInHand"] = (s: DriverState, driverId) => {
  const d = active(s, { kind: "user", userId: driverId });
  const summary = s.driverSummary?.userId === driverId ? s.driverSummary : undefined;
  const held = summary && new Set(summary.held);
  const entries = !has(d, "driver") ? [] : s.parcels
    .flatMap(p => p.entries.filter(e => e.by === driverId && (held ? held.has(e.id) : e.stage === "held"))
      .map(entry => ({ parcel: forDriver(p, driverId), entry: driverEntry(entry) })));
  return { entries, ...(summary?.shift ?? shiftAmounts(s, has(d, "driver") ? driverId : "")) };
};

export function driverEarnings(state: DriverState, actor: Actor, day: string) {
  const user = active(state, actor);
  if (!user || !has(user, "driver")) return { todayAgorot: 0, byParcel: new Map<string, number>() };
  const earned = state.driverSummary?.userId === user.id ? state.driverSummary.earnings : earnings(state, user.id);
  return { todayAgorot: earned.days[day] ?? 0, byParcel: new Map(earned.byParcel) };
}

export const auditFor: DomainApi["auditFor"] = (s, a) => has(active(s, a), "owner", "admin") ? s.audit : [];
