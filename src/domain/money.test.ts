import { expect, it } from "vitest";
import { admin, approver, conserved, dispatch, draft, driver, finance, fixture, other, owner, proof,
  receipt, shop, user } from "./fixtures";
import { balanceOf, cashInHand, driverLocationsFor, ledgerCsv, moneyLedger, overview, payableParcels, payoutLineFor,
  shopLabel, shopTotals, type Command } from "./index";
import { moneyStatus, pricesFor, sharesFor } from "./money";
import { driverEarnings } from "./reads";

it.each([
  [20000, 22000, 550, 19450],
  [0, 2000, 50, -50],
  [20, 2020, 51, -31],
])("prices an item with %i agorot outstanding, rounding half an agora up", (item, total, service, shopNet) => {
  const prices = pricesFor(item, 2000, fixture().s.settings);
  expect(prices).toEqual({ amountDueAgorot: total, feeAgorot: 2000, serviceFeeAgorot: service });
  expect(prices.amountDueAgorot - prices.feeAgorot - prices.serviceFeeAgorot).toBe(shopNet);
});

const parcelId = "ABU-1", shopId = "shop-shoes", parcelIds = [parcelId];
const full = { type: "completeDelivery", parcelId, ...proof, receipt } as const;
const partial = { ...full, receipt: { ...receipt, amountAgorot: 9000 }, partReason: "Collect later" };
const later = { type: "recordPayment", parcelId, receipt: { ...receipt, number: "B-1", amountAgorot: 6000 } } as const;
const waive = { type: "waiveBalance", parcelId, reason: "Discount" } as const;
const refund = { type: "issueRefund", parcelId, number: "REF-1", amountAgorot: 3000, reason: "Exchange",
  method: "cash" } as const;
const prepare = { type: "preparePayout", shopId, parcelIds } as const;
const close = { type: "endShift", countedAgorot: 13000 } as const;
type Fixture = ReturnType<typeof fixture>;
function match(f: Fixture, countedAgorot = 13000, note?: string) {
  f.run(driver, { ...close, countedAgorot, note });
  const remittanceId = f.s.remittances.at(-1)!.id;
  f.run(finance, { type: "matchRemittance", remittanceId });
  return remittanceId;
}
function sale(f: Fixture) {
  f.out();
  f.run(driver, full);
  match(f);
}
function send(f: Fixture, reference = "TX1") {
  const payoutId = f.s.payouts.at(-1)!.id;
  f.run(approver, { type: "approvePayout", payoutId });
  f.run(finance, { type: "confirmPayoutSent", payoutId, reference });
}

it("requires proof, a positive exact receipt or an enabled and explained part payment", () => {
  const f = fixture();
  f.out();
  f.blocked(driver, { ...full, signedBy: " " }, "signature_required");
  f.blocked(driver, { ...full, signaturePath: "" }, "signature_required");
  f.blocked(driver, { ...full, receipt: undefined }, "receipt_required");
  for (const amountAgorot of [0, -1, 2.3, NaN]) {
    f.blocked(driver, { ...full, receipt: { ...receipt, amountAgorot } }, "bad_amount");
  }
  f.blocked(driver, { ...full, receipt: { ...receipt, amountAgorot: 17000 } }, "amount_mismatch");
  f.blocked(driver, { ...partial, partReason: "" }, "part_reason_required");
  f.run(admin, { type: "saveSettings", settings: { ...f.s.settings, allowPartPayment: false } });
  f.blocked(driver, partial, "part_payment_off");
  f.run(driver, full);
  f.blocked(driver, later, "nothing_owed");
  f.blocked(finance, waive, "nothing_owed");
});

it.each([driver, finance])("tracks a balance collected by %s, preserving the least advanced entry", who => {
  const f = fixture();
  f.out();
  f.run(driver, partial);
  expect(shopLabel(f.parcel())).toBe("delivered_part_paid");
  expect(overview(f.s, user(finance), f.now)?.buyersStillOweAgorot).toBe(6000);
  f.blocked(other, later, "not_found");
  f.blocked(who, { ...later, receipt: { ...later.receipt, amountAgorot: 6001 } }, "amount_mismatch");
  f.blocked(who, { ...later, receipt: { ...later.receipt, number: " c- 01 " } }, "duplicate_receipt");
  f.run(who, later);
  expect(f.parcel().money).toBe("collected");
  expect(f.parcel().entries.at(-1)?.stage).toBe(who === driver ? "held" : "reconciled");
  expect(cashInHand(f.s, driver).totalAgorot).toBe(who === driver ? 15000 : 9000);
  conserved(f.s, f.now);
  match(f, who === driver ? 13000 : 7000);
  f.blocked(driver, close, "nothing_to_hand_over");
  expect(f.s.remittances[0].entryIds.length).toBe(who === driver ? 2 : 1);
  expect(f.parcel().money).toBe("reconciled");
  expect(balanceOf(f.parcel()).balanceAgorot).toBe(0);
  conserved(f.s, f.now);
});

it("waives only the open part and never treats it as a receipt", () => {
  const f = fixture();
  f.out();
  f.run(driver, partial);
  match(f, 7000);
  f.blocked(finance, { ...waive, reason: "" }, "missing_field");
  expect(f.parcel().money).toBe("part_paid");
  f.run(finance, waive);
  expect(f.parcel().money).toBe("reconciled");
  expect(balanceOf(f.parcel())).toMatchObject({ waivedAgorot: 6000, balanceAgorot: 0 });
  expect(payoutLineFor(f.parcel()).netAgorot).toBe(6775);
  expect(moneyLedger(f.s, user(finance)).find(r => r.kind === "waived")?.movesCash).toBe(false);
  f.blocked(finance, later, "nothing_owed");
  conserved(f.s, f.now);
});

it("matches a shortage only after a documented resolution and clears location at handover", () => {
  const f = fixture();
  f.out();
  f.run(driver, full);
  f.run(driver, { type: "shareLocation", source: "phone", at: { lat: 31.1, lng: 35.1 } });
  f.blocked(driver, { ...close, countedAgorot: 12000, note: " " }, "missing_field");
  const remittanceId = match(f, 12000, "Cash short at close");
  expect(driverLocationsFor(f.s, user(dispatch))).toEqual([]);
  expect(f.parcel().money).toBe("short");
  expect(overview(f.s, user(finance), f.now)?.shortAgorot).toBe(1000);
  f.blocked(finance, prepare, "wrong_status");
  conserved(f.s, f.now);
  f.blocked(finance, { type: "resolveShortage", remittanceId, note: " " }, "missing_field");
  f.run(finance, { type: "resolveShortage", remittanceId, note: "Found receipt" });
  expect(f.parcel().money).toBe("reconciled");
  expect(f.s.remittances[0].status).toBe("matched");
  conserved(f.s, f.now);
});

it("reserves payments and refunds together, releases both on rejection and blocks owner self-approval", () => {
  const f = fixture();
  sale(f);
  f.blocked(finance, { ...refund, number: "c-0 1" }, "duplicate_receipt");
  f.blocked(finance, { ...refund, reason: " " }, "missing_field");
  f.blocked(finance, { ...refund, amountAgorot: 15001 }, "refund_too_large");
  f.run(finance, refund);
  f.blocked(finance, { ...refund, number: "re f-1" }, "duplicate_receipt");
  f.blocked(finance, { ...refund, amountAgorot: 12001 }, "refund_too_large");
  expect(balanceOf(f.parcel()).balanceAgorot).toBe(0);
  expect(payoutLineFor(f.parcel()).netAgorot).toBe(9625);
  f.run(owner, prepare);
  const payoutId = f.s.payouts[0].id;
  f.blocked(owner, { type: "approvePayout", payoutId }, "own_payout");
  f.blocked(finance, { type: "confirmPayoutSent", payoutId, reference: "A" }, "wrong_status");
  expect(payableParcels(f.s, user(finance), shopId)).toHaveLength(0);
  f.run(approver, { type: "rejectPayout", payoutId, note: "Check transfer" });
  expect(f.parcel().entries.every(e => !e.payoutId && e.stage === "reconciled")).toBe(true);
  expect(f.parcel().feePayoutId).toBeUndefined();
  f.run(finance, prepare);
  send(f);
  expect(f.parcel().money).toBe("paid");
  expect(f.parcel().entries.every(e => e.stage === "settled")).toBe(true);
  conserved(f.s, f.now);
});

it("carries a post-payout refund into a mixed batch with prepaid delivery and a charged return", () => {
  const f = fixture();
  sale(f);
  f.run(finance, prepare);
  send(f);
  const paid = f.s.payouts[0];
  f.run(finance, refund);
  expect(f.s.payouts[0]).toEqual(paid);
  expect(payoutLineFor(f.parcel())).toMatchObject({ feeAgorot: 0, netAgorot: -3000 });
  f.blocked(finance, prepare, "payout_not_positive");
  const prepaid = f.out({ ...draft, invoiceNumber: "PP", itemAgorot: 0, payment: "prepaid" });
  expect(f.parcel(prepaid).money).toBe("to_collect");
  f.blocked(driver, { ...full, parcelId: prepaid }, "amount_mismatch");
  f.blocked(driver, { ...full, parcelId: prepaid, signaturePath: "", receipt: undefined }, "signature_required");
  f.blocked(driver, { ...full, parcelId: prepaid, receipt: undefined }, "receipt_required");
  f.run(driver, { ...full, parcelId: prepaid, receipt: { ...receipt, number: "PP", amountAgorot: draft.feeAgorot } });
  expect(f.parcel(prepaid).money).toBe("collected");
  f.run(admin, { type: "saveSettings", settings: { ...f.s.settings, returnFeeAgorot: 500 } });
  const returned = f.out({ ...draft, invoiceNumber: "RET" });
  f.run(dispatch, { type: "startReturn", parcelId: returned, reason: "Exchange" });
  f.run(driver, { type: "handBackReturn", parcelId: returned, receivedBy: "Samar" });
  expect(payoutLineFor(f.parcel(returned)).netAgorot).toBe(-500);
  const second = f.out({ ...draft, invoiceNumber: "S2" });
  f.blocked(driver, { ...full, parcelId: second, receipt: { ...receipt, number: "ref -1" } }, "duplicate_receipt");
  f.run(driver, { ...full, parcelId: second, receipt: { ...receipt, number: "C-02" } });
  match(f, 12500);
  f.run(finance, { ...prepare, parcelIds: [parcelId, prepaid, returned, second] });
  const batch = f.s.payouts.at(-1)!;
  expect(batch.netAgorot).toBe(9075);
  expect(f.parcel(prepaid).money).toBe("in_payout");
  conserved(f.s, f.now);
  f.run(approver, { type: "approvePayout", payoutId: batch.id });
  const sent = { type: "confirmPayoutSent", payoutId: batch.id, reference: "t X 1" } as const;
  f.blocked(finance, sent, "duplicate_reference");
  f.run(finance, { ...sent, reference: "TX2" });
  for (const p of f.s.parcels) expect(p.money).toBe("paid");
  expect(shopTotals(f.s, user(shop), shopId, f.now)?.owedAgorot).toBe(0);
  f.run(finance, { ...refund, number: "FULL", amountAgorot: 12000 });
  expect(f.parcel().money).toBe("refunded");
  expect(balanceOf(f.parcel()).balanceAgorot).toBe(0);
  conserved(f.s, f.now);
});

it("charges the fee once when the later balance is in a different payout", () => {
  const f = fixture();
  f.out();
  f.run(driver, partial);
  match(f, 7000);
  f.run(finance, prepare);
  send(f);
  expect(f.parcel().money).toBe("part_paid");
  f.run(finance, later);
  expect(payoutLineFor(f.parcel()).netAgorot).toBe(5850);
  f.run(finance, prepare);
  send(f, "TX2");
  expect(f.s.payouts.map(p => p.feesAgorot)).toEqual([2225, 150]);
  conserved(f.s, f.now);
});

it("summarizes mixed stages in order, with open balances and full refunds first", () => {
  const f = fixture();
  f.out();
  f.run(driver, partial);
  f.run(finance, later);
  const p = structuredClone(f.parcel());
  const stages = ["held", "handed_over", "short", "reconciled", "in_payout", "settled"] as const;
  const labels = ["collected", "collected", "short", "reconciled", "in_payout", "paid"];
  for (const [i, one] of stages.entries()) for (const [j, two] of stages.entries()) {
    p.entries[0].stage = one;
    p.entries[1].stage = two;
    expect(moneyStatus(p, [])).toBe(labels[Math.min(i, j)]);
  }
  p.entries.pop();
  p.entries.push({ ...p.entries[0], kind: "refund" });
  expect(moneyStatus(p, [])).toBe("part_paid");
  p.amountDueAgorot = 9000;
  expect(moneyStatus(p, [])).toBe("refunded");
});

it("sends at most one pair of notices per overdue shop per Hebron day", () => {
  const f = fixture(true);
  f.now.setTime(Date.parse("2026-12-25T21:59:00Z"));
  const notify: Command = { type: "sendOverdueNotices" };
  f.run(finance, notify);
  const count = f.s.messages.length;
  f.run(finance, notify);
  expect(f.s.messages.length).toBe(count);
  f.now.setTime(+f.now + 60000);
  f.run(finance, notify);
  expect(f.s.messages.length - count).toBe(2 * overview(f.s, user(finance), f.now)!.overdueShops);
});

it("keeps electronic payments out of the driver's cash count", () => {
  const f = fixture();
  f.out();
  f.run(driver, { ...partial, receipt: { ...partial.receipt, method: "electronic" } });
  f.run(driver, later);
  expect(cashInHand(f.s, driver)).toMatchObject({ totalAgorot: 6000, entries: [{}, {}] });
  expect(overview(f.s, user(finance), f.now)).toMatchObject({ withDriversAgorot: 6000, waitingForMatchAgorot: 9000 });
  conserved(f.s, f.now);

  // ₪10 of cash is missing. That must not hold up the money already in the bank.
  f.run(driver, { ...close, countedAgorot: 3000, note: "₪10 missing" });
  const [electronic, cash] = f.s.remittances.slice(-2);
  expect(electronic).toMatchObject({ method: "electronic", expectedAgorot: 9000, receivedAgorot: 9000 });
  expect(cash).toMatchObject({ method: "cash", expectedAgorot: 4000, receivedAgorot: 3000 });
  for (const r of [electronic, cash]) f.run(finance, { type: "matchRemittance", remittanceId: r.id });
  expect(f.s.remittances.slice(-2).map(r => r.status)).toEqual(["matched", "short"]);
  expect(f.parcel().entries.map(e => e.stage)).toEqual(["reconciled", "short"]);
  conserved(f.s, f.now);
});

it("lets a driver with only electronic payments end the shift at zero", () => {
  const f = fixture();
  f.out();
  f.run(driver, { ...full, receipt: { ...receipt, method: "electronic" } });
  f.run(driver, { ...close, countedAgorot: 0 });
  expect(f.s.remittances).toHaveLength(1);
  f.run(finance, { type: "matchRemittance", remittanceId: f.s.remittances[0].id });
  expect(shopLabel(f.parcel())).toBe("delivered_payout_pending");
  conserved(f.s, f.now);
});

it("settles a driver's electronic and return fees once, even with no cash", () => {
  const f = fixture();
  f.out();
  f.run(driver, { ...full, receipt: { ...receipt, method: "electronic" } });
  f.run(admin, { type: "saveSettings", settings: { ...f.s.settings, returnFeeAgorot: 500 } });
  const returned = f.out({ ...draft, invoiceNumber: "RET" });
  f.run(dispatch, { type: "startReturn", parcelId: returned, reason: "Exchange" });
  f.run(driver, { type: "handBackReturn", parcelId: returned, receivedBy: "Samar" });
  expect(cashInHand(f.s, driver)).toMatchObject({ earnedAgorot: 2500, handOverAgorot: 0, driverOwedAgorot: 2500 });
  match(f, 0);
  const remittanceId = f.s.remittances[0].id;
  const mark = { type: "markDriverPaid", remittanceId } as const;
  expect(overview(f.s, user(finance), f.now)?.driverOwedAgorot).toBe(2500);
  f.blocked(driver, mark, "not_allowed");
  f.run(finance, mark);
  f.blocked(finance, mark, "wrong_status");
  f.run(driver, { ...close, countedAgorot: 0 });
  expect(f.s.remittances).toHaveLength(1);
  expect(overview(f.s, user(finance), f.now)?.driverOwedAgorot).toBe(0);
  expect(moneyLedger(f.s, user(finance)).filter(row => row.kind === "driver_payment"))
    .toMatchObject([{ amountAgorot: -2500, remittanceId }]);
  conserved(f.s, f.now);
});

it("covers the fee first even when finance collects the rest after shift close", () => {
  const f = fixture();
  f.out();
  f.run(driver, { ...partial, receipt: { ...receipt, amountAgorot: 501 } });
  expect(cashInHand(f.s, driver)).toMatchObject({ earnedAgorot: 501, keepAgorot: 501, handOverAgorot: 0 });
  match(f, 0);
  expect(payoutLineFor(f.parcel())).toMatchObject({ feeAgorot: 501, serviceFeeAgorot: 13, netAgorot: -13 });
  f.run(finance, { ...later, receipt: { ...later.receipt, amountAgorot: 14499 } });
  expect(cashInHand(f.s, driver)).toMatchObject({ earnedAgorot: 1499, driverOwedAgorot: 1499 });
  f.run(driver, { ...close, countedAgorot: 0 });
  expect(f.s.remittances.at(-1)?.driverOwedAgorot).toBe(1499);
  f.run(finance, prepare);
  expect(f.s.payouts[0].netAgorot).toBe(12625);
  conserved(f.s, f.now);
});

it("credits each day's earnings on the receipt date, including installments collected by finance", () => {
  const f = fixture();
  f.out();
  f.run(driver, { ...partial, receipt: { ...receipt, amountAgorot: 501 } });
  match(f, 0);
  f.now.setUTCDate(26);
  f.run(finance, { ...later, receipt: { ...later.receipt, amountAgorot: 14499 } });
  for (const [day, earned, service] of [["2026-12-25", 501, 13], ["2026-12-26", 1499, 362]] as const) {
    const earnings = driverEarnings(f.s, user(driver), day);
    expect(earnings.todayAgorot).toBe(earned);
    expect(earnings.byParcel.get(parcelId)).toBe(2000);
    expect(driverEarnings(f.s, user(other), day).byParcel.size).toBe(0);
    const ledger = moneyLedger(f.s, user(finance), { from: day, to: day });
    expect(ledger.find(r => r.kind === "driver_fee")?.amountAgorot).toBe(earned);
    expect(ledger.find(r => r.kind === "fee")?.amountAgorot).toBe(service);
  }
});

it("balances generated splits through shortages, refunds and payouts to the agora", () => {
  for (let i = 1; i <= 24; i++) {
    const f = fixture();
    const itemAgorot = 17000 + (i * 1193) % 13729;
    const feeAgorot = 1 + (i * 491) % 3553;
    const rate = [0, 250, 333, 987][i % 4];
    f.run(admin, { type: "saveSettings", settings: { ...f.s.settings, serviceFeeBps: rate } });
    const total = itemAgorot + feeAgorot;
    const first = 1 + (i * 859) % (total - 1);
    const refundAmount = (i * 73) % 1200 + 1;
    f.out({ ...draft, itemAgorot, feeAgorot });
    function check(gross: number, returned = 0) {
      const p = f.parcel();
      const split = sharesFor(p);
      expect(split.feeAgorot).toBe(Math.min(feeAgorot, gross));
      expect(split.serviceFeeAgorot).toBe(Math.round(gross * rate / 10000));
      expect(split.netAgorot + split.feeAgorot + split.serviceFeeAgorot).toBe(gross - returned);
      conserved(f.s, f.now);
    }
    f.run(driver, { ...partial, receipt: { ...receipt, amountAgorot: first } });
    check(first);
    const hand = Math.max(0, first - feeAgorot);
    const id = match(f, Math.max(0, hand - 1), "Missing agora");
    check(first);
    if (hand) f.run(finance, { type: "resolveShortage", remittanceId: id, note: "Found" });
    f.run(finance, { ...later, receipt: { ...later.receipt, amountAgorot: total - first } });
    check(total);
    f.run(finance, { ...refund, amountAgorot: refundAmount });
    check(total, refundAmount);
    f.run(finance, prepare);
    check(total, refundAmount);
    send(f);
    expect(f.s.payouts[0].netAgorot).toBe(itemAgorot - Math.round(total * rate / 10000) - refundAmount);
    check(total, refundAmount);
  }
});

it("clears prepaid deductions even when finance selects only the positive shipment", () => {
  const f = fixture();
  const pp = f.out({ ...draft, payment: "prepaid", itemAgorot: 0 });
  f.run(driver, { ...full, parcelId: pp, receipt: { ...receipt, amountAgorot: 2000 } });
  const sale = f.out({ ...draft, itemAgorot: 20000, invoiceNumber: "sale" });
  f.run(driver, { ...full, parcelId: sale, receipt: { ...receipt, amountAgorot: 22000, number: "SALE" } });
  match(f, 20000);
  f.run(finance, { ...prepare, parcelIds: [sale] });
  expect(f.s.payouts[0]).toMatchObject({ netAgorot: 19400, lines: [
    { parcelId: sale, netAgorot: 19450 }, { parcelId: pp, netAgorot: -50 },
  ] });
  send(f);
  conserved(f.s, f.now);
});

it("deducts only the driver's remaining fees across a mixed shift and a later shift", () => {
  const f = fixture();
  f.out();
  f.run(driver, { ...partial, receipt: { ...receipt, amountAgorot: 101 } });
  const second = f.out({ ...draft, invoiceNumber: "E" });
  f.run(driver, { ...full, parcelId: second, receipt: { ...receipt, number: "E", method: "electronic" } });
  expect(cashInHand(f.s, driver)).toMatchObject({
    collectedAgorot: 15101, keepAgorot: 101, handOverAgorot: 0, driverOwedAgorot: 2000,
  });
  f.run(driver, { ...close, countedAgorot: 0 });
  for (const r of f.s.remittances) f.run(finance, { type: "matchRemittance", remittanceId: r.id });
  f.run(driver, { ...later, receipt: { ...later.receipt, amountAgorot: 14899 } });
  expect(cashInHand(f.s, driver)).toMatchObject({ keepAgorot: 1899, handOverAgorot: 13000, driverOwedAgorot: 0 });
  match(f, 13000);
  expect(overview(f.s, user(finance), f.now)?.driverOwedAgorot).toBe(2000);
  conserved(f.s, f.now);
});

it.each(["refund", "prepaid"])("releases an approved payout after a new %s instead of sending it", change => {
  const f = fixture();
  sale(f);
  f.run(finance, prepare);
  const payoutId = f.s.payouts[0].id;
  f.run(approver, { type: "approvePayout", payoutId });
  if (change === "refund") f.run(finance, { ...refund, amountAgorot: 15000 });
  else {
    const prepaid = f.out({ ...draft, invoiceNumber: "P", payment: "prepaid", itemAgorot: 0 });
    f.run(driver, { ...full, parcelId: prepaid, receipt: { ...receipt, number: "P", amountAgorot: 2000 } });
    match(f, 0);
  }
  const confirm = { type: "confirmPayoutSent", payoutId, reference: "TX1" } as const;
  f.run(finance, confirm);
  expect(f.s.payouts[0].status).toBe("rejected");
  expect(f.s.payouts[0].reference).toBeUndefined();
  expect(f.s.messages.some(m => m.template === "payout_paid")).toBe(false);
  expect(f.s.audit.at(-1)?.action).toBe("rejectPayout");
  expect(f.parcel().entries[0].stage).toBe("reconciled");
  f.blocked(finance, confirm, "wrong_status");
  if (change === "refund") {
    expect(shopTotals(f.s, user(shop), shopId, f.now)?.owedAgorot).toBe(-2375);
    f.blocked(finance, prepare, "payout_not_positive");
  } else {
    f.run(finance, prepare);
    expect(f.s.payouts[1]).toMatchObject({ status: "prepared", netAgorot: 12575 });
    f.blocked(finance, { ...confirm, payoutId: f.s.payouts[1].id }, "wrong_status");
    send(f);
  }
  conserved(f.s, f.now);
});

it("requires the bank match before paying a mixed shift's outstanding fee", () => {
  const f = fixture();
  f.out();
  f.run(driver, { ...full, receipt: { ...receipt, method: "electronic" } });
  const prepaid = f.out({ ...draft, invoiceNumber: "P", payment: "prepaid", itemAgorot: 0 });
  f.run(driver, { ...full, parcelId: prepaid, receipt: { ...receipt, number: "P", amountAgorot: 2000 } });
  const cash = match(f, 0);
  const mark = { type: "markDriverPaid", remittanceId: cash } as const;
  expect(f.s.remittances.at(-1)).toMatchObject({ keptAgorot: 2000, driverOwedAgorot: 2000 });
  f.blocked(finance, mark, "wrong_status");
  f.run(finance, { type: "matchRemittance", remittanceId: f.s.remittances[0].id });
  f.run(finance, mark);
  f.blocked(finance, mark, "wrong_status");
  conserved(f.s, f.now);
});

it.each([13000, 12999])("reports the same retained fee and counted handover of %i with a shop filter", counted => {
  const f = fixture();
  f.out();
  f.run(driver, full);
  match(f, counted, "Counted");
  const rows = moneyLedger(f.s, user(finance), { shopId });
  expect(rows.find(r => r.kind === "handover")?.amountAgorot).toBe(counted);
  expect(rows.filter(r => r.kind === "driver_payment")).toMatchObject([{ amountAgorot: -2000 }]);
  expect(ledgerCsv(f.s, user(finance), { shopId })).toContain('"driver_payment","shop-shoes","",-20,');
  conserved(f.s, f.now);
});

it("checks later driver installments against both the reason and the current setting", () => {
  const f = fixture();
  f.out({ ...draft, itemAgorot: 0, payment: "prepaid" });
  f.run(driver, { ...partial, receipt: { ...receipt, amountAgorot: 500 } });
  const next = { ...later, receipt: { ...later.receipt, amountAgorot: 500 } };
  f.blocked(driver, next, "part_reason_required");
  f.run(driver, { ...next, partReason: "Rest tomorrow" });
  expect(f.parcel().entries.at(-1)?.note).toBe("Rest tomorrow");
  f.run(admin, { type: "saveSettings", settings: { ...f.s.settings, allowPartPayment: false } });
  const last = { ...next, receipt: { ...next.receipt, number: "FINAL" } };
  f.blocked(driver, { ...last, partReason: "Later" }, "part_payment_off");
  f.run(driver, { ...last, receipt: { ...last.receipt, amountAgorot: 1000 } });
  expect(balanceOf(f.parcel()).balanceAgorot).toBe(0);
});

it.each([[100, 0], [200, 95]])("nets prepaid deductions against late proceeds on a %i-agora sale", (itemAgorot, due) => {
  const f = fixture();
  f.out({ ...draft, itemAgorot });
  f.run(driver, { ...full, receipt: { ...receipt, amountAgorot: itemAgorot + 2000 } });
  match(f, itemAgorot);
  f.now.setUTCDate(29);
  const prepaid = f.out({ ...draft, invoiceNumber: "P", payment: "prepaid", itemAgorot: 0 });
  f.run(driver, { ...full, parcelId: prepaid, receipt: { ...receipt, number: "P", amountAgorot: 2000 } });
  match(f, 0);
  f.run(finance, { type: "sendOverdueNotices" });
  const notices = f.s.messages.filter(m => m.template.startsWith("payout_overdue"));
  expect(notices.map(m => m.values.amount)).toEqual(due ? [String(due), String(due)] : []);
  expect(shopTotals(f.s, user(shop), shopId, f.now)?.overdueAgorot).toBe(due);
  expect(overview(f.s, user(finance), f.now)?.overdueShops).toBe(due ? 1 : 0);
});

it("attributes retained and paid fees to their shipments across shops and payment methods", () => {
  const f = fixture();
  f.out();
  f.run(driver, { ...full, receipt: { ...receipt, method: "electronic" } });
  const second = "ABU-2";
  f.run("u-shop-phones", { type: "createParcel", submitKey: second, draft: { ...draft, payment: "prepaid", itemAgorot: 0 } });
  f.run(dispatch, { type: "assignParcels", parcelIds: [second], assignee: { kind: "driver", userId: driver } });
  f.run(driver, { type: "markPickedUp", parcelId: second });
  f.run(driver, { type: "startDelivery", parcelIds: [second] });
  f.run(driver, { ...full, parcelId: second, receipt: { ...receipt, amountAgorot: 2000, number: "P" } });
  const cash = match(f, 0);
  f.run(finance, { type: "matchRemittance", remittanceId: f.s.remittances[0].id });
  const rows = (id: string) => moneyLedger(f.s, user(finance), { shopId: id });
  const paid = (id: string) => rows(id).filter(r => r.kind === "driver_payment").map(r => r.amountAgorot);
  expect(paid("shop-phones")).toEqual([-2000]);
  expect(paid(shopId)).toEqual([]);
  f.run(finance, { type: "markDriverPaid", remittanceId: cash });
  expect(paid(shopId)).toEqual([-2000]);
  for (const id of [shopId, "shop-phones"]) {
    expect(rows(id).filter(r => r.kind === "handover").map(r => r.amountAgorot)).toEqual([id === shopId ? 15000 : 0]);
  }
  conserved(f.s, f.now);
});
