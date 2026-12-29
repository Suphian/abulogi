import type { Balance, TrackEvent } from "./api";
import type { Agorot, MoneyEntry, MoneyStatus, Parcel, Payout, PayoutLine, Settings } from "./types";
import { dayOf } from "./rules";

// Temporary until the money changes land.
export function pricesFor(itemAgorot: Agorot, feeAgorot: Agorot, settings: Settings):
  { amountDueAgorot: Agorot; feeAgorot: Agorot; serviceFeeAgorot: Agorot } {
  const amountDueAgorot = itemAgorot + feeAgorot;
  return { amountDueAgorot, feeAgorot, serviceFeeAgorot: Math.round(amountDueAgorot * settings.serviceFeeBps / 10000) };
}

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

/** What the buyer paid is independent of reconciliation and shop payouts. */
export function buyerPayment(p: Parcel) {
  const b = balanceOf(p);
  if (p.payment === "prepaid") return { status: "paid_to_shop" } as const;
  if (b.refundedAgorot) return { status: "refunded", amount: b.refundedAgorot } as const;
  if (b.waivedAgorot) return { status: "waived", amount: b.waivedAgorot } as const;
  if (b.paidAgorot >= b.dueAgorot && b.paidAgorot) return { status: "paid", amount: b.paidAgorot } as const;
  if (b.paidAgorot) return { status: "part_paid", amount: b.paidAgorot, total: b.dueAgorot } as const;
  if (b.balanceAgorot) return { status: "unpaid", amount: b.balanceAgorot } as const;
  return { status: "nothing_due" } as const;
}

/** Only use entries visible to this reader. A refund never reopens a balance. */
export function paymentSteps(p: Parcel, canForecast: boolean): TrackEvent[] {
  if (p.payment === "prepaid") return [{ id: "prepaid", type: "paid_to_shop", at: p.createdAt }];
  const steps: TrackEvent[] = [];
  let paid = 0;
  for (const entry of [...p.entries].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
    const { at, amountAgorot } = entry;
    const id = "payment-" + steps.length;
    if (entry.kind === "refund") {
      steps.push({ id, at, type: "refunded", amountAgorot });
    } else {
      paid += amountAgorot;
      steps.push(paid >= p.amountDueAgorot
        ? { id, at, type: "paid", amountAgorot: paid }
        : { id, at, type: "part_paid", amountAgorot });
    }
  }
  const { balanceAgorot } = balanceOf(p);
  if (canForecast && balanceAgorot) {
    steps.push({ id: "payment-due", at: null, type: "payment_due", amountAgorot: balanceAgorot });
  }
  return steps;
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
