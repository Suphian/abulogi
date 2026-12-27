import { expect, it } from "vitest";
import { admin, approver, conserved, dispatch, draft, driver, finance, fixture, other, owner, proof,
  receipt, shop, user } from "./fixtures";
import { balanceOf, cashInHand, driverLocationsFor, moneyLedger, overview, payableParcels, payoutLineFor,
  shopLabel, shopTotals, type Command } from "./index";
import { moneyStatus } from "./money";

const parcelId = "ABU-1", shopId = "shop-shoes", parcelIds = [parcelId];
const full = { type: "completeDelivery", parcelId, ...proof, receipt } as const;
const partial = { ...full, receipt: { ...receipt, amountAgorot: 9000 }, partReason: "Collect later" };
const later = { type: "recordPayment", parcelId, receipt: { ...receipt, number: "B-1", amountAgorot: 6000 } } as const;
const waive = { type: "waiveBalance", parcelId, reason: "Discount" } as const;
const refund = { type: "issueRefund", parcelId, number: "REF-1", amountAgorot: 3000, reason: "Exchange",
  method: "cash" } as const;
const prepare = { type: "preparePayout", shopId, parcelIds } as const;
const close = { type: "endShift", countedAgorot: 15000 } as const;
type Fixture = ReturnType<typeof fixture>;
function match(f: Fixture, countedAgorot = 15000, note?: string) {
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
  match(f, who === driver ? 15000 : 9000);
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
  match(f, 9000);
  f.blocked(finance, { ...waive, reason: "" }, "missing_field");
  expect(f.parcel().money).toBe("part_paid");
  f.run(finance, waive);
  expect(f.parcel().money).toBe("reconciled");
  expect(balanceOf(f.parcel())).toMatchObject({ waivedAgorot: 6000, balanceAgorot: 0 });
  expect(payoutLineFor(f.parcel()).netAgorot).toBe(7000);
  expect(moneyLedger(f.s, user(finance)).find(r => r.kind === "waived")?.movesCash).toBe(false);
  f.blocked(finance, later, "nothing_owed");
  conserved(f.s, f.now);
});

it("matches a shortage only after a documented resolution and clears location at handover", () => {
  const f = fixture();
  f.out();
  f.run(driver, full);
  f.run(driver, { type: "shareLocation", source: "phone", at: { lat: 31.1, lng: 35.1 } });
  f.blocked(driver, { ...close, countedAgorot: 14000, note: " " }, "missing_field");
  const remittanceId = match(f, 14000, "Cash short at close");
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
  expect(payoutLineFor(f.parcel()).netAgorot).toBe(10000);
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
  const prepaid = f.out({ ...draft, invoiceNumber: "PP", amountDueAgorot: 0, payment: "prepaid" });
  expect(f.parcel(prepaid).money).toBe("nothing_to_collect");
  f.blocked(driver, { ...full, parcelId: prepaid }, "amount_mismatch");
  f.blocked(driver, { ...full, parcelId: prepaid, signaturePath: "", receipt: undefined }, "signature_required");
  f.run(driver, { ...full, parcelId: prepaid, receipt: undefined });
  expect(f.parcel(prepaid).money).toBe("reconciled");
  f.run(admin, { type: "saveSettings", settings: { ...f.s.settings, returnFeeAgorot: 500 } });
  const returned = f.out({ ...draft, invoiceNumber: "RET" });
  f.run(dispatch, { type: "startReturn", parcelId: returned, reason: "Exchange" });
  f.run(driver, { type: "handBackReturn", parcelId: returned, receivedBy: "Samar" });
  expect(payoutLineFor(f.parcel(returned)).netAgorot).toBe(-500);
  const second = f.out({ ...draft, invoiceNumber: "S2" });
  f.blocked(driver, { ...full, parcelId: second, receipt: { ...receipt, number: "ref -1" } }, "duplicate_receipt");
  f.run(driver, { ...full, parcelId: second, receipt: { ...receipt, number: "C-02" } });
  match(f);
  f.run(finance, { ...prepare, parcelIds: [parcelId, prepaid, returned, second] });
  const batch = f.s.payouts.at(-1)!;
  expect(batch.netAgorot).toBe(7500);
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
  match(f, 9000);
  f.run(finance, prepare);
  send(f);
  expect(f.parcel().money).toBe("part_paid");
  f.run(finance, later);
  expect(payoutLineFor(f.parcel()).netAgorot).toBe(6000);
  f.run(finance, prepare);
  send(f, "TX2");
  expect(f.s.payouts.map(p => p.feesAgorot)).toEqual([2000, 0]);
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
  f.run(driver, { ...close, countedAgorot: 5000, note: "₪10 missing" });
  const [electronic, cash] = f.s.remittances.slice(-2);
  expect(electronic).toMatchObject({ method: "electronic", expectedAgorot: 9000, receivedAgorot: 9000 });
  expect(cash).toMatchObject({ method: "cash", expectedAgorot: 6000, receivedAgorot: 5000 });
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
