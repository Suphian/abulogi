import { expect } from "vitest";
import {
  createSeedState, execute, moneyLedger, offersFor, overview, shopTotals, type Actor, type AppState,
  type Command, type Env, type ErrorCode, type ParcelDraft, type ReceiptInput,
} from "./index";
import { moneyStatus, outstanding, sharesFor } from "./money";

export const owner = "u-owner", admin = "u-admin", finance = "u-finance", approver = "u-approver";
export const shop = "u-shop-shoes", dispatch = "u-dispatch", driver = "u-driver-1", other = "u-driver-2";
export const user = (userId: string): Actor => ({ kind: "user", userId });
export const window = { day: "2026-12-25", from: "10:00", to: "13:00" };
export const draft: ParcelDraft = {
  invoiceNumber: "S-150", weightGrams: 900, size: "small", payment: "on_delivery", itemAgorot: 13000, feeAgorot: 2000,
  buyer: { areaId: "hebron", locality: { en: "Hebron", ar: "الخليل" }, name: "Safa", phone: "+970599000099",
    landmark: "Book shop" },
};
export const receipt: ReceiptInput = { amountAgorot: 15000, number: "C-01", method: "cash", paper: false };
export const proof = { signedBy: "Safa", signaturePath: "M1 2L3 4" };
export const create = { type: "createParcel", submitKey: "key", draft } as const;

export function freeze<T>(data: T): T {
  if (data && typeof data === "object" && !Object.isFrozen(data)) {
    Object.freeze(data);
    for (const item of Object.values(data)) freeze(item);
  }
  return data;
}

export function fixture(seeded = false) {
  let seq = 0;
  const now = new Date("2026-12-25T10:00:00Z");
  const env: Env = { now: () => new Date(now), newId: () => "test-" + ++seq };
  let state = createSeedState(env);
  if (!seeded) {
    state = { ...state, nextParcelNumber: 1, parcels: [], callCodes: {}, payouts: [], audit: [], issues: [],
      messages: [], remittances: [], driverLocations: [], customers: [], areas: state.areas.map(a => ({ ...a, paused: null })) };
    // A team of two is enough to test a rule.
    state.users = state.users.filter(u => u.id !== "u-driver-3");
  }
  const actor = (who: string | Actor) => typeof who === "string" ? user(who) : who;
  function run(who: string | Actor, command: Command) {
    const result = execute(freeze(state), actor(who), freeze(command), env);
    if (!result.ok) throw new Error(command.type + " " + JSON.stringify(result.error));
    state = result.value;
    return state;
  }
  function blocked(who: string | Actor, command: Command, code: ErrorCode) {
    const result = execute(freeze(state), actor(who), freeze(command), env);
    expect(result, command.type).toMatchObject({ ok: false, error: { code } });
  }
  function out(order = draft, id = "ABU-" + state.nextParcelNumber) {
    run(shop, { ...create, submitKey: id, draft: order });
    run(dispatch, { type: "assignParcels", parcelIds: [id], assignee: { kind: "driver", userId: driver } });
    run(driver, { type: "markPickedUp", parcelId: id });
    run(driver, { type: "startDelivery", parcelIds: [id] });
    return id;
  }
  function offer(who: string, ...ids: string[]) {
    const card = offersFor(state, user(who), now)
      .find(o => o.parcelIds.length === ids.length && ids.every(id => o.parcelIds.includes(id)));
    if (!card) throw new Error("No offer for " + ids.join());
    return { parcelIds: card.parcelIds, terms: card.terms };
  }
  return { get s() { return state; }, env, now, run, blocked, out, offer,
    parcel: (id = "ABU-1") => state.parcels.find(p => p.id === id)! };
}

/** A new order that no driver has accepted yet. */
export function waiting(f: Pick<ReturnType<typeof fixture>, "s" | "run">, who = shop, changes: Partial<ParcelDraft> = {}) {
  const id = "ABU-" + f.s.nextParcelNumber;
  f.run(who, { ...create, submitKey: id, draft: { ...draft, invoiceNumber: id, ...changes } });
  return id;
}

export function conserved(s: AppState, now: Date) {
  const o = overview(s, user(finance), now)!;
  const ledger = moneyLedger(s, user(finance));
  const external = ledger.filter(r => r.movesCash).reduce((sum, r) => sum + r.amountAgorot, 0);
  const held = o.withDriversAgorot + o.withCarrierAgorot + o.waitingForMatchAgorot + o.shortAgorot +
    o.readyForShopsAgorot + o.inPayoutsAgorot + o.feesEarnedAgorot + o.driverEarningsAgorot;
  const paidToDrivers = s.remittances.reduce((sum, r) => sum + (r.keptAgorot ?? 0) +
    (r.driverPaid ? r.driverOwedAgorot ?? 0 : 0), 0);
  expect(held - paidToDrivers).toBe(external);
  const gross = s.parcels.flatMap(p => p.entries).reduce((sum, e) =>
    sum + (e.kind === "payment" ? 1 : -1) * e.amountAgorot, 0);
  expect(held + o.paidToShopsAgorot).toBe(gross);
  for (const p of s.parcels) {
    expect(p.money, p.id).toBe(moneyStatus(p, s.payouts));
    if (p.status !== "delivered" && p.status !== "returned") continue;
    const receipts = p.entries.reduce((sum, e) => sum + (e.kind === "payment" ? e.amountAgorot : -e.amountAgorot), 0);
    const sent = s.payouts.filter(batch => batch.status === "paid").flatMap(batch => batch.lines)
      .reduce((sum, l) => l.parcelId === p.id ? sum + l.netAgorot : sum, 0);
    const { feeAgorot, serviceFeeAgorot } = sharesFor(p);
    expect(sent + outstanding(p) + feeAgorot + serviceFeeAgorot, p.id).toBe(receipts);
  }
  for (const shop of s.shops) {
    const t = shopTotals(s, user(owner), shop.id, now)!;
    expect(t.owedAgorot + t.paidAgorot + t.feesAgorot).toBe(t.collectedAgorot);
  }
}
