import type { Balance } from "./api";
import type { MoneyEntry, MoneyStatus, Parcel, Payout, PayoutLine, Settings } from "./types";
import { dayOf } from "./rules";

export function signed(e: MoneyEntry) {
  return e.kind === "payment" ? e.amountAgorot : -e.amountAgorot;
}

export function balanceOf(p: Parcel): Balance {
  const dueAgorot = p.amountDueAgorot;
  let paidAgorot = 0, refundedAgorot = 0;
  for (const e of p.entries) {
    if (e.kind === "payment") paidAgorot += e.amountAgorot;
    else refundedAgorot += e.amountAgorot;
  }
  const waivedAgorot = p.balanceWaived?.amountAgorot ?? 0;
  // A refund is money returned, never a new debt.
  const closed = ["cancelled", "returning", "returned"].includes(p.status);
  const balanceAgorot = closed ? 0 : Math.max(0, dueAgorot - paidAgorot - waivedAgorot);
  return { dueAgorot, paidAgorot, refundedAgorot, waivedAgorot, balanceAgorot };
}

export function moneyStatus(p: Parcel, payouts: Payout[]): MoneyStatus {
  if (p.status === "cancelled" || (p.status === "returned" && !p.returnFeeAgorot)) return "closed";
  if (p.status !== "delivered" && p.status !== "returned") {
    return p.payment === "prepaid" ? "nothing_to_collect" : "to_collect";
  }
  const b = balanceOf(p);
  if (b.balanceAgorot) return "part_paid";
  if (b.paidAgorot && b.refundedAgorot === b.paidAgorot) return "refunded";
  if (!p.entries.length) {
    // Prepaid deliveries and charged returns only have a fee line.
    if (!p.feePayoutId) return "reconciled";
    return payouts.find(x => x.id === p.feePayoutId)?.status === "paid" ? "paid" : "in_payout";
  }
  const stages = new Set(p.entries.map(e => e.stage));
  if (stages.has("held") || stages.has("handed_over")) return "collected";
  if (stages.has("short")) return "short";
  if (stages.has("reconciled")) return "reconciled";
  if (stages.has("in_payout")) return "in_payout";
  return "paid";
}

export function feeDue(p: Parcel) {
  return p.status === "delivered" ? p.feeAgorot : p.status === "returned" ? p.returnFeeAgorot : 0;
}

export function payoutLineFor(p: Parcel): PayoutLine {
  const entries = p.entries.filter(e => e.stage === "reconciled");
  const collectedAgorot = entries.reduce((sum, e) => sum + signed(e), 0);
  const feeAgorot = p.feePayoutId ? 0 : feeDue(p);
  return { parcelId: p.id, entryIds: entries.map(e => e.id), collectedAgorot, feeAgorot,
    netAgorot: collectedAgorot - feeAgorot };
}

export function payable(p: Parcel) {
  if (p.status === "returned") return !p.feePayoutId && p.returnFeeAgorot > 0;
  return p.status === "delivered" && (p.entries.some(e => e.stage === "reconciled") ||
    (p.payment === "prepaid" && !p.feePayoutId));
}

// A fee leaves this total when its batch is paid, even if a later refund arrives.
export function outstanding(p: Parcel) {
  const entries = p.entries.filter(e => e.stage !== "settled");
  const feePaid = p.feePayoutId && !entries.some(e => e.payoutId === p.feePayoutId) &&
    (p.entries.length || p.money === "paid");
  return entries.reduce((sum, e) => sum + signed(e), 0) - (feePaid ? 0 : feeDue(p));
}

export function isOverdue(p: Parcel, settings: Settings, now: Date) {
  if (!p.deliveredAt || p.status !== "delivered" || outstanding(p) <= 0) return false;
  // Calendar days survive local clock changes.
  const days = (Date.parse(dayOf(now)) - Date.parse(dayOf(new Date(p.deliveredAt)))) / 86400000;
  return days > settings.payoutDueDays;
}
