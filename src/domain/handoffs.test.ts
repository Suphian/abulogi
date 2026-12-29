import { expect, it } from "vitest";
import { pickupCancellation } from "./dispatch";
import { create, dispatch, driver, fixture, other, proof, receipt, shop, user, window } from "./fixtures";
import {
  execute, nextStep, offersFor, parcelFor, runFor, type Command, type Holder, type Parcel,
} from "./index";

const parcelId = "ABU-1", parcelIds = [parcelId];
const pickup = { type: "markPickedUp", parcelId } as const;
const send = { type: "startDelivery", parcelIds } as const;
const failure = { type: "reportFailure", parcelId, reason: "no_answer", owner: "dispatch" } as const;
const assign = (userId: string) => ({ type: "assignParcels", parcelIds, assignee: { kind: "driver", userId } } as const);
const carrier = { type: "assignParcels", parcelIds, assignee: { kind: "carrier" } } as const;
const complete = { type: "completeDelivery", parcelId, ...proof, receipt } as const;
const retry = { type: "scheduleRetry", parcelId, window: { ...window, from: "13:00", to: "14:00" }, buyerAgreed: true } as const;
const back = { type: "startReturn", parcelId, reason: "Changed size" } as const;
const hand = { type: "handBackReturn", parcelId, receivedBy: "Samar" } as const;

it("ends a zero-receipt shift with an audit and no remittance, stopping only this driver’s sharing", () => {
  const f = fixture();
  for (const id of [driver, other]) {
    f.run(id, { type: "shareLocation", at: f.s.shops[0].at!, source: "pretend" });
  }
  f.blocked(driver, { type: "endShift", countedAgorot: 1 }, "nothing_to_hand_over");
  f.run(driver, { type: "endShift", countedAgorot: 0 });
  expect(f.s.remittances).toEqual([]);
  expect(f.s.driverLocations.map(l => l.userId)).toEqual([other]);
  expect(f.s.audit).toMatchObject([{ action: "endShift", by: driver, subject: { kind: "user", id: driver } }]);
});

it("rejects a retry that ended last week even when the order predates it", () => {
  const f = fixture();
  f.out();
  f.run(driver, failure);
  f.now.setUTCDate(f.now.getUTCDate() + 8);
  const retry = { type: "scheduleRetry", parcelId, buyerAgreed: true, window: { ...window, day: "2026-12-26" } } as const;
  expect(execute(f.s, user(dispatch), retry, f.env)).toMatchObject({
    ok: false, error: { code: "wrong_status", field: "window" },
  });
});

it.each([driver, dispatch])("allows %s to cancel only before pickup, in scope, and returns it to the board", who => {
  const f = fixture();
  f.run(shop, create);
  f.blocked(dispatch, pickupCancellation(f.parcel()), "wrong_status");
  f.run(dispatch, assign(driver));
  const cancel = { ...pickupCancellation(f.parcel()), reason: "Flat tyre" };
  expect(f.parcel()).toMatchObject({ status: "confirmed", assignee: assign(driver).assignee });
  f.blocked(dispatch, pickup, "not_found");
  f.blocked(other, cancel, "not_found");
  f.blocked(shop, cancel, "not_allowed");
  const outside = { ...f.s, users: f.s.users.map(u => u.id === dispatch ? { ...u, areaIds: ["dura"] } : u) };
  expect(execute(outside, user(dispatch), cancel, f.env)).toMatchObject({ error: { code: "not_found" } });
  expect(f.parcel().boardSince).toBe(f.parcel().createdAt);
  f.now.setMinutes(f.now.getMinutes() + 15);
  f.run(who, cancel);
  expect(f.parcel().boardSince).toBe(f.now.toISOString());
  expect(f.parcel()).toMatchObject({ status: "submitted", assignee: null, stopOrder: null, cancelledDrivers: [driver] });
  expect(f.parcel().history.at(-1)).toMatchObject({ type: "pickup_cancelled", by: who, note: cancel.reason });
  expect(parcelFor(f.s, user(driver), parcelId)).toBeNull();
  expect(f.s.messages.filter(m => m.to.kind === "shop").map(m => m.template))
    .toEqual(["pickup_accepted", "pickup_cancelled_shop"]);
  f.blocked(driver, pickup, "not_found");
  f.run(dispatch, carrier);
  expect(f.parcel().status).toBe("confirmed");
  expect(f.s.messages.filter(m => m.template === "pickup_accepted")).toHaveLength(2);
  f.run(dispatch, pickup);
  f.blocked(dispatch, cancel, "wrong_status");
});

it("refuses a repeated dispatch cancellation after another driver accepts", () => {
  const f = fixture();
  f.run(shop, create);
  f.run(dispatch, assign(driver));
  const cancel = pickupCancellation(f.parcel());
  f.run(dispatch, cancel);
  f.run(other, { type: "setOnline", online: true });
  const [offer] = offersFor(f.s, user(other), f.now);
  f.run(other, { type: "acceptOffer", parcelIds: offer.parcelIds, terms: offer.terms });
  f.blocked(dispatch, cancel, "assignment_changed");
  expect(f.parcel()).toMatchObject({ status: "confirmed", assignee: assign(other).assignee, cancelledDrivers: [driver] });
});

it("rejects stale cancellations as a batch even if the same driver has the stop again", () => {
  const f = fixture();
  f.run(shop, create);
  f.run(shop, { ...create, submitKey: "two", draft: { ...create.draft, invoiceNumber: "2" } });
  f.run(dispatch, { ...assign(driver), parcelIds: [parcelId, "ABU-2"] });
  const both = pickupCancellation(f.parcel("ABU-2"), f.parcel());
  f.run(dispatch, assign(other));
  f.run(dispatch, assign(driver));
  f.blocked(dispatch, both, "assignment_changed");
  f.blocked(driver, both, "assignment_changed");
  f.blocked(dispatch, { ...both, assignmentIds: {} }, "assignment_changed");
  f.run(driver, pickupCancellation(f.parcel("ABU-2"), f.parcel()));
  expect(f.s.parcels.map(p => p.status)).toEqual(["submitted", "submitted"]);
});

it("accepts the exact end of a Hebron window but rejects a past end for edits", () => {
  const f = fixture();
  f.now.setUTCHours(8);
  f.run(shop, create);
  f.run(dispatch, assign(driver));
  f.now.setUTCHours(10);
  const confirm = { type: "changeWindow", parcelId } as const;
  const expired = { ...window, to: "11:59" };
  f.blocked(dispatch, { ...confirm, window: expired }, "wrong_status");
  f.run(dispatch, { ...confirm, window: { ...window, to: "12:00" } });
  f.now.setTime(+f.now + 1);
  f.blocked(dispatch, { type: "changeWindow", parcelId, window: { ...window, to: "12:00" } }, "wrong_status");
  f.run(dispatch, { type: "changeWindow", parcelId, window });
});

function checkHistory(p: Parcel) {
  let holder: Holder = { kind: "shop" };
  let since = p.createdAt;
  for (const e of p.history) {
    const moving = e.type === "picked_up" || e.type === "out_for_delivery" ||
      (e.type === "return_started" && !!e.holder);
    if (moving) holder = e.by === "carrier" ? { kind: "carrier" } : { kind: "driver", userId: e.by };
    else if (e.type === "submitted" || e.type === "returned") holder = { kind: "shop" };
    else if (e.type === "delivered") holder = { kind: "buyer" };
    else {
      expect(e.holder, e.type).toBeUndefined();
      continue;
    }
    expect(e.holder, e.type).toEqual(holder);
    expect(Date.parse(e.at)).toBeGreaterThanOrEqual(Date.parse(since));
    since = e.at;
  }
  expect(p.holder, p.id).toEqual(holder);
  expect(p.holderSince, p.id).toBe(since);
}

it("replays custody from the seed's history, including after payment, holds and cancellation", () => {
  for (const p of fixture(true).s.parcels) checkHistory(p);
});

function route() {
  const f = fixture();
  function step(who: string, command: Command) {
    f.now.setTime(+f.now + 60000);
    f.run(who, command);
    checkHistory(f.parcel());
    return nextStep(f.parcel());
  }
  expect(step(shop, create)).toBe("assign_pickup");
  return { f, step };
}

it("keeps the shop as holder through editing, a hold, reassignment and cancellation", () => {
  const { step, f } = route();
  const since = f.parcel().createdAt;
  step(shop, { type: "editParcel", parcelId, draft: create.draft });
  expect(step(dispatch, assign(driver))).toBe("pick_up");
  expect(step(dispatch, { type: "placeHold", parcelId, reason: "other" })).toBe("decide");
  step(dispatch, { type: "liftHold", parcelId });
  step(dispatch, assign(other));
  expect(parcelFor(f.s, user(driver), parcelId)).toBeNull();
  expect(runFor(f.s, user(driver), driver, window.day, f.now)?.doneToday).toEqual([]);
  expect(step(shop, { type: "cancelParcel", parcelId, reason: "Duplicate" })).toBe("none");
  expect(f.parcel()).toMatchObject({ holder: { kind: "shop" }, holderSince: since });
});

it("refuses a carrier delivery dated before the parcel started delivery", () => {
  const { step, f } = route();
  step(dispatch, carrier);
  step(dispatch, pickup);
  const at = f.now.toISOString();
  step(dispatch, send);
  f.blocked(dispatch, { type: "importCarrierReport", rows: [{ line: 1, parcelId, at, outcome: "delivered",
    amountAgorot: 15000, receiptNumber: "C1", method: "cash", signedBy: "Safa" }] }, "wrong_status");
  expect(f.parcel().holder.kind).toBe("carrier");
});

it("rolls back a mixed batch if a parcel has already left the shop", () => {
  const f = fixture();
  f.run(shop, create);
  f.run(dispatch, assign(driver));
  const second = f.out({ ...create.draft, invoiceNumber: "2" });
  for (const who of [driver, dispatch]) {
    f.blocked(who, pickupCancellation(f.parcel(), f.parcel(second)), "wrong_status");
  }
  f.blocked(dispatch, { ...carrier, parcelIds: [parcelId, second] }, "wrong_status");
  expect(f.s.parcels.every(p => p.assignee?.kind === "driver" && p.assignee.userId === driver)).toBe(true);
  f.s.parcels.forEach(checkHistory);
});

it.each([driver, dispatch])("supports a direct delivery and retry by %s", who => {
  const { step, f } = route();
  step(dispatch, who === driver ? assign(driver) : carrier);
  expect(step(who, pickup)).toBe("start_delivery");
  f.blocked(dispatch, assign(other), "wrong_status");
  expect(step(who, send)).toBe("deliver");
  f.blocked(dispatch, assign(other), "wrong_status");
  const since = f.parcel().holderSince;
  expect(step(who, failure)).toBe("decide");
  f.blocked(dispatch, assign(other), "wrong_status");
  expect(step(dispatch, retry)).toBe("start_delivery");
  expect(f.parcel().holderSince).toBe(since);
  step(who, send);
  expect(step(who, complete)).toBe("none");
  expect(f.parcel().entries[0].by).toBe(who === driver ? driver : "carrier");
  f.blocked(dispatch, assign(other), "wrong_status");
});

it("keeps a failed delivery with the same driver all the way back to pickup", () => {
  const { step, f } = route();
  step(dispatch, assign(driver));
  step(driver, pickup);
  step(driver, send);
  step(driver, failure);
  expect(step(dispatch, back)).toBe("hand_back");
  f.blocked(dispatch, assign(other), "wrong_status");
  f.blocked(other, hand, "not_found");
  expect(step(driver, hand)).toBe("none");
  expect(f.parcel().history.find(e => e.type === "returned")?.place).toEqual(f.s.shops[0].address);
});

it.each(["delivered", "failed", "returned"] as const)("replays missing carrier scans for %s", outcome => {
  const { step, f } = route();
  step(dispatch, carrier);
  if (outcome === "returned") {
    step(dispatch, pickup);
    step(dispatch, back);
  }
  const at = f.now.toISOString();
  step(dispatch, { type: "importCarrierReport", rows: [{ line: 1, parcelId, outcome, at,
    amountAgorot: outcome === "delivered" ? 15000 : 0, receiptNumber: outcome === "delivered" ? "C1" : "",
    method: "cash", signedBy: "Safa", reason: "no_answer" }] });
  expect(f.parcel().holderSince).toBe(at);
  expect(f.parcel().holder.kind).toBe(outcome === "failed" ? "carrier" : outcome === "delivered" ? "buyer" : "shop");
});
