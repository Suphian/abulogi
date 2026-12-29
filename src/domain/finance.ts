import { has } from "./access";
import { fail, required, type Context, type Handlers } from "./context";
import { addEntry, bankReference, handOver } from "./entries";
import { balanceOf, canSettleFees, overdueByShop, payable, payoutLineFor, payoutTotals, sharesFor } from "./money";
import { dayOf, isAmount, isDay } from "./rules";
import { hasPayoutAccount } from "./signup";
import type { Parcel, Payout, Shop } from "./types";

function match(ctx: Context, id: string, resolving: boolean, note?: string) {
  const r = ctx.state.remittances.find(r => r.id === id) ?? fail("not_found");
  if (r.status !== (resolving ? "short" : "submitted")) fail("wrong_status");
  if (resolving) r.resolution = { at: ctx.at, by: ctx.by, note: required(note, "note") };
  const short = !resolving && r.expectedAgorot !== r.receivedAgorot;
  r.status = short ? "short" : "matched";
  r.matchedAt = ctx.at;
  r.matchedBy = ctx.by;
  ctx.audit("remittance", id);
  const parcels = ctx.parcels(r.parcelIds);
  // A carrier transfers the full amount. Finance pays its fee after matching.
  if (!short && r.source.kind === "carrier") {
    r.driverFees = parcels.map(p => ({
      parcelId: p.id, amountAgorot: sharesFor(p, e => e.remittanceId === id, false).feeAgorot,
    }));
    r.driverOwedAgorot = r.driverFees.reduce((sum, fee) => sum + fee.amountAgorot, 0);
  }
  for (const p of parcels) {
    for (const e of p.entries.filter(e => e.remittanceId === id)) {
      e.stage = short ? "short" : "reconciled";
      ctx.money(p, short ? "shortage_flagged" : resolving ? "shortage_resolved" : "reconciled", e.amountAgorot, note);
    }
  }
}

function payout(ctx: Context, id: string, ...allowed: Payout["status"][]) {
  const batch = ctx.state.payouts.find(x => x.id === id) ?? fail("not_found");
  if (!allowed.includes(batch.status)) fail("wrong_status");
  ctx.audit("payout", id);
  return batch;
}

function moveLines(ctx: Context, batch: Payout, move: "reserve" | "release" | "settle") {
  for (const line of batch.lines) {
    const p = ctx.state.parcels.find(p => p.id === line.parcelId) ?? fail("not_found");
    if (move === "reserve" && p.status === "returned") p.feePayoutId ??= batch.id;
    if (move === "release" && p.feePayoutId === batch.id) delete p.feePayoutId;
    for (const e of p.entries.filter(e => line.entryIds.includes(e.id))) {
      if (move === "release") {
        delete e.payoutId;
        e.stage = "reconciled";
      } else {
        e.payoutId = batch.id;
        e.stage = move === "reserve" ? "in_payout" : "settled";
      }
    }
    ctx.money(p, move === "reserve" ? "added_to_payout" : move === "release" ? "removed_from_payout" : "paid_out",
      line.netAgorot);
  }
}

function release(ctx: Context, batch: Payout, note: string | null) {
  batch.rejection = { at: ctx.at, by: ctx.by, note };
  batch.status = "rejected";
  moveLines(ctx, batch, "release");
}

function notices(ctx: Context, shop: Shop, parcelIds: string[], amount: number, paid?: Payout) {
  const values = { shopId: shop.id, shop: shop.name.en, shopAr: shop.name.ar,
    parcelIds: parcelIds.join(", "), count: String(parcelIds.length), amount: String(amount),
    status: paid ? "paid" : "overdue", reference: paid?.reference ?? "" };
  const details = { payoutId: paid?.id };
  ctx.send(paid ? "payout_paid" : "payout_overdue_shop",
    { kind: "shop", name: shop.name.en, address: shop.phone }, values, details);
  ctx.send(paid ? "payout_paid" : "payout_overdue_finance",
    { kind: "finance", name: "finance", address: "finance" }, values, details);
}

function delivered(ctx: Context, parcelId: string): Parcel {
  const p = ctx.parcel(parcelId);
  if (p.status !== "delivered") fail("wrong_status");
  return p;
}

export const finance = {
  assignBalance(ctx, { parcelId, userId, dueDay }) {
    const p = delivered(ctx, parcelId);
    if (!balanceOf(p).balanceAgorot) fail("nothing_owed");
    const user = ctx.state.users.find(u => u.id === userId && u.status === "active");
    if (!has(user, "finance", "owner")) fail("not_found", "userId");
    if (!isDay(dueDay) || dueDay < dayOf(new Date(ctx.at))) fail("missing_field", "dueDay");
    const assignments = ctx.state.balanceFollowUps ??= [];
    const previous = assignments.find(item => item.parcelId === parcelId);
    if (previous?.userId === userId && previous.dueDay === dueDay) {
      ctx.ignored = true;
      return;
    }
    ctx.audit("parcel", parcelId, previous && previous.userId + " · " + previous.dueDay,
      userId + " · " + dueDay);
    const assignment = { parcelId, userId, dueDay, by: ctx.by, at: ctx.at };
    if (previous) Object.assign(previous, assignment);
    else assignments.push(assignment);
  },
  issueRefund(ctx, c) {
    const p = delivered(ctx, c.parcelId);
    const b = balanceOf(p);
    const reason = required(c.reason, "reason");
    const amount = c.amountAgorot;
    if (!isAmount(amount) || !amount) fail("bad_amount", "amountAgorot");
    if (amount > b.paidAgorot - b.refundedAgorot) fail("refund_too_large", "amountAgorot");
    addEntry(ctx, p, { number: c.number, method: c.method, amountAgorot: amount, paper: false },
      "refund", true, reason);
    ctx.money(p, "refunded", amount, reason);
    const values = { amount: String(amount), number: c.number };
    ctx.notify(p, "refund_buyer", "buyer", values);
    ctx.notify(p, "refund_shop", "shop", values);
  },
  waiveBalance(ctx, { parcelId, reason }) {
    const p = delivered(ctx, parcelId);
    const amountAgorot = balanceOf(p).balanceAgorot;
    if (!amountAgorot) fail("nothing_owed");
    p.balanceWaived = { at: ctx.at, by: ctx.by, reason: required(reason, "reason"), amountAgorot };
    ctx.money(p, "balance_waived", amountAgorot, reason);
  },
  recordCarrierTransfer(ctx, { parcelIds, receivedAgorot, reference }) {
    const parcels = ctx.parcels(parcelIds);
    if (parcels.some(p => p.assignee?.kind !== "carrier")) fail("not_found");
    handOver(ctx, { kind: "carrier" }, parcels, receivedAgorot, undefined, bankReference(ctx.state, reference));
  },
  markDriverPaid(ctx, { remittanceId }) {
    const r = ctx.state.remittances.find(r => r.id === remittanceId) ?? fail("not_found");
    if (!canSettleFees(r, ctx.state.remittances)) fail("wrong_status");
    r.driverPaid = { at: ctx.at, by: ctx.by };
    ctx.audit("remittance", r.id);
  },
  matchRemittance(ctx, { remittanceId }) { match(ctx, remittanceId, false); },
  resolveShortage(ctx, { remittanceId, note }) { match(ctx, remittanceId, true, note); },
  preparePayout(ctx, { shopId, parcelIds }) {
    const parcels = ctx.parcels(parcelIds);
    if (!ctx.state.shops.some(s => s.id === shopId) || parcels.some(p => p.shopId !== shopId)) fail("not_found");
    if (parcels.some(p => !payable(p))) fail("wrong_status");
    // A shop's next positive transfer also clears its outstanding deductions.
    const deductions = ctx.state.parcels.filter(p => p.shopId === shopId && !parcelIds.includes(p.id)
      && payable(p) && payoutLineFor(p).netAgorot <= 0);
    const lines = [...parcels, ...deductions].map(payoutLineFor);
    const totals = payoutTotals(lines);
    if (totals.netAgorot <= 0) fail("payout_not_positive");
    const batch: Payout = { id: ctx.env.newId(), shopId, lines, ...totals,
      status: "prepared", preparedAt: ctx.at, preparedBy: ctx.by };
    ctx.state.payouts.push(batch);
    ctx.audit("payout", batch.id);
    moveLines(ctx, batch, "reserve");
  },
  approvePayout(ctx, { payoutId }) {
    const batch = payout(ctx, payoutId, "prepared");
    if (batch.preparedBy === ctx.by) fail("own_payout");
    batch.approvedAt = ctx.at;
    batch.approvedBy = ctx.by;
    batch.status = "approved";
  },
  rejectPayout(ctx, { payoutId, note }) {
    const batch = payout(ctx, payoutId, "prepared", "approved");
    release(ctx, batch, required(note, "note"));
  },
  confirmPayoutSent(ctx, { payoutId, reference }) {
    const batch = payout(ctx, payoutId, "approved");
    // Reserved entries are already in the approved total. Recheck only changes to
    // those shipments and deductions that must accompany this shop's next payout.
    const selected = new Set(batch.lines.map(l => l.parcelId));
    const changed = ctx.state.parcels.some(p => {
      if (p.shopId !== batch.shopId || !payable(p)) return false;
      const adjustment = payoutLineFor(p).netAgorot;
      return adjustment < 0 || (adjustment > 0 && selected.has(p.id));
    });
    if (changed) {
      release(ctx, batch, null);
      return;
    }
    const shop = ctx.state.shops.find(s => s.id === batch.shopId)!;
    if (!hasPayoutAccount(shop)) fail("no_bank_details");
    batch.reference = bankReference(ctx.state, reference);
    batch.paidAt = ctx.at;
    batch.status = "paid";
    moveLines(ctx, batch, "settle");
    notices(ctx, shop, batch.lines.map(l => l.parcelId), batch.netAgorot, batch);
  },
  sendOverdueNotices(ctx) {
    const now = new Date(ctx.at);
    const overdue = overdueByShop(ctx.state.parcels, ctx.state.settings, now);
    ctx.audit("settings", "company");
    for (const shop of ctx.state.shops) {
      if (ctx.state.messages.some(m => m.template === "payout_overdue_shop" &&
        m.values.shopId === shop.id && dayOf(new Date(m.at)) === dayOf(now))) continue;
      const due = overdue.get(shop.id);
      if (due) notices(ctx, shop, due.parcelIds, due.amountAgorot);
    }
  },
} satisfies Partial<Handlers>;
