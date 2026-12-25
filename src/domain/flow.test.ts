import { describe, expect, it } from "vitest";
import { create, dispatch, draft, driver, fixture, other, proof, receipt, shop, user, window } from "./fixtures";
import { buyerView, exceptionsFor, execute, trackFor, type Command, type ParcelStatus } from "./index";

const parcelId = "ABU-1", parcelIds = [parcelId];
const assign = { type: "assignParcels", parcelIds, assignee: { kind: "driver", userId: driver } } as const;
const pickup = { type: "markPickedUp", parcelId } as const;
const send = { type: "startDelivery", parcelIds } as const;
const complete = { type: "completeDelivery", parcelId, receipt, ...proof } as const;
const fail = { type: "reportFailure", parcelId, reason: "no_money", owner: "dispatch", note: "private" } as const;
const retry = { type: "scheduleRetry", parcelId, buyerAgreed: true, window: { ...window, to: "14:00" } } as const;
const back = { type: "startReturn", parcelId, reason: "Exchange" } as const;
const hand = { type: "handBackReturn", parcelId, receivedBy: "Samar" } as const;
const confirm = { type: "confirmParcel", parcelId, window } as const;
const request = { type: "requestReturn", parcelId, reason: "Exchange" } as const;
const hold = { type: "placeHold", parcelId, reason: "other", note: "internal" } as const;
const lift = { type: "liftHold", parcelId } as const;
const states: ParcelStatus[] = ["submitted", "confirmed", "picked_up", "out_for_delivery",
  "attempt_failed", "returning", "returned", "delivered", "cancelled"];
const before: ParcelStatus[] = ["submitted", "confirmed"];
const moving: ParcelStatus[] = ["picked_up", "out_for_delivery", "attempt_failed"];
const cases: [string, Command, ParcelStatus[], ParcelStatus?][] = [
  [shop, { type: "editParcel", parcelId, draft }, before],
  [shop, { type: "requestPickup", parcelIds }, before],
  [shop, { type: "cancelParcel", parcelId, reason: "New size" }, before, "cancelled"],
  [shop, request, moving],
  [dispatch, confirm, ["submitted"], "confirmed"],
  [dispatch, assign, ["confirmed"]],
  [dispatch, { type: "changeWindow", parcelId, window }, ["confirmed", "picked_up", "out_for_delivery"]],
  [driver, pickup, ["confirmed"], "picked_up"],
  [driver, { type: "arriveAtHub", parcelIds }, ["picked_up"]],
  [driver, send, ["picked_up"], "out_for_delivery"],
  [driver, complete, ["out_for_delivery"], "delivered"],
  [driver, fail, ["out_for_delivery"], "attempt_failed"],
  [dispatch, retry, ["attempt_failed"], "picked_up"],
  [dispatch, back, moving, "returning"],
  [driver, hand, ["returning"], "returned"],
];

describe.each(cases)("%s %o", (who, command, allowed, next) => {
  it.each(states)("from %s", status => {
    const f = fixture();
    f.run(shop, create);
    const p = { ...f.parcel(), status, assignee: assign.assignee, window };
    const result = execute({ ...f.s, parcels: [p] }, user(who), command, f.env);
    if (allowed.includes(status)) {
      expect(result.ok && result.value.parcels[0].status).toBe(next ?? status);
    } else expect(result).toMatchObject({ ok: false, error: { code: "wrong_status" } });
  });
});

it("requires a window and assignment and checks each stop before committing a batch", () => {
  const f = fixture();
  f.run(shop, create);
  f.blocked(dispatch, { ...confirm, window: { ...window, to: "" } }, "missing_field");
  f.run(dispatch, confirm);
  f.blocked(driver, pickup, "not_found");
  f.run(dispatch, assign);
  f.run(driver, pickup);
  f.blocked(driver, { ...send, parcelIds: [parcelId, "unknown"] }, "not_found");
  expect(f.parcel().status).toBe("picked_up");
});

it("blocks each movement while held, then allows one agreed retry with a different window", () => {
  const f = fixture();
  f.run(shop, create);
  f.run(dispatch, confirm);
  f.run(dispatch, assign);
  for (const cmd of [pickup, send, complete]) {
    f.run(dispatch, hold);
    f.blocked(driver, cmd, "on_hold");
    f.run(dispatch, lift);
    if (cmd !== complete) f.run(driver, cmd);
  }
  f.blocked(driver, { ...fail, reason: undefined } as unknown as Command, "missing_field");
  f.blocked(driver, { ...fail, owner: undefined } as unknown as Command, "missing_field");
  f.run(driver, fail);
  f.run(dispatch, hold);
  f.blocked(dispatch, retry, "on_hold");
  f.run(dispatch, lift);
  f.blocked(dispatch, { ...retry, buyerAgreed: false }, "buyer_not_agreed");
  f.blocked(dispatch, { ...retry, window }, "missing_field");
  f.run(dispatch, retry);
  expect(f.parcel().retryUsed).toBe(true);
  f.run(driver, send);
  f.run(driver, fail);
  f.blocked(dispatch, retry, "retry_used");
  f.run(shop, request);
  expect(f.parcel().status).toBe("attempt_failed");
  f.run(dispatch, back);
  f.blocked(driver, { ...hand, receivedBy: " " }, "missing_field");
  f.run(driver, hand);
  expect(f.parcel().returnedTo?.name).toBe("Samar");
  expect(f.parcel().money).toBe("closed");
  const delays = f.s.messages.filter(m => m.values.reason === "no_money");
  expect(new Set(delays.map(m => m.to.kind))).toEqual(new Set(["dispatch", "shop"]));
  const buyers = f.s.messages.filter(m => m.to.kind === "buyer");
  expect(JSON.stringify(buyers)).not.toMatch(/no_money|private|internal/);
  expect(buyers.find(m => m.template === "buyer_confirm_request")).toMatchObject({
    link: "/b/" + f.parcel().buyerToken, values: { amount: "15000", support: f.s.settings.supportPhone,
      window: "2026-12-25 10:00-13:00" },
  });
});

it("keeps a refusal reported at the door on hold for dispatch", () => {
  const f = fixture();
  f.out();
  f.run(driver, { ...fail, reason: "buyer_refused" });
  expect(f.parcel().hold?.reason).toBe("buyer_refused");
  f.blocked(dispatch, retry, "on_hold");
  f.run(dispatch, back);
  expect(f.parcel().hold).toBeNull();
});

it("keeps unrelated holds on resume and blocks new orders while paused or inactive", () => {
  const f = fixture();
  f.out();
  f.run(dispatch, hold);
  f.run(shop, { ...create, submitKey: "two", draft: { ...draft, invoiceNumber: "two" } });
  const areaId = "hebron";
  f.run(dispatch, { type: "pauseArea", areaId, reason: "Snow" });
  expect(f.parcel("ABU-2").hold?.reason).toBe("area_paused");
  const third = { ...create, submitKey: "three", draft: { ...draft, invoiceNumber: "three" } };
  f.blocked(shop, third, "area_unavailable");
  f.blocked(dispatch, { ...lift, parcelId: "ABU-2" }, "on_hold");
  f.run(dispatch, { type: "resumeArea", areaId });
  expect(f.parcel().hold?.reason).toBe("other");
  expect(f.parcel("ABU-2").hold).toBeNull();
  f.run("u-admin", { type: "saveArea", area: { ...f.s.areas[0], active: false } });
  f.blocked(shop, third, "area_unavailable");
});

it("counts windows on the same day and open assignments, and sends one assignment message", () => {
  const f = fixture();
  f.s.areas[0].dailyCapacity = 1;
  f.s.users.find(u => u.id === driver)!.maxStops = 1;
  f.run(shop, create);
  f.run(shop, { ...create, submitKey: "two", draft: { ...draft, invoiceNumber: "two" } });
  f.run(dispatch, confirm);
  f.blocked(dispatch, { ...confirm, parcelId: "ABU-2" }, "area_full");
  f.run(dispatch, { ...confirm, parcelId: "ABU-2", window: { ...window, day: "2026-12-26" } });
  const both = [parcelId, "ABU-2"];
  f.blocked(dispatch, { ...assign, parcelIds: both }, "driver_full");
  f.run(dispatch, { ...assign, parcelIds: both, assignee: { kind: "driver", userId: other } });
  expect(f.s.messages.filter(m => m.template === "driver_assigned")).toHaveLength(1);
  f.run(other, pickup);
  f.run(other, send);
  f.run(dispatch, { type: "reorderStops", driverId: other, parcelIds: [...both].reverse() });
  expect(buyerView(f.s, f.parcel().buyerToken)?.stopsAhead).toBe(1);
  f.run(shop, { type: "cancelParcel", parcelId: "ABU-2", reason: "Mistake" });
  expect(buyerView(f.s, f.parcel().buyerToken)?.stopsAhead).toBe(0);
});

it.each([true, false])("records safe tracking places with hub=%s", hub => {
  const f = fixture();
  f.run(shop, { ...create, draft: { ...draft, buyer: { ...draft.buyer, areaId: "dura", locality: f.s.areas[2].name } } });
  f.run(dispatch, confirm);
  f.run(dispatch, assign);
  f.run(driver, pickup);
  if (hub) f.run(driver, { type: "arriveAtHub", parcelIds });
  expect(f.parcel().status).toBe("picked_up");
  f.run(driver, send);
  f.run(driver, complete);
  const track = trackFor(f.s, user(shop), parcelId);
  expect(buyerView(f.s, f.parcel().buyerToken)?.track).toEqual(track);
  const places = Object.fromEntries(track.map(e => [e.type, e.place?.en]));
  expect(places).toMatchObject({ submitted: "Hebron", picked_up: "Hebron", delivered: "Dura",
    out_for_delivery: hub ? f.s.settings.hub.name.en : "Hebron" });
  if (hub) expect(places.arrived_hub).toEqual(f.s.settings.hub.name.en);
  expect(track.every(e => !("by" in e) && !("note" in e))).toBe(true);
});

it.each(["checkpoint", "road_closed"] as const)("deduplicates %s per parcel for two minutes", kind => {
  const f = fixture();
  f.out();
  const second = f.out({ ...draft, invoiceNumber: "two" });
  const update = { type: "sendDriverUpdate", parcelIds, update: { kind } } as const;
  const original = f.run(driver, update);
  f.now.setTime(+f.now + 119999);
  expect(f.run(driver, update)).toBe(original);
  f.run(driver, { ...update, parcelIds: [parcelId, second] });
  expect(f.s.messages.filter(m => m.values.kind === kind)).toHaveLength(4);
  expect(exceptionsFor(f.s, user(dispatch), f.now).filter(e => e.kind === "late")).toHaveLength(2);
  f.now.setTime(+f.now + 1);
  f.run(driver, update);
  expect(f.parcel().history.filter(e => e.update)).toHaveLength(2);
  expect(buyerView(f.s, f.parcel().buyerToken)?.latestUpdate?.update.kind).toBe(kind);
});
