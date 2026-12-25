import { expect, it } from "vitest";
import { admin, conserved, create, dispatch, driver, fixture, other, proof, receipt, shop, user, window } from "./fixtures";
import {
  cashInHand, execute, nextStep, parcelFor, runFor, type Command, type Holder, type Parcel,
} from "./index";

const parcelId = "ABU-1", parcelIds = [parcelId];
const confirm = { type: "confirmParcel", parcelId, window } as const;
const pickup = { type: "markPickedUp", parcelId } as const;
const hub = { type: "arriveAtHub", parcelIds } as const;
const send = { type: "startDelivery", parcelIds } as const;
const failure = { type: "reportFailure", parcelId, reason: "no_answer", owner: "dispatch" } as const;
const assign = (userId: string) => ({ type: "assignParcels", parcelIds, assignee: { kind: "driver", userId } } as const);
const carrier = { type: "assignParcels", parcelIds, assignee: { kind: "carrier" } } as const;
const complete = { type: "completeDelivery", parcelId, ...proof, receipt } as const;
const retry = { type: "scheduleRetry", parcelId, window: { ...window, to: "14:00" }, buyerAgreed: true } as const;
const back = { type: "startReturn", parcelId, reason: "Changed size" } as const;
const hand = { type: "handBackReturn", parcelId, receivedBy: "Samar" } as const;

it("ends a zero-receipt shift with an audit and no remittance, stopping only this driver’s sharing", () => {
  const f = fixture();
  for (const id of [driver, other]) {
    f.run(id, { type: "shareLocation", at: f.s.settings.hub.at, source: "pretend" });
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

it("allows a local dispatcher to receive a driver's parcel at the hub but no other driver scans", () => {
  const f = fixture();
  f.s.users.find(u => u.id === dispatch)!.areaIds = ["hebron"];
  f.run(shop, create);
  f.run(dispatch, confirm);
  f.run(dispatch, assign(driver));
  f.blocked(dispatch, pickup, "not_found");
  f.run(driver, pickup);
  const outside = { ...f.s, users: f.s.users.map(u => u.id === dispatch ? { ...u, areaIds: ["dura"] } : u) };
  expect(execute(outside, user(dispatch), hub, f.env)).toMatchObject({ ok: false, error: { code: "not_found" } });
  f.blocked(other, hub, "not_found");
  f.run(dispatch, hub);
  expect(f.parcel().history.at(-1)?.type).toBe("arrived_hub");
  expect(f.s.audit.at(-1)?.by).toBe(dispatch);
  f.blocked(dispatch, send, "not_found");
});

it("accepts the exact end of a Hebron window but rejects a past end for confirmation and edits", () => {
  const f = fixture();
  f.run(shop, create);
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
    else if (e.type === "arrived_hub") holder = { kind: "hub" };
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
  expect(step(shop, create)).toBe("confirm");
  expect(step(dispatch, confirm)).toBe("assign_pickup");
  return { f, step };
}

it("keeps the shop as holder through editing, a hold, reassignment and cancellation", () => {
  const { step, f } = route();
  const since = f.parcel().createdAt;
  step(shop, { type: "editParcel", parcelId, draft: create.draft });
  expect(step(dispatch, assign(driver))).toBe("pick_up");
  expect(step(dispatch, { type: "placeHold", parcelId, reason: "check_order" })).toBe("decide");
  step(dispatch, { type: "liftHold", parcelId });
  step(dispatch, assign(other));
  expect(parcelFor(f.s, user(driver), parcelId)).toBeNull();
  expect(runFor(f.s, user(driver), driver, window.day, f.now)?.doneToday).toEqual([]);
  expect(step(shop, { type: "cancelParcel", parcelId, reason: "Duplicate" })).toBe("none");
  expect(f.parcel()).toMatchObject({ holder: { kind: "shop" }, holderSince: since });
});

it("refuses a carrier delivery dated before the parcel left the hub", () => {
  const { step, f } = route();
  step(dispatch, assign(driver));
  step(driver, pickup);
  step(driver, hub);
  const at = f.now.toISOString();
  step(dispatch, carrier);
  step(dispatch, send);
  f.blocked(dispatch, { type: "importCarrierReport", rows: [{ line: 1, parcelId, at, outcome: "delivered",
    amountAgorot: 15000, receiptNumber: "C1", method: "cash", signedBy: "Safa" }] }, "wrong_status");
  expect(f.parcel().holder.kind).toBe("carrier");
});

it("preserves the first leg when a mixed batch or the next driver's area or capacity blocks assignment", () => {
  const f = fixture();
  f.s.users.find(u => u.id === other)!.maxStops = 1;
  f.run(shop, create);
  f.run(dispatch, confirm);
  f.run(dispatch, assign(driver));
  f.run(driver, pickup);
  f.run(driver, hub);
  const second = f.out({ ...create.draft, invoiceNumber: "2" });
  f.blocked(dispatch, { ...carrier, parcelIds: [parcelId, second] }, "wrong_status");
  f.run(admin, { type: "changeRoles", userId: other, roles: ["driver"], areaIds: ["dura"] });
  f.blocked(dispatch, assign(other), "area_unavailable");
  f.run(admin, { type: "changeRoles", userId: other, roles: ["driver"], areaIds: [] });
  f.run(driver, { ...failure, parcelId: second });
  f.run(driver, { ...hub, parcelIds: [second] });
  f.blocked(dispatch, { ...assign(other), parcelIds: [parcelId, second] }, "driver_full");
  expect(f.s.parcels.every(p => p.assignee?.kind === "driver" && p.assignee.userId === driver)).toBe(true);
  f.s.parcels.forEach(checkHistory);
});

it.each([driver, dispatch])("supports a direct delivery and retry by %s without a hub scan", who => {
  const { step, f } = route();
  step(dispatch, who === driver ? assign(driver) : carrier);
  expect(step(who, pickup)).toBe("to_hub");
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

it.each([[driver, other], [driver, dispatch], [dispatch, other], [driver, driver]])(
  "credits pickup to %s and delivery and money to %s", (first, last) => {
    const { step, f } = route();
    step(dispatch, first === dispatch ? carrier : assign(first));
    step(first, pickup);
    step(dispatch, hub);
    const since = f.now.toISOString();
    f.blocked(first, hub, "wrong_status");
    expect(nextStep({ ...f.parcel(), assignee: null })).toBe("assign_delivery");
    expect(step(dispatch, last === dispatch ? carrier : assign(last))).toBe("start_delivery");
    expect(f.parcel()).toMatchObject({ holder: { kind: "hub" }, holderSince: since });
    if (first !== last) {
      f.blocked(first, send, "not_found");
      if (first === driver) expect(parcelFor(f.s, user(driver), parcelId)).toBeNull();
    }
    step(last, send);
    expect(f.parcel().holder).toEqual(f.parcel().assignee);
    step(last, complete);
    const collector = last === dispatch ? "carrier" : last;
    expect(f.parcel().entries[0].by).toBe(collector);
    const run = (id: string) => runFor(f.s, user(dispatch), id === dispatch ? null : id, window.day, f.now)!;
    expect(run(last).inHandAgorot).toBe(15000);
    expect(run(first).doneToday.map(p => p.id)).toEqual(parcelIds);
    if (first !== last) expect(run(first).inHandAgorot).toBe(0);
    for (const id of [driver, other]) expect(cashInHand(f.s, id).totalAgorot).toBe(id === collector ? 15000 : 0);
    if (last !== dispatch) {
      step(last, { type: "endShift", countedAgorot: 15000 });
      expect(f.s.remittances[0].source).toEqual({ kind: "driver", userId: last });
      expect(run(last).inHandAgorot).toBe(0);
    }
    conserved(f.s, f.now);
  },
);

it.each(["retry", "return", "return first"])("receives a failed parcel at the hub again for %s", path => {
  const { step, f } = route();
  step(dispatch, assign(driver));
  step(driver, pickup);
  step(driver, hub);
  step(driver, send);
  step(driver, failure);
  expect(f.parcel().holder).toEqual(assign(driver).assignee);
  if (path === "return first") {
    step(dispatch, back);
    f.blocked(dispatch, assign(other), "wrong_status");
  }
  const status = f.parcel().status;
  step(driver, hub);
  expect(f.parcel()).toMatchObject({ status, holder: { kind: "hub" } });
  expect(f.parcel().history.filter(e => e.type === "arrived_hub")).toHaveLength(2);
  f.blocked(dispatch, hub, "wrong_status");
  step(dispatch, assign(other));
  if (path === "retry") step(dispatch, retry);
  if (path === "return") step(dispatch, back);
  expect(nextStep(f.parcel())).toBe("start_delivery");
  const messages = f.s.messages.length;
  step(other, send);
  expect(f.parcel().holder).toEqual(assign(other).assignee);
  if (path === "retry") step(other, complete);
  else {
    expect(f.s.messages).toHaveLength(messages);
    expect(nextStep(f.parcel())).toBe("hand_back");
    f.blocked(driver, hand, "not_found");
    step(other, hand);
    expect(f.parcel().holder).toEqual({ kind: "shop" });
  }
  expect(nextStep(f.parcel())).toBe("none");
});

it.each(["delivered", "failed", "returned"] as const)("replays missing carrier scans for %s", outcome => {
  const { step, f } = route();
  step(dispatch, carrier);
  if (outcome === "returned") {
    step(dispatch, pickup);
    step(dispatch, back);
    step(dispatch, hub);
  }
  const at = f.now.toISOString();
  step(dispatch, { type: "importCarrierReport", rows: [{ line: 1, parcelId, outcome, at,
    amountAgorot: outcome === "delivered" ? 15000 : 0, receiptNumber: outcome === "delivered" ? "C1" : "",
    method: "cash", signedBy: "Safa", reason: "no_answer" }] });
  expect(f.parcel().holderSince).toBe(at);
  expect(f.parcel().holder.kind).toBe(outcome === "failed" ? "carrier" : outcome === "delivered" ? "buyer" : "shop");
});
