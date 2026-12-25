import { expect, it, vi } from "vitest";
import * as engine from "./execute";
import {
  approver, conserved, create, dispatch, driver, finance, fixture, owner, proof, receipt, shop, user, window,
} from "./fixtures";
import { cashInHand, dayOf, moneyLedger, overview, parcelFor, shopLabel, type Command } from "./index";

it("runs the ₪150 launch order without charging the buyer for delivery", () => {
  const f = fixture();
  function step(who: string, command: Command) {
    const before = f.s.audit.length;
    f.run(who, command);
    expect(f.s.audit).toHaveLength(before + 1);
    conserved(f.s, f.now);
  }
  step(shop, create);
  const parcelId = f.parcel().id, parcelIds = [parcelId];
  expect(f.parcel().feeAgorot).toBe(2000);
  step(dispatch, { type: "confirmParcel", parcelId, window });
  step(dispatch, { type: "assignParcels", parcelIds, assignee: { kind: "driver", userId: driver } });
  step(driver, { type: "markPickedUp", parcelId });
  step(driver, { type: "startDelivery", parcelIds });
  step(driver, { type: "completeDelivery", parcelId, receipt, ...proof });
  const label = () => shopLabel(parcelFor(f.s, user(shop), parcelId)!);
  expect(label()).toBe("delivered_payout_pending");
  expect(cashInHand(f.s, driver).totalAgorot).toBe(15000);
  step(driver, { type: "endShift", countedAgorot: 15000 });
  expect(cashInHand(f.s, driver).totalAgorot).toBe(0);
  expect(f.parcel().money).toBe("collected");
  step(finance, { type: "matchRemittance", remittanceId: f.s.remittances[0].id });
  expect(f.parcel().money).toBe("reconciled");
  step(finance, { type: "preparePayout", shopId: "shop-shoes", parcelIds });
  const payoutId = f.s.payouts[0].id;
  expect(f.s.payouts[0].netAgorot).toBe(13000);
  f.blocked(finance, { type: "approvePayout", payoutId }, "own_payout");
  conserved(f.s, f.now);
  step(approver, { type: "approvePayout", payoutId });
  expect(label()).toBe("delivered_payout_pending");
  step(finance, { type: "confirmPayoutSent", payoutId, reference: "TR 01" });
  expect(label()).toBe("paid");
  expect(moneyLedger(f.s, user(owner)).map(r => r.kind).sort()).toEqual(["fee", "handover", "payment", "payout"]);
  expect(f.s.messages.filter(m => m.template === "payout_paid").map(m => m.to.kind)).toEqual(["shop", "finance"]);
});

it("balances the seed after each individual command, including each intermediate handover", () => {
  const apply = engine.applyCommand;
  const spy = vi.spyOn(engine, "applyCommand").mockImplementation((state, actor, command, env) => {
    const changed = apply(state, actor, command, env);
    conserved(state, env.now());
    return changed;
  });
  try {
    const { s } = fixture(true);
    expect(spy).toHaveBeenCalledTimes(s.audit.length + s.driverLocations.length);
  } finally {
    spy.mockRestore();
  }
});

it("seeds linked histories, balanced books, every workflow state and active routes", () => {
  const { s, now } = fixture(true);
  conserved(s, now);
  const o = overview(s, user(owner), now)!;
  expect(Object.values(o.parcelsByStatus).every(n => n > 0)).toBe(true);
  expect(o.overdueShops).toBeGreaterThan(0);
  expect(new Set(s.parcels.map(p => p.money))).toEqual(new Set(["to_collect", "nothing_to_collect", "part_paid",
    "collected", "short", "reconciled", "in_payout", "paid", "refunded", "closed"]));
  expect(new Set(s.parcels.flatMap(p => p.hold ? [p.hold.reason] : []))).toEqual(new Set([
    "area_paused", "buyer_refused", "road_closed", "check_order", "other"]));
  expect(new Set(s.payouts.map(b => b.status)).size).toBe(4);
  expect(new Set(s.remittances.map(r => r.status)).size).toBe(3);
  expect(s.driverLocations.map(l => l.source)).toEqual(["pretend", "pretend"]);
  const users = new Set(s.users.map(u => u.id));
  const ids = new Set(s.parcels.map(p => p.id));
  expect(ids.size).toBe(s.parcels.length);
  expect(new Set(s.parcels.map(p => p.buyerToken)).size).toBe(ids.size);
  for (const loc of s.driverLocations) {
    expect(users.has(loc.userId)).toBe(true);
    expect(s.parcels.some(p => p.status === "out_for_delivery" && p.window?.day === dayOf(now) &&
      p.assignee?.kind === "driver" && p.assignee.userId === loc.userId)).toBe(true);
  }
  const entries = s.parcels.flatMap(p => p.entries);
  expect(new Set(entries.map(e => e.id)).size).toBe(entries.length);
  for (const p of s.parcels) {
    expect(s.areas.some(a => a.id === p.buyer.areaId)).toBe(true);
    expect(s.shops.some(x => x.id === p.shopId)).toBe(true);
    if (p.assignee?.kind === "driver") expect(users.has(p.assignee.userId)).toBe(true);
    if (p.feePayoutId) expect(s.payouts.some(b => b.id === p.feePayoutId && b.status !== "rejected")).toBe(true);
    expect(p.history.map(e => e.at)).toEqual(p.history.map(e => e.at).sort());
    expect(p.history.every(e => Date.parse(e.at) <= now.getTime() &&
      (users.has(e.by) || ["carrier", "buyer"].includes(e.by)))).toBe(true);
    for (const e of p.entries) {
      if (e.remittanceId) expect(s.remittances.find(r => r.id === e.remittanceId)?.entryIds).toContain(e.id);
      if (e.payoutId) expect(s.payouts.find(b => b.id === e.payoutId)?.lines.flatMap(l => l.entryIds)).toContain(e.id);
    }
  }
  for (const r of s.remittances) {
    const es = entries.filter(e => r.entryIds.includes(e.id));
    expect(es).toHaveLength(r.entryIds.length);
    expect(es.reduce((n, e) => n + e.amountAgorot, 0)).toBe(r.expectedAgorot);
    expect(r.parcelIds.every(id => ids.has(id))).toBe(true);
  }
  for (const b of s.payouts) {
    expect(b.lines.reduce((n, l) => n + l.netAgorot, 0)).toBe(b.netAgorot);
    expect(b.netAgorot).toBe(b.collectedAgorot - b.feesAgorot);
    expect(b.approvedBy).not.toBe(b.preparedBy);
    for (const line of b.lines) {
      const p = s.parcels.find(p => p.id === line.parcelId)!;
      expect(p.shopId).toBe(b.shopId);
      expect(line.entryIds.every(id => p.entries.some(e => e.id === id))).toBe(true);
    }
  }
  for (const i of s.issues) expect(ids.has(i.parcelId) && users.has(i.openedBy)).toBe(true);
  for (const m of s.messages) {
    if (m.parcelId) expect(ids.has(m.parcelId)).toBe(true);
    if (m.payoutId) expect(s.payouts.some(b => b.id === m.payoutId)).toBe(true);
    if (m.link) expect(s.parcels.some(p => p.id === m.parcelId && m.link === "/b/" + p.buyerToken)).toBe(true);
  }
  const subjects = { parcel: s.parcels, issue: s.issues, shop: s.shops, area: s.areas, user: s.users,
    settings: [{ id: "company" }], payout: s.payouts, remittance: s.remittances };
  for (const a of s.audit) {
    expect(subjects[a.subject.kind].some(x => x.id === a.subject.id)).toBe(true);
    expect(users.has(a.by) || a.by === "buyer").toBe(true);
  }
});
