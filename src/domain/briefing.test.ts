import { expect, it } from "vitest";
import { briefingFor } from "./briefing";
import { pickupCancellation } from "./dispatch";
import { conversationsFor } from "./conversations";
import { roadReview } from "./disruptions";
import { admin, create, dispatch, draft, driver, finance, fixture, owner, shop, user, window } from "./fixtures";
import { lateSince } from "./rules";

const actor = user(dispatch);
const delay = (minutesLate: number) => ({ kind: "running_late" as const, minutesLate });

it("flags a new shipment for assignment and waits for the buyer only after acceptance", () => {
  const f = fixture();
  const data = () => briefingFor(f.s, actor, f.now)!;
  f.run(shop, create);
  const parcelId = f.parcel().id;
  expect(data().scheduled).toMatchObject([{ parcel: { id: parcelId }, checks: ["driver"] }]);
  expect(data().unconfirmed).toHaveLength(0);
  f.run(dispatch, { type: "assignParcels", parcelIds: [parcelId], assignee: { kind: "driver", userId: driver } });
  expect(data().checks).toMatchObject([{ parcel: { id: parcelId }, checks: ["reply"] }]);
  f.run(driver, pickupCancellation(f.parcel(parcelId)));
  expect(data().checks).toMatchObject([{ parcel: { id: parcelId }, checks: ["driver"] }]);
});

it("includes prepaid delivery fees and excludes returns, future windows and blocked collections", () => {
  const f = fixture();
  const open = f.out(), paid = f.out({ ...draft, invoiceNumber: "2", payment: "prepaid", itemAgorot: 0 });
  const back = f.out({ ...draft, invoiceNumber: "3" });
  const tomorrow = f.out({ ...draft, invoiceNumber: "4" });
  const held = f.out({ ...draft, invoiceNumber: "5" });
  f.run(dispatch, { type: "startReturn", parcelId: back, reason: "Return" });
  f.run(dispatch, { type: "placeHold", parcelId: held, reason: "other" });
  f.run(dispatch, { type: "changeWindow", parcelId: tomorrow, window: { ...window, day: "2026-12-26" } });
  f.run({ kind: "buyer", token: f.parcel(paid).buyerToken }, { type: "buyerConfirm" });
  const data = briefingFor(f.s, actor, f.now)!;
  expect(data.expectedAgorot).toBe(17000);
  expect(data.scheduled.map(x => x.parcel.id)).toEqual([open, paid, held]);
  expect(data.ready.map(x => x.parcel.id)).toEqual([paid]);
  expect(data.checks.find(x => x.parcel.id === held)?.checks).toContain("hold");
  expect(data.unconfirmed.map(x => x.parcel.id)).toEqual([open, held]);
  expect(data.returns.map(p => p.id)).toEqual([back]);
  // The assignment limit counts every parcel still on a driver, even future work.
  expect(data.capacity.find(d => d.key === driver)?.load).toBe(5);
  expect(briefingFor(f.s, user(owner), f.now)?.expectedAgorot).toBe(17000);
});

it("keeps counts, stops and disruption candidates within a dispatcher's area", () => {
  const f = fixture(true);
  f.s.users.find(u => u.id === dispatch)!.areaIds = ["hebron"];
  for (const id of [shop, driver, finance]) expect(briefingFor(f.s, user(id), f.now)).toBeNull();
  const data = briefingFor(f.s, actor, f.now)!;
  expect(data.areas.map(a => a.area.id)).toEqual(["hebron"]);
  expect(data.roads.map(a => a.area.id)).toEqual(["hebron"]);
  expect(data.roads[0].candidates.every(p => p.buyer.areaId === "hebron")).toBe(true);
  expect(data.deliveries.every(row => row.parcel.buyer.areaId === "hebron")).toBe(true);
  expect(briefingFor(f.s, user(admin), f.now)?.roads.every(g => !g.canAct)).toBe(true);
});

it("warns of a predicted miss before the deadline, clears on a fresh update and separates expired work", () => {
  const f = fixture();
  const id = f.out();
  const read = () => briefingFor(f.s, actor, f.now)!;
  expect(read().atRisk).toEqual([]);
  f.now.setTime(Date.parse("2026-12-25T12:40:00Z"));
  f.run(driver, { type: "sendDriverUpdate", parcelIds: [id], update: delay(30) });
  expect(read().atRisk[0]).toMatchObject({ parcel: { id }, risk: { delay: 30 } });
  expect(read().atRisk[0].risk!.miss).toBeGreaterThanOrEqual(10);
  expect(read().late).toEqual([]);
  f.run(driver, { type: "sendDriverUpdate", parcelIds: [id], update: { kind: "on_time" } });
  expect(read().atRisk).toEqual([]);
  f.now.setTime(Date.parse("2026-12-25T13:00:01Z"));
  expect(read().atRisk).toEqual([]);
  expect(read().late.map(p => p.id)).toEqual([id]);
});

it("reviews specific stops, keeps separate holds, and clears the report without losing its history", () => {
  const f = fixture();
  const id = f.out(), another = f.out({ ...draft, invoiceNumber: "2" }), check = f.out({ ...draft, invoiceNumber: "3" });
  f.run(driver, { type: "sendDriverUpdate", parcelIds: [id], update: { kind: "checkpoint" } });
  f.run(dispatch, { type: "placeHold", parcelId: check, reason: "other" });
  const read = () => briefingFor(f.s, actor, f.now)!;
  const group = read().roads[0];
  expect(read().checks.find(row => row.parcel.id === id)?.checks).toContain("access");
  expect(read().late).toEqual([]);
  expect(group.reported.map(p => p.id)).toEqual([id]);
  expect(group.candidates.map(p => p.id)).toEqual([id, another]);
  expect(group.protectedCount).toBe(1);
  const review = roadReview("hebron", group.candidates);
  const command = { type: "placeHold", parcelId: id, reason: "road_closed", review } as const;
  const before = f.s;
  expect(f.parcel().hold).toBeNull();
  f.blocked(driver, command, "not_allowed");
  f.run(dispatch, command);
  expect(f.s.audit.slice(before.audit.length).map(e => e.subject.id).sort()).toEqual([id, another]);
  expect(f.s.messages.slice(before.messages.length).filter(m => m.to.kind === "driver")).toHaveLength(2);
  f.blocked(dispatch, command, "wrong_status");
  expect(read().roads[0].held).toHaveLength(2);
  const resume = roadReview("hebron", read().roads[0].held);
  f.run(dispatch, { type: "liftHold", parcelId: id, review: resume });
  expect(read().roads).toEqual([]);
  expect(read().checks.find(row => row.parcel.id === id)?.checks).not.toContain("access");
  expect(lateSince(f.parcel(), f.now)).toBeNull();
  expect(f.parcel().history.some(e => e.update?.kind === "checkpoint")).toBe(true);
  expect(f.parcel(check).hold?.reason).toBe("other");
  expect(f.s.messages.filter(m => m.template === "road_resumed")).toHaveLength(6);
});

it("resumes a road group atomically with one new window and notifies each person once", () => {
  const f = fixture();
  const id = f.out(), other = f.out({ ...draft, invoiceNumber: "2" });
  const newTime = { ...window, day: "2026-12-26" };
  const booked = f.out({ ...draft, invoiceNumber: "3" });
  f.run(dispatch, { type: "changeWindow", parcelId: booked, window: newTime });
  for (const parcelId of [id, other]) f.run(dispatch, { type: "placeHold", parcelId, reason: "road_closed" });
  const review = roadReview("hebron", [f.parcel(id), f.parcel(other)]);
  const command = { type: "liftHold", parcelId: id, review: { ...review, window: newTime } } as const;
  const before = f.s;
  f.blocked(dispatch, { ...command, review: { ...review, window: { ...newTime, to: "09:00" } } }, "missing_field");
  expect(f.s).toBe(before);
  f.run(dispatch, command);
  for (const parcelId of [id, other]) {
    const parcel = f.parcel(parcelId);
    expect(parcel).toMatchObject({ hold: null, window: newTime, buyerReply: { state: "waiting" } });
    expect(parcel.history.slice(-2).map(e => e.type)).toEqual(["hold_lifted", "window_changed"]);
    const notices = f.s.messages.slice(before.messages.length).filter(m => m.parcelId === parcelId);
    expect(notices.map(m => m.to.kind).sort()).toEqual(["buyer", "driver", "shop"]);
    expect(notices.every(m => m.values.window.includes(newTime.day))).toBe(true);
  }
  expect(f.parcel(booked).window).toEqual(newTime);
});

it("rejects a stale or out-of-area selection as one batch and leaves unrelated holds intact", () => {
  const f = fixture();
  f.s.users.find(u => u.id === dispatch)!.areaIds = ["hebron"];
  const id = f.out(), other = f.out({ ...draft, invoiceNumber: "2" });
  f.run(driver, { type: "sendDriverUpdate", parcelIds: [id], update: { kind: "road_closed" } });
  const selected = [f.parcel(id), f.parcel(other)];
  const command = { type: "placeHold", parcelId: id, reason: "road_closed" } as const;
  f.blocked(dispatch, { ...command, review: roadReview("dura", selected) }, "not_found");
  f.blocked(dispatch, { ...command, review: roadReview("hebron", [selected[0], selected[0]]) }, "missing_field");
  f.run(dispatch, { type: "placeHold", parcelId: other, reason: "other" });
  const before = f.s;
  f.blocked(dispatch, { ...command, review: roadReview("hebron", selected) }, "wrong_status");
  f.blocked(dispatch, { type: "liftHold", parcelId: other, review: roadReview("hebron", [f.parcel(other)]) }, "wrong_status");
  expect(f.s).toBe(before);
  expect(f.parcel().hold).toBeNull();
  f.run(driver, { type: "sendDriverUpdate", parcelIds: [id], update: { kind: "on_my_way" } });
  expect(briefingFor(f.s, actor, f.now)?.roads).toEqual([]);
});

it("sends each revised window and confirmed retry to all three people and clears old delays", () => {
  const f = fixture();
  const parcelId = f.out();
  f.run(driver, { type: "sendDriverUpdate", parcelIds: [parcelId], update: { kind: "checkpoint" } });
  const check = (to: string) => {
    const messages = f.s.messages.slice(-3);
    expect(messages.map(m => m.to.kind).sort()).toEqual(["buyer", "driver", "shop"]);
    expect(messages.every(m => m.parcelId === parcelId && m.values.window.endsWith(to))).toBe(true);
    const thread = conversationsFor(f.s, user(driver)).find(t => t.kind === "driver")!;
    expect(thread.last).toMatchObject({ type: "message", message: { template: "delivery_revised" } });
    expect(lateSince(f.parcel(), f.now)).toBeNull();
  };
  f.run(dispatch, { type: "changeWindow", parcelId, window: { ...window, from: "12:30", to: "15:00" } });
  check("15:00");
  f.run(driver, { type: "reportFailure", parcelId, reason: "road_closed", owner: "dispatch" });
  expect(lateSince(f.parcel(), f.now)).toBeTruthy();
  f.run(dispatch, { type: "scheduleRetry", parcelId, buyerAgreed: true, window: { ...window, from: "13:00", to: "17:00" } });
  check("17:00");
});
