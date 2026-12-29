import { expect, it } from "vitest";
import { conserved, dispatch, draft, driver, fixture, other, owner, proof, receipt, shop, user, window } from "./fixtures";
import { cashInHand } from "./reads";
import { carryFor, driverLoad } from "./shift";

const close = { type: "endShift", countedAgorot: 0 } as const;

it("requires every parcel in the van even when cash balances, and stops reminders on handoff", () => {
  const f = fixture();
  const id = f.out();
  f.run(driver, { type: "reportFailure", parcelId: id, owner: "dispatch", reason: "no_answer" });
  expect(driverLoad(f.s, user(driver)).map(p => p.id)).toEqual([id]);
  expect(driverLoad(f.s, user(other))).toEqual([]);
  f.blocked(driver, close, "wrong_status");
  const carry = { parcelIds: [id], until: "2026-12-26", reason: "Call again" };
  f.blocked(driver, { ...close, carry: { ...carry, until: "2026-12-25" } }, "missing_field");
  f.blocked(driver, { ...close, carry: { ...carry, reason: "" } }, "missing_field");
  f.blocked(driver, { ...close, carry: { ...carry, parcelIds: ["ABU-99"] } }, "wrong_status");
  f.blocked(other, { ...close, carry }, "wrong_status");
  expect(cashInHand(f.s, driver)).toMatchObject({ collectedAgorot: 0, earnedAgorot: 0, handOverAgorot: 0 });
  f.run(driver, { ...close, carry });
  expect(f.s.remittances).toHaveLength(0);
  expect(carryFor(f.s, user(shop), f.now)).toEqual([]);
  const limited = { ...f.s, users: f.s.users.map(u => u.id === dispatch ? { ...u, areaIds: ["dura"] } : u) };
  expect(carryFor(limited, user(dispatch), f.now)).toEqual([]);
  expect(carryFor(f.s, user(dispatch), f.now)).toMatchObject([{ id, due: false, reason: carry.reason }]);
  f.now.setDate(f.now.getDate() + 1);
  expect(carryFor(f.s, user(owner), f.now)).toMatchObject([{ id, due: true }]);
  f.run(dispatch, { type: "startReturn", parcelId: id, reason: "Order cancelled" });
  expect(carryFor(f.s, user(owner), f.now)).toMatchObject([{ id, due: true }]);
  f.run(driver, { type: "handBackReturn", parcelId: id, receivedBy: "Samar" });
  expect(driverLoad(f.s, user(driver))).toEqual([]);
  expect(carryFor(f.s, user(owner), f.now)).toEqual([]);
  f.blocked(driver, { ...close, carry }, "wrong_status");
  f.run(driver, close);
});

it("settles only the completed delivery when a return and an undelivered parcel stay with the driver", () => {
  const f = fixture();
  const delivered = f.out();
  f.run(driver, { type: "completeDelivery", parcelId: delivered, ...proof, receipt });
  const returning = f.out({ ...draft, invoiceNumber: "RETURN", feeAgorot: 3000 });
  f.run(dispatch, { type: "startReturn", parcelId: returning, reason: "Changed order" });
  const kept = f.out({ ...draft, invoiceNumber: "LATER", payment: "prepaid", itemAgorot: 0, feeAgorot: 1500 });
  const carry = { parcelIds: [returning, kept], until: "2026-12-26", reason: "Next shift" };
  expect(cashInHand(f.s, driver)).toMatchObject({
    collectedAgorot: 15000, earnedAgorot: 2000, handOverAgorot: 13000, driverOwedAgorot: 0,
  });
  f.run(driver, { ...close, countedAgorot: 13000, carry });
  expect(f.s.remittances).toMatchObject([{ parcelIds: [delivered], expectedAgorot: 13000,
    driverFees: [{ parcelId: delivered, amountAgorot: 2000 }] }]);
  expect(cashInHand(f.s, driver)).toMatchObject({ collectedAgorot: 0, earnedAgorot: 0, handOverAgorot: 0 });
  conserved(f.s, f.now);
});

it("keeps a carried parcel on the same driver through a retry until delivery", () => {
  const f = fixture();
  const id = f.out();
  f.run(driver, { type: "reportFailure", parcelId: id, owner: "dispatch", reason: "no_answer" });
  const carry = { parcelIds: [id], until: "2026-12-26", reason: "Retry tomorrow" };
  f.run(driver, { ...close, carry });
  f.now.setUTCDate(f.now.getUTCDate() + 1);
  f.run(dispatch, { type: "scheduleRetry", parcelId: id, window: { ...window, day: carry.until }, buyerAgreed: true });
  f.run(driver, { type: "startDelivery", parcelIds: [id] });
  expect(carryFor(f.s, user(dispatch), f.now)).toMatchObject([{ id, due: true }]);
  f.run(driver, { type: "completeDelivery", parcelId: id, ...proof, receipt });
  expect(carryFor(f.s, user(dispatch), f.now)).toEqual([]);
});
