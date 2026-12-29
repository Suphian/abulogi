import { expect, it } from "vitest";
import { balanceFollowUpsFor, collectorsFor } from "./balanceFollowUps";
import { admin, approver, dispatch, draft, driver, finance, fixture, owner, proof, receipt, shop, user, window } from "./fixtures";

const assign = { type: "assignBalance", parcelId: "ABU-1", userId: finance, dueDay: window.day } as const;

function partial() {
  const f = fixture();
  const parcelId = f.out();
  f.run(driver, { type: "completeDelivery", parcelId, ...proof, partReason: "Pay later",
    receipt: { ...receipt, amountAgorot: 9000 } });
  return f;
}

it("restricts balance assignment and reminders to active finance and owner accounts", () => {
  const f = partial();
  for (const id of [admin, dispatch, driver, shop, approver]) {
    f.blocked(id, assign, "not_allowed");
    f.blocked(owner, { ...assign, userId: id }, "not_found");
    expect(collectorsFor(f.s, user(id))).toEqual([]);
    expect(balanceFollowUpsFor(f.s, user(id), f.now)).toEqual([]);
  }
  for (const dueDay of ["", "2026-12-24", "2026-02-30", "invalid"]) {
    f.blocked(finance, { ...assign, dueDay }, "missing_field");
  }
  f.run(owner, assign);
  const count = f.s.audit.length;
  f.run(owner, assign);
  expect(f.s.audit).toHaveLength(count);
  expect(collectorsFor(f.s, user(finance)).map(account => account.id)).toEqual([owner, finance]);
  f.run(owner, { type: "suspendUser", userId: finance });
  f.blocked(owner, assign, "not_found");
  expect(balanceFollowUpsFor(f.s, user(owner), f.now)[0].person).toBeUndefined();
  f.run(owner, { ...assign, userId: owner });
  expect(f.s.balanceFollowUps).toHaveLength(1);
  expect(balanceFollowUpsFor(f.s, user(owner), f.now)[0].person?.id).toBe(owner);
});

it("uses local due days, updates the balance after top-ups and drops fully paid or waived work", () => {
  const f = partial();
  const rows = () => balanceFollowUpsFor(f.s, user(finance), f.now);
  expect(rows()).toMatchObject([{ balanceAgorot: 6000, stage: "unassigned" }]);
  f.run(finance, { ...assign, dueDay: "2026-12-26" });
  expect(rows()[0].stage).toBe("scheduled");
  f.now.setTime(Date.parse("2026-12-25T22:00:00Z"));
  expect(rows()[0].stage).toBe("today");
  f.now.setTime(Date.parse("2026-12-26T22:00:00Z"));
  expect(rows()[0].stage).toBe("overdue");
  const payment = { type: "recordPayment", parcelId: assign.parcelId,
    receipt: { ...receipt, amountAgorot: 3000, number: "P-2" } } as const;
  f.run(finance, payment);
  expect(rows()).toMatchObject([{ balanceAgorot: 3000, stage: "overdue" }]);
  f.run(finance, { ...payment, receipt: { ...payment.receipt, number: "P-3" } });
  expect(rows()).toEqual([]);
  f.blocked(finance, assign, "nothing_owed");
  const waived = partial();
  waived.run(finance, assign);
  waived.run(finance, { type: "waiveBalance", parcelId: assign.parcelId, reason: "Discount" });
  expect(balanceFollowUpsFor(waived.s, user(owner), waived.now)).toEqual([]);
});

it("follows up only the unpaid delivery fee on a prepaid item", () => {
  const f = fixture();
  const parcelId = f.out({ ...draft, payment: "prepaid", itemAgorot: 0, prepaidAgorot: 20000 });
  f.run(driver, { type: "completeDelivery", parcelId, ...proof, partReason: "Pay later",
    receipt: { ...receipt, amountAgorot: 750 } });
  f.run(finance, assign);
  expect(balanceFollowUpsFor(f.s, user(finance), f.now)).toMatchObject([{ balanceAgorot: 1250 }]);
  f.run(finance, { type: "recordPayment", parcelId, receipt: { ...receipt, number: "REST", amountAgorot: 1250 } });
  expect(balanceFollowUpsFor(f.s, user(finance), f.now)).toEqual([]);
});
