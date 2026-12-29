import { expect, it } from "vitest";
import { dispatch, driver, fixture, other, owner, shop, user } from "./fixtures";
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
  f.run(driver, { ...close, carry });
  expect(carryFor(f.s, user(shop), f.now)).toEqual([]);
  const limited = { ...f.s, users: f.s.users.map(u => u.id === dispatch ? { ...u, areaIds: ["dura"] } : u) };
  expect(carryFor(limited, user(dispatch), f.now)).toEqual([]);
  expect(carryFor(f.s, user(dispatch), f.now)).toMatchObject([{ id, due: false, reason: carry.reason }]);
  f.now.setDate(f.now.getDate() + 1);
  expect(carryFor(f.s, user(owner), f.now)).toMatchObject([{ id, due: true }]);
  f.run(driver, { type: "arriveAtHub", parcelIds: [id] });
  expect(driverLoad(f.s, user(driver))).toEqual([]);
  expect(carryFor(f.s, user(owner), f.now)).toEqual([]);
  f.blocked(driver, { ...close, carry }, "wrong_status");
  f.run(driver, close);
});
