import type { Balance, TrackEvent } from "./api";
import type { Agorot, AppState, MoneyEntry, MoneyStatus, Parcel, Payout, PayoutLine, Remittance, Settings } from "./types";
import { dayOf, nextStep } from "./rules";

// Round the cumulative amount once. Splitting a receipt must not create extra agorot.
function serviceCharge(amount: Agorot, bps: number) {
  return Math.floor(amount / 10000) * bps + Math.round((amount % 10000) * bps / 10000);
}

export function pricesFor(itemAgorot: Agorot, feeAgorot: Agorot, settings: Settings) {
  const amountDueAgorot = itemAgorot + feeAgorot;
  return { amountDueAgorot, feeAgorot, serviceFeeAgorot: serviceCharge(amountDueAgorot, settings.serviceFeeBps) };
}

export function itemDue(p: Parcel) {
  return p.amountDueAgorot - p.feeAgorot;
}

export function split(collectedAgorot: Agorot, feeAgorot: Agorot, serviceFeeAgorot: Agorot) {
  return { collectedAgorot, feeAgorot, serviceFeeAgorot, netAgorot: collectedAgorot - feeAgorot - serviceFeeAgorot };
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
  const balanceAgorot = closed ? 0 : p.collectionBalanceAgorot ?? Math.max(0, dueAgorot - paidAgorot - waivedAgorot);
  return { dueAgorot, paidAgorot, refundedAgorot, waivedAgorot, balanceAgorot };
}

/** Amount to collect at an active stop. Holds, decisions and returns have no collection. */
export function stopCollection(p: Parcel) {
  const step = nextStep(p);
  return step === "pick_up" || step === "start_delivery" || step === "deliver" ? balanceOf(p).balanceAgorot : 0;
}

/** What the buyer paid is independent of reconciliation and shop payouts. */
export function buyerPayment(p: Parcel) {
  const b = balanceOf(p);
  if (b.refundedAgorot) return { status: "refunded", amount: b.refundedAgorot } as const;
  if (b.waivedAgorot) return { status: "waived", amount: b.waivedAgorot } as const;
  if (b.paidAgorot >= b.dueAgorot && b.paidAgorot) return { status: "paid", amount: b.paidAgorot } as const;
  if (b.paidAgorot) return { status: "part_paid", amount: b.paidAgorot, total: b.dueAgorot } as const;
  if (b.balanceAgorot) return { status: "unpaid", amount: b.balanceAgorot } as const;
  return { status: "nothing_due" } as const;
}

/** Only use entries visible to this reader. A refund never reopens a balance. */
export function paymentSteps(p: Parcel, canForecast: boolean): TrackEvent[] {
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
    return "to_collect";
  }
  const b = balanceOf(p);
  if (b.balanceAgorot) return "part_paid";
  if (b.paidAgorot && b.refundedAgorot === b.paidAgorot) return "refunded";
  if (!p.entries.length) {
    // A charged return has no customer receipt.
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

// Use the same rounded increments for the ledger, driver earnings and payouts.
export function receiptShare(p: Parcel, e: MoneyEntry, before: Agorot) {
  const paid = before + (e.kind === "payment" ? e.amountAgorot : 0);
  const driver = Math.min(paid, p.feeAgorot) - Math.min(before, p.feeAgorot);
  const service = serviceCharge(paid, p.serviceFeeBps) - serviceCharge(before, p.serviceFeeBps);
  return { paid, driver, service };
}

// Allocate in receipt order, even if the bank matches a later installment first.
// Refunds reduce only the shop's share. A return is charged once without a receipt.
export function sharesFor(p: Parcel, include: (entry: MoneyEntry) => boolean = () => true, includeReturn = true) {
  if (p.status === "returned" && includeReturn) return split(0, p.returnFeeAgorot, 0);
  let paid = 0, collected = 0, driver = 0, service = 0;
  for (const e of p.entries) {
    const share = receiptShare(p, e, paid);
    paid = share.paid;
    if (!include(e)) continue;
    collected += signed(e);
    driver += share.driver;
    service += share.service;
  }
  return split(collected, driver, service);
}

export function shipmentAmounts(p: Parcel) {
  const back = p.status === "returning" || p.status === "returned";
  const open = !back && p.status !== "cancelled" && p.status !== "delivered";
  const amounts = open ? split(p.amountDueAgorot, p.feeAgorot, p.serviceFeeAgorot) : sharesFor(p);
  return { back, fee: amounts.feeAgorot, service: amounts.serviceFeeAgorot, net: amounts.netAgorot };
}

export function payoutLineFor(p: Parcel): PayoutLine {
  const ready = (e: MoneyEntry) => e.stage === "reconciled";
  return { parcelId: p.id, entryIds: p.entries.filter(ready).map(e => e.id),
    ...sharesFor(p, ready, !p.feePayoutId) };
}

export function payoutTotals(lines: PayoutLine[]) {
  const collectedAgorot = lines.reduce((sum, l) => sum + l.collectedAgorot, 0);
  const driverFeesAgorot = lines.reduce((sum, l) => sum + l.feeAgorot, 0);
  const serviceFeesAgorot = lines.reduce((sum, l) => sum + l.serviceFeeAgorot, 0);
  const feesAgorot = driverFeesAgorot + serviceFeesAgorot;
  return { collectedAgorot, driverFeesAgorot, serviceFeesAgorot, feesAgorot, netAgorot: collectedAgorot - feesAgorot };
}

export function payable(p: Parcel) {
  if (p.status === "returned") return !p.feePayoutId && p.returnFeeAgorot > 0;
  return p.status === "delivered" && p.entries.some(e => e.stage === "reconciled");
}

export function pendingAmount(p: Parcel) {
  return sharesFor(p, e => e.stage !== "in_payout" && e.stage !== "settled", !p.feePayoutId).netAgorot;
}

export function outstanding(p: Parcel) {
  return sharesFor(p, e => e.stage !== "settled", p.money !== "paid").netAgorot;
}

/** Show the agreed fee until handoff, then only what was earned. */
export function driverPayFor(p: Parcel, settings: Settings) {
  switch (p.status) {
    case "cancelled": return 0;
    case "returning": return settings.returnFeeAgorot;
    case "returned": case "delivered": return sharesFor(p).feeAgorot;
    default: return p.feeAgorot;
  }
}

// A fee can be earned without a cash receipt, including a signed return or an
// installment taken by finance. Subtract amounts already accounted for on earlier shifts.
export function shiftAmounts(state: AppState, driverId: string) {
  const accounted = new Map<string, number>();
  for (const r of state.remittances) {
    if (r.source.kind !== "driver" || r.source.userId !== driverId) continue;
    for (const fee of r.driverFees ?? []) {
      accounted.set(fee.parcelId, (accounted.get(fee.parcelId) ?? 0) + fee.amountAgorot);
    }
  }
  let totalAgorot = 0, electronicAgorot = 0, earnedAgorot = 0;
  const driverFees = [];
  for (const p of state.parcels) {
    for (const e of p.entries) {
      if (e.stage !== "held" || e.by !== driverId) continue;
      if (e.method === "cash") totalAgorot += e.amountAgorot;
      else electronicAgorot += e.amountAgorot;
    }
    if (p.assignee?.kind !== "driver" || p.assignee.userId !== driverId) continue;
    if (p.status !== "delivered" && p.status !== "returned") continue;
    const amountAgorot = driverPayFor(p, state.settings) - (accounted.get(p.id) ?? 0);
    if (amountAgorot > 0) {
      driverFees.push({ parcelId: p.id, amountAgorot });
      earnedAgorot += amountAgorot;
    }
  }
  const keepAgorot = Math.min(totalAgorot, earnedAgorot);
  return { totalAgorot, collectedAgorot: totalAgorot + electronicAgorot, electronicAgorot, earnedAgorot, driverFees, keepAgorot,
    handOverAgorot: totalAgorot - keepAgorot, driverOwedAgorot: earnedAgorot - keepAgorot };
}

export function canSettleFees(r: Remittance, remittances: Remittance[]) {
  return !!r.driverOwedAgorot && !r.driverPaid && r.status === "matched" &&
    (!r.feeBankId || remittances.some(bank => bank.id === r.feeBankId && bank.status === "matched"));
}

export function isOverdue(p: Parcel, settings: Settings, now: Date) {
  if (!p.deliveredAt || p.status !== "delivered" || outstanding(p) <= 0) return false;
  // Calendar days survive local clock changes.
  const days = (Date.parse(dayOf(now)) - Date.parse(dayOf(new Date(p.deliveredAt)))) / 86400000;
  return days > settings.payoutDueDays;
}

/** Only late proceeds count as overdue, but outstanding deductions apply at any age. */
export function overdueByShop(parcels: Parcel[], settings: Settings, now: Date) {
  const shops = new Map<string, { parcelIds: string[]; amountAgorot: number }>();
  for (const p of parcels) {
    const amount = outstanding(p);
    if (!amount || (amount > 0 && !isOverdue(p, settings, now))) continue;
    const due = shops.get(p.shopId) ?? { parcelIds: [], amountAgorot: 0 };
    due.amountAgorot += amount;
    if (amount > 0) due.parcelIds.push(p.id);
    shops.set(p.shopId, due);
  }
  for (const [id, due] of shops) if (due.amountAgorot <= 0) shops.delete(id);
  return shops;
}
