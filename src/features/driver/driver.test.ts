import { describe, expect, it } from "vitest";
import {
  createSeedState, dayOf, execute, parcelsFor, runFor, type Command, type Env,
} from "@/domain";
import { emptyDraft, paymentHint, validDraft } from "./payment";
import { driver, fixture as delivery, user } from "@/domain/fixtures";
import {
  atHubNext, canUpdate, destination, nextVisit, outstanding, ownParcel, runSections, scanId, startable, stopPath,
} from "./route";

function fixture(userId: string) {
  let id = 0;
  const env: Env = { newId: () => String(++id), now: () => new Date("2026-12-25T11:00:00Z") };
  const actor = { kind: "user", userId } as const;
  let state = createSeedState(env);

  function read() {
    const assigned = parcelsFor(state, actor);
    const run = runFor(state, actor, userId, dayOf(env.now()), env.now())!;
    const sections = runSections(run, assigned);
    return { run, sections, assigned, next: nextVisit(run, sections) };
  }

  function move(command: Command) {
    const result = execute(state, actor, command, env);
    if (!result.ok) throw new Error(result.error.code);
    state = result.value;
    return read();
  }
  return { read, move };
}

describe("today's route", () => {
  it("keeps the pickup total as IDs are confirmed, then switches to the hub", () => {
    const { read, move } = fixture("u-driver-2");
    const { next } = read();
    expect(next?.kind).toBe("shop");
    const ids = next!.parcels.map(p => p.id);
    expect(ids).toHaveLength(4);
    expect(next!.parcels.some(canUpdate)).toBe(false);
    expect(next!.parcels.map(destination)).toEqual(["shop", "shop", "shop", "shop"]);
    for (const parcelId of ids.slice(0, 3)) move({ type: "markPickedUp", parcelId });
    expect(read().sections.pickups[0]).toMatchObject({ total: 4, collected: 3 });
    // The shop's warehouse is a stop of its own before the hub.
    const store = move({ type: "markPickedUp", parcelId: ids[3] });
    expect(store.sections.pickups.map(p => p.place.name.en)).toEqual(["Warehouse"]);
    expect(store.next).toMatchObject({ kind: "shop", parcels: [{}] });
    ids.push(store.next!.parcels[0].id);
    const picked = move({ type: "markPickedUp", parcelId: ids[4] });
    expect(picked.next?.kind).toBe("hub");
    expect(picked.next!.parcels.every(p => destination(p) === "hub")).toBe(true);
    expect(picked.next?.parcels.map(p => p.id)).toEqual(ids);
    const dropped = move({ type: "arriveAtHub", parcelIds: ids });
    expect(dropped.sections.toHub).toHaveLength(0);
    expect(dropped.sections.fromHub.map(p => p.id)).toEqual(ids);
    expect(dropped.sections.fromHub.every(startable)).toBe(true);
    // When only the hub parcels are left, departing comes before navigation.
    const hubOnly = { ...dropped.sections, deliveries: dropped.sections.fromHub, returns: [] };
    expect(nextVisit(dropped.run, hubOnly)?.kind).toBe("depart");
    expect(dropped.sections.fromHub.every(p => destination(p) === "hub")).toBe(true);
    const started = move({ type: "startDelivery", parcelIds: ids });
    expect(started.sections.fromHub).toHaveLength(0);
    expect(started.next?.kind).toBe("stop");
    expect(started.sections.deliveries.every(canUpdate)).toBe(true);
    expect(started.sections.deliveries.every(p => destination(p) === "buyer")).toBe(true);
  });

  it("separates the two legs, keeps handoffs unique and orders deliveries as assigned", () => {
    const { read, move } = fixture("u-driver-1");
    const { assigned, sections, run } = read();
    expect(assigned.every(p => ownParcel(p, "u-driver-1") && !ownParcel(p, "u-driver-2"))).toBe(true);
    expect(sections.toHub.every(atHubNext)).toBe(true);
    expect(sections.holds.every(p => !startable(p))).toBe(true);
    expect(sections.deliveries).toEqual(run.deliveries.filter(p => !atHubNext(p)));
    const shown = [...sections.toHub, ...sections.deliveries, ...sections.returns, ...sections.holds,
      ...sections.done, ...sections.other].map(p => p.id);
    expect(new Set(shown).size).toEqual(shown.length);
    const failed = run.deliveries.find(p => p.status === "out_for_delivery")!;
    const attempt = move({ type: "reportFailure", parcelId: failed.id, owner: "dispatch", reason: "no_answer" });
    expect(attempt.sections.toHub.some(p => p.id === failed.id)).toBe(true);
    expect(attempt.sections.done.some(p => p.id === failed.id)).toBe(false);
    expect(attempt.sections.toHub.find(p => p.id === failed.id)).toMatchObject({ status: "attempt_failed" });
    expect(destination(attempt.sections.toHub.find(p => p.id === failed.id)!)).toBe("hub");
  });

  it("keeps a new-date request visible while pausing navigation and updates", () => {
    const f = delivery();
    const id = f.out();
    f.run({ kind: "buyer", token: f.parcel().buyerToken },
      { type: "buyerReschedule", preferredDay: "2026-12-26" });
    const actor = user(driver);
    const run = runFor(f.s, actor, driver, dayOf(f.now), f.now)!;
    const sections = runSections(run, parcelsFor(f.s, actor));
    expect(sections.holds.map(p => p.id)).toEqual([id]);
    expect(nextVisit(run, sections)).toBeNull();
    expect(destination(sections.holds[0])).toBeNull();
    expect(canUpdate(sections.holds[0])).toBe(false);
  });

  it("never offers a second collection when finance already recorded the balance", () => {
    const { assigned } = fixture("u-driver-1").read();
    const later = assigned.find(p => p.id === "ABU-1008")!;
    expect(later.entries).toHaveLength(1);
    expect(outstanding(later)).toBe(0);
    expect(outstanding(assigned.find(p => p.money === "part_paid")!)).toBe(5000);
  });

  it("normalizes pasted IDs and keeps route parameters isolated", () => {
    for (const input of ["abu-1012 ", " ١٠١٢", "ABU 1012", "abu1012", "۱۰۱۲"]) {
      expect(scanId(input)).toBe("ABU-1012");
    }
    expect(scanId("unknown")).toBe("UNKNOWN");
    expect(stopPath("id/?")).toBe("/driver/stops/id%2F%3F");
  });
});

describe("payment form", () => {
  it("distinguishes an empty field from invalid, forbidden and excessive payments", () => {
    expect(paymentHint("", 15000, true).error).toBe("empty");
    expect(paymentHint("50.005", 15000, true).error).toBe("invalid");
    expect(paymentHint("0", 15000, true).error).toBe("zero");
    expect(paymentHint("149.99", 15000, false).error).toBe("full");
    expect(paymentHint("150.01", 15000, true).error).toBe("over");
    expect(paymentHint("150", 15000, false)).toEqual({ amount: 15000, remaining: 0 });
    expect(paymentHint("١٢٠٫٧٥", 15000, true)).toEqual({ amount: 12075, remaining: 2925 });
  });

  it("only restores complete drafts with known payment methods", () => {
    expect(validDraft(emptyDraft)).toBe(true);
    expect(validDraft({ ...emptyDraft, method: "electronic", paper: true })).toBe(true);
    for (const value of [null, {}, { ...emptyDraft, method: "unknown" }, { ...emptyDraft, amount: 100 }]) {
      expect(validDraft(value)).toBe(false);
    }
  });
});
