import { expect, it } from "vitest";
import { admin, approver, conserved, draft, driver, finance, fixture, proof, receipt, shop, user, window } from "./fixtures";
import {
  boardNoticesFor, boardStatusFor, buyerView, cashInHand, offersFor, parcelFor, runFor, suggestFee,
  type ParcelDraft, type ParcelStatus,
} from "./index";
import { outstanding, sharesFor, shipmentAmounts } from "./money";
import { driverEarnings } from "./reads";

it("settles two raised fees on one pickup, collecting one item at the door and one delivery alone", () => {
  const f = fixture();
  f.s.users.find(u => u.id === driver)!.online = true;
  const merchant = user(shop), courier = user(driver);
  const orders = [
    { ...draft, invoiceNumber: "COD", itemAgorot: 20000 },
    { ...draft, invoiceNumber: "PAID", payment: "prepaid", itemAgorot: 0, prepaidAgorot: 20000 },
  ] satisfies ParcelDraft[];
  const ids = orders.map(order => {
    const quote = suggestFee(f.s, merchant, order, f.now)!;
    expect(quote.feeAgorot).toBe(2000);
    f.run(shop, { type: "createParcel", submitKey: order.invoiceNumber, draft: { ...order, feeAgorot: quote.feeAgorot } });
    return f.s.parcels.at(-1)!.id;
  });
  const cards = () => offersFor(f.s, courier, f.now);
  const earnings = () => driverEarnings(f.s, courier, window.day);
  function checkPrices(status: ParcelStatus, raised: boolean) {
    const fee = raised ? 2400 : 2000;
    ids.forEach((id, i) => {
      const p = f.parcel(id);
      const total = raised ? [22400, 2400][i] : [22000, 2000][i];
      const service = raised ? [560, 60][i] : [550, 50][i];
      const net = raised ? [19440, -60][i] : [19450, -50][i];
      expect(p).toMatchObject({ status, feeAgorot: fee, amountDueAgorot: total, serviceFeeBps: 250, serviceFeeAgorot: service });
      expect(shipmentAmounts(p)).toMatchObject({ fee, service, net });
      expect(buyerView(f.s, p.buyerToken)).toMatchObject({ itemAgorot: orders[i].itemAgorot,
        amountDueAgorot: total, feeAgorot: fee });
    });
    conserved(f.s, f.now);
  }

  checkPrices("submitted", false);
  expect(cards()[0].payAgorot).toBe(4000);
  expect(boardNoticesFor(f.s, merchant, f.now)).toEqual([]);
  f.now.setTime(+f.now + 5 * 60000);
  checkPrices("submitted", false);
  const notices = boardNoticesFor(f.s, merchant, f.now);
  expect(notices.map(m => m.values.amount)).toEqual(["2400", "2400"]);
  f.run(admin, { type: "saveSettings", settings: { ...f.s.settings, serviceFeeBps: 500 } });
  for (const parcelId of ids) {
    const status = boardStatusFor(f.s, merchant, parcelId, f.now)!;
    expect(status).toMatchObject({ state: "no_takers", raiseToAgorot: 2400 });
    f.run(shop, { type: "raiseFee", parcelId, feeAgorot: status.raiseToAgorot! });
  }
  checkPrices("submitted", true);
  expect(boardNoticesFor(f.s, merchant, f.now)).toEqual([]);
  const [combined] = cards();
  expect(combined.parcelIds.slice().sort()).toEqual(ids);
  expect(combined.pickups).toHaveLength(1);
  expect(combined.payAgorot).toBe(4800);
  f.run(driver, { type: "acceptOffer", parcelIds: combined.parcelIds, terms: combined.terms });
  checkPrices("confirmed", true);
  expect(f.s.offerAnswers).toMatchObject([{ accepted: true, feeAgorot: 4800 }]);
  const route = runFor(f.s, courier, driver, window.day, f.now)!;
  expect(route.toCollectAgorot).toBe(24800);
  expect(combined.addedKm).toBe(0); // The two towns coincide.
  expect(route.estimateFrom?.distanceKm).toBeGreaterThan(0); // The driver can now see the door.
  for (const parcelId of ids) {
    expect(parcelFor(f.s, courier, parcelId)).toMatchObject({ feeAgorot: 2400, serviceFeeBps: 0, serviceFeeAgorot: 0 });
    expect(earnings().byParcel.get(parcelId)).toBe(2400);
    f.run(driver, { type: "markPickedUp", parcelId });
  }
  checkPrices("picked_up", true);
  expect(earnings().todayAgorot).toBe(0);
  f.run(driver, { type: "startDelivery", parcelIds: ids });
  checkPrices("out_for_delivery", true);

  const lines = [
    { parcelId: ids[0], collectedAgorot: 22400, feeAgorot: 2400, serviceFeeAgorot: 560, netAgorot: 19440 },
    { parcelId: ids[1], collectedAgorot: 2400, feeAgorot: 2400, serviceFeeAgorot: 60, netAgorot: -60 },
  ];
  for (const [i, { parcelId, ...amounts }] of lines.entries()) {
    f.run(driver, { type: "completeDelivery", parcelId, ...proof,
      receipt: { ...receipt, number: "R-" + parcelId, amountAgorot: amounts.collectedAgorot } });
    expect(sharesFor(f.parcel(parcelId))).toEqual(amounts);
    expect(earnings().todayAgorot).toBe(i === 0 ? 2400 : combined.payAgorot);
    expect(cashInHand(f.s, driver)).toMatchObject({ collectedAgorot: i === 0 ? 22400 : 24800,
      earnedAgorot: i === 0 ? 2400 : 4800, keepAgorot: i === 0 ? 2400 : 4800, handOverAgorot: 20000, driverOwedAgorot: 0 });
  }
  checkPrices("delivered", true);
  f.run(driver, { type: "endShift", countedAgorot: 20000 });
  const [handover] = f.s.remittances;
  expect(handover).toMatchObject({ keptAgorot: 4800, expectedAgorot: 20000, receivedAgorot: 20000, driverOwedAgorot: 0 });
  expect(cashInHand(f.s, driver)).toMatchObject({ collectedAgorot: 0, earnedAgorot: 0, handOverAgorot: 0 });
  expect(earnings().todayAgorot).toBe(combined.payAgorot);
  f.run(finance, { type: "matchRemittance", remittanceId: handover.id });
  expect(ids.map(id => outstanding(f.parcel(id)))).toEqual([19440, -60]);
  // Selecting only the positive line must also settle the prepaid deduction.
  f.run(finance, { type: "preparePayout", shopId: f.parcel().shopId, parcelIds: [ids[0]] });
  const payoutId = f.s.payouts[0].id;
  const totals = { lines, collectedAgorot: 24800, driverFeesAgorot: 4800, serviceFeesAgorot: 620,
    feesAgorot: 5420, netAgorot: 19380 };
  expect(f.s.payouts[0]).toMatchObject({ ...totals, status: "prepared" });
  f.run(approver, { type: "approvePayout", payoutId });
  expect(f.s.payouts[0]).toMatchObject({ ...totals, status: "approved" });
  f.run(finance, { type: "confirmPayoutSent", payoutId, reference: "TEST-BUNDLE" });
  expect(f.s.payouts[0]).toMatchObject({ ...totals, status: "paid" });
  expect(ids.map(id => outstanding(f.parcel(id)))).toEqual([0, 0]);
  checkPrices("delivered", true);
});
