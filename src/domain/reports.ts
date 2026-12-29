import { active, has, seesShopMoney } from "./access";
import type { DomainApi, LedgerRow, Overview } from "./api";
import { balanceOf, receiptShare, sharesFor, overdueByShop, payable, payoutLineFor, signed } from "./money";
import type { Parcel, Remittance } from "./types";
import { areaLoad, dayOf, timeOf } from "./rules";

export const shopTotals: DomainApi["shopTotals"] = (s, a, shopId, now) => {
  if (!seesShopMoney(s, active(s, a), shopId)) return null;
  const parcels = s.parcels.filter(p => p.shopId === shopId);
  const paidAgorot = s.payouts.reduce((sum, b) =>
    b.shopId === shopId && b.status === "paid" ? sum + b.netAgorot : sum, 0);
  let collectedAgorot = 0, driverFeesAgorot = 0, serviceFeesAgorot = 0;
  const overdueAgorot = overdueByShop(parcels, s.settings, now).get(shopId)?.amountAgorot ?? 0;
  for (const p of parcels) {
    const amounts = sharesFor(p);
    collectedAgorot += amounts.collectedAgorot;
    driverFeesAgorot += amounts.feeAgorot;
    serviceFeesAgorot += amounts.serviceFeeAgorot;
  }
  const feesAgorot = driverFeesAgorot + serviceFeesAgorot;
  return { driverFeesAgorot, serviceFeesAgorot, deliveredCount: parcels.filter(p => p.status === "delivered").length,
    returnedCount: parcels.filter(p => p.status === "returned").length,
    collectedAgorot, feesAgorot, owedAgorot: collectedAgorot - feesAgorot - paidAgorot,
    paidAgorot, overdueAgorot };
};

export function matchedShares(p: Parcel) {
  return sharesFor(p, e => ["reconciled", "in_payout", "settled"].includes(e.stage));
}

export const overview: DomainApi["overview"] = (s, a, now) => {
  if (!has(active(s, a), "owner", "admin", "finance")) return null;
  const totals: Overview = {
    parcelsByStatus: { submitted: 0, confirmed: 0, picked_up: 0, out_for_delivery: 0, attempt_failed: 0,
      delivered: 0, returning: 0, returned: 0, cancelled: 0 },
    onHold: 0, buyersStillOweAgorot: 0, withDriversAgorot: 0, withCarrierAgorot: 0, waitingForMatchAgorot: 0,
    shortAgorot: 0, readyForShopsAgorot: 0, inPayoutsAgorot: 0, paidToShopsAgorot: 0,
    refundedAgorot: 0, feesEarnedAgorot: 0, driverEarningsAgorot: 0, driverOwedAgorot: 0, overdueShops: 0,
  };
  for (const p of s.parcels) {
    totals.parcelsByStatus[p.status]++;
    if (p.hold) totals.onHold++;
    if (p.status === "delivered") totals.buyersStillOweAgorot += balanceOf(p).balanceAgorot;
    for (const e of p.entries) {
      if (e.kind === "refund") totals.refundedAgorot += e.amountAgorot;
      if (e.stage === "held") {
        if (e.by === "carrier") totals.withCarrierAgorot += e.amountAgorot;
        else if (e.method === "cash") totals.withDriversAgorot += e.amountAgorot;
        else totals.waitingForMatchAgorot += e.amountAgorot;
      }
    }
    const matched = matchedShares(p);
    totals.feesEarnedAgorot += matched.serviceFeeAgorot;
    totals.driverEarningsAgorot += matched.feeAgorot;
    if (payable(p)) totals.readyForShopsAgorot += payoutLineFor(p).netAgorot;
  }
  totals.overdueShops = overdueByShop(s.parcels, s.settings, now).size;
  for (const r of s.remittances) {
    if (!r.driverPaid) totals.driverOwedAgorot += r.driverOwedAgorot ?? 0;
    // Receipts waiting for reconciliation include the portion retained at close.
    if (r.status !== "matched") totals.waitingForMatchAgorot += r.keptAgorot ?? 0;
    if (r.status === "submitted") totals.waitingForMatchAgorot += r.expectedAgorot;
    if (r.status === "short") {
      // Keep counted funds separate from the unresolved difference until finance clears both.
      totals.waitingForMatchAgorot += r.receivedAgorot;
      totals.shortAgorot += r.expectedAgorot - r.receivedAgorot;
    }
  }
  for (const b of s.payouts) {
    if (b.status === "paid") totals.paidToShopsAgorot += b.netAgorot;
    if (b.status === "prepared" || b.status === "approved") totals.inPayoutsAgorot += b.netAgorot;
  }
  return totals;
};

function shopRemittance(r: Remittance, parcels: Map<string, Parcel>, shopId: string) {
  type Part = { receipts: number; fees: number };
  const shops = new Map<string, Part>();
  function share(p: Parcel) {
    const amounts = shops.get(p.shopId) ?? { receipts: 0, fees: 0 };
    shops.set(p.shopId, amounts);
    return amounts;
  }
  for (const id of r.parcelIds) {
    const p = parcels.get(id)!;
    for (const e of p.entries) if (e.remittanceId === r.id) share(p).receipts += e.amountAgorot;
  }
  for (const fee of r.driverFees ?? []) share(parcels.get(fee.parcelId)!).fees += fee.amountAgorot;
  const own = shops.get(shopId);
  if (!own) return null;

  // Cover each shop's fees from its own cash first. Split any pooled cash and
  // count differences proportionally, rounding running totals to keep every agora.
  const entries = [...shops.values()];
  const portion = (total: number, weight: (part: Part) => number) => {
    const sum = entries.reduce((n, part) => n + weight(part), 0);
    if (!sum || !total) return 0;
    let before = 0;
    for (const part of entries) {
      if (part === own) break;
      before += weight(part);
    }
    return Math.round(total * (before + weight(own)) / sum) - Math.round(total * before / sum);
  };
  const retained = entries.reduce((sum, part) => sum + Math.min(part.fees, part.receipts), 0);
  const kept = r.keptAgorot ? Math.min(own.fees, own.receipts) + portion(r.keptAgorot - retained,
    part => Math.max(0, part.fees - part.receipts)) : 0;
  const received = portion(r.receivedAgorot, part => r.keptAgorot && r.expectedAgorot ? Math.max(0, part.receipts - part.fees) : part.receipts);
  return { keptAgorot: kept, driverOwedAgorot: own.fees - kept, receivedAgorot: own.receipts ? received : undefined };
}

export const moneyLedger: DomainApi["moneyLedger"] = (s, a, filter = {}) => {
  if (!has(active(s, a), "owner", "admin", "finance")) return [];
  const rows: LedgerRow[] = [];
  for (const p of s.parcels) {
    const ids = { parcelId: p.id, shopId: p.shopId };
    let paid = 0;
    for (const e of p.entries) {
      const part = e.kind === "payment" && (paid > 0 || e.amountAgorot < p.amountDueAgorot);
      const share = receiptShare(p, e, paid);
      paid = share.paid;
      rows.push({ ...ids, ...e, amountAgorot: signed(e), movesCash: true, part });
      for (const [kind, amountAgorot] of [["driver_fee", share.driver], ["fee", share.service]] as const) {
        if (amountAgorot) rows.push({ ...ids, id: e.id + "-" + kind, kind, amountAgorot, movesCash: false, part: false,
          at: e.at, by: e.by, payoutId: e.payoutId });
      }
    }
    const waiver = p.balanceWaived;
    if (waiver) rows.push({ ...ids, id: p.id + "-waiver", at: waiver.at, by: waiver.by,
      kind: "waived", amountAgorot: waiver.amountAgorot, note: waiver.reason, movesCash: false, part: false });
    if (p.returnedTo && p.returnFeeAgorot) {
      const event = p.history.findLast(e => e.type === "returned");
      rows.push({ ...ids, id: p.id + "-return", kind: "driver_fee", amountAgorot: p.returnFeeAgorot,
        movesCash: false, part: false, at: p.returnedTo.at, by: event?.by ?? p.shopId, payoutId: p.feePayoutId });
    }
  }
  const parcels = new Map(s.parcels.map(p => [p.id, p]));
  const { shopId } = filter;
  for (const r of s.remittances) {
    const amounts = shopId ? shopRemittance(r, parcels, shopId) : r;
    if (!amounts) continue;
    const { keptAgorot, driverOwedAgorot, receivedAgorot } = amounts;
    if (keptAgorot) rows.push({ id: r.id + "-kept", kind: "driver_payment", remittanceId: r.id, shopId,
      at: r.createdAt, by: r.createdBy, amountAgorot: -keptAgorot, movesCash: true, part: false });
    if (r.driverPaid && driverOwedAgorot) rows.push({ id: r.id + "-paid", kind: "driver_payment", remittanceId: r.id, shopId,
      at: r.driverPaid.at, by: r.driverPaid.by, amountAgorot: -driverOwedAgorot, movesCash: true, part: false });
    // Handovers move existing money internally. Never count them as new receipts.
    if (receivedAgorot !== undefined) rows.push({ id: r.id, kind: "handover", remittanceId: r.id, shopId,
      amountAgorot: receivedAgorot, at: r.createdAt, by: r.createdBy, movesCash: false, part: false,
      number: r.reference, note: r.note });
  }
  for (const b of s.payouts) {
    if (b.status === "paid") rows.push({ id: b.id, shopId: b.shopId, at: b.paidAt!, kind: "payout",
      amountAgorot: -b.netAgorot, movesCash: true, part: false, payoutId: b.id, number: b.reference,
      by: s.audit.find(e => e.action === "confirmPayoutSent" && e.subject.id === b.id)?.by ?? b.preparedBy });
  }
  return rows.filter(row => {
    if (filter.shopId && row.shopId !== filter.shopId) return false;
    const day = dayOf(new Date(row.at));
    return (!filter.from || day >= filter.from) && (!filter.to || day <= filter.to);
  }).sort((x, y) => Date.parse(y.at) - Date.parse(x.at));
};

export const ownerReport: DomainApi["ownerReport"] = (s, a, from, to) => {
  if (!has(active(s, a), "owner")) return null;
  const inRange = (at: string) => {
    const day = dayOf(new Date(at));
    return from <= day && day <= to;
  };
  const delivered = s.parcels.filter(p => p.deliveredAt && inRange(p.deliveredAt));
  const hours = delivered.flatMap(p => p.pickedUpAt
    ? [(Date.parse(p.deliveredAt!) - Date.parse(p.pickedUpAt)) / 3600000] : []).sort((a, b) => a - b);
  const middle = Math.floor(hours.length / 2);
  const medianHoursToDeliver = !hours.length ? null : hours.length % 2
    ? hours[middle] : (hours[middle - 1] + hours[middle]) / 2;
  const days = Math.max(0, (Date.parse(to) - Date.parse(from)) / 86400000 + 1);
  const onTime = delivered.filter(p => {
    const date = new Date(p.deliveredAt!);
    return p.window && dayOf(date) === p.window.day && timeOf(date) >= p.window.from && timeOf(date) <= p.window.to;
  });
  const counts = new Map<string, number>();
  const attempts = s.parcels.flatMap(p => p.attempts.filter(t => inRange(t.at)));
  for (const t of attempts) counts.set(t.reason, (counts.get(t.reason) ?? 0) + 1);
  const returned = s.parcels.filter(p => p.returnedTo && inRange(p.returnedTo.at));
  // One current rating per private link. Edits replace the score and its date.
  const ratings = (s.feedback ?? []).flatMap(item =>
    item.stars && item.ratedAt && inRange(item.ratedAt) ? [item.stars] : []);
  const requests = s.issues.filter(issue => issue.openedBy === "buyer" && inRange(issue.openedAt));
  return {
    ratings: ratings.length,
    averageRating: ratings.length ? ratings.reduce((sum, stars) => sum + stars, 0) / ratings.length : null,
    complaints: requests.filter(issue => issue.kind === "claim").length,
    supportRequests: requests.filter(issue => issue.kind === "help").length,
    volume: s.parcels.filter(p => inRange(p.createdAt)).length, delivered: delivered.length,
    returned: returned.length, onTimeRate: delivered.length ? onTime.length / delivered.length : null,
    medianHoursToDeliver,
    failedAttempts: attempts.length, reasons: Array.from(counts, ([reason, count]) => ({ reason, count })),
    byArea: s.areas.map(area => {
      const trips = delivered.filter(p => p.buyer.areaId === area.id);
      const revenueAgorot = trips.reduce((total, p) => total + sharesFor(p).serviceFeeAgorot, 0);
      return { area, delivered: trips.length, revenueAgorot,
        load: areaLoad(s.parcels, area.id, from, to), capacity: area.dailyCapacity * days };
    }),
  };
};
