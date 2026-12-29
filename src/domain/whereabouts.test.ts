import { pickupCancellation } from "@/domain/dispatch";
import { describe, expect, it } from "vitest";
import { create, dispatch, draft, driver, fixture, other, proof, receipt, shop, window } from "./fixtures";
import type { AppState, Command, LatLng, Parcel, ParcelDraft } from "./index";
import { localNumber } from "./phone";
import { expectedArrival, mayFollow, whereabouts, type Detail, type Whereabouts } from "./whereabouts";

const parcelId = "ABU-1", parcelIds = [parcelId];
const dura = { en: "Dura", ar: "دورا" };
const center = { lat: 31.507, lng: 35.027 };
const door = { lat: 31.5112, lng: 35.0301 };
/** All a recipient may know about where the shop is. */
const atShop = { town: draft.buyer.locality, at: { lat: 31.5326, lng: 35.0998 } };
const onTheWay = { place: "to_you", town: dura, at: center } as const;
/** A point this many metres north of another one. */
const north = (at: LatLng, metres: number) => ({ lat: at.lat + metres / 111195, lng: at.lng });
const order = (mapPin?: LatLng, invoiceNumber = "S-1"): ParcelDraft => ({
  ...draft, invoiceNumber, buyer: { ...draft.buyer, areaId: "dura", locality: dura, mapPin },
});

type Step = [who: string, command: Command | "cancelPickup"];
type Assignee = Extract<Command, { type: "assignParcels" }>["assignee"];
const accept = (id = parcelId, assignee: Assignee = { kind: "driver", userId: driver }): Step =>
  [dispatch, { type: "assignParcels", parcelIds: [id], assignee }];
const pickup = { type: "markPickedUp", parcelId } as const;
const send = { type: "startDelivery", parcelIds } as const;
const hold = { type: "placeHold", parcelId, reason: "other" } as const;
const lift = { type: "liftHold", parcelId } as const;
const fail = { type: "reportFailure", parcelId, reason: "no_answer", owner: "dispatch" } as const;
const back = { type: "startReturn", parcelId, reason: "Exchange" } as const;
const handBack = { type: "handBackReturn", parcelId, receivedBy: "Samar" } as const;
const giveUp = "cancelPickup";
const ready: Step[] = [accept(), [driver, pickup], [driver, send]];

function journey(home = order(door)) {
  const f = fixture();
  f.run(shop, { ...create, draft: home });
  const see = (detail: Detail = "live", id = parcelId) => whereabouts(f.s, id, detail, f.now)!;
  /** The whole result, so a new field cannot slip through unnoticed. */
  function is(expected: Pick<Whereabouts, "place"> & Partial<Whereabouts>) {
    const full = { town: null, at: null, stopsAhead: null, driver: null, ...expected };
    expect(see()).toEqual(full);
    expect(see("place")).toEqual({ ...full, stopsAhead: null, driver: null });
  }
  function run(...steps: Step[]) {
    for (const [who, command] of steps) f.run(who, command === giveUp ? pickupCancellation(f.parcel()) : command);
  }
  const deliver = (id = parcelId) => f.run(driver, { type: "completeDelivery", parcelId: id, ...proof,
    receipt: { ...receipt, number: "R-" + id } });
  const share = (at: LatLng, source: "phone" | "pretend" = "phone") => f.run(driver, { type: "shareLocation", at, source });
  const wait = (minutes: number) => { f.now.setTime(+f.now + minutes * 60_000); };
  /** ABU-2, another customer the same driver visits first. */
  function neighbor(mapPin?: LatLng) {
    f.out(order(mapPin, "S-2"));
    f.run(dispatch, { type: "reorderStops", driverId: driver, parcelIds: ["ABU-2", parcelId] });
  }
  return { f, see, is, run, deliver, share, wait, neighbor };
}

describe("where a package is", () => {
  it("follows it from the shop to the door", () => {
    const { f, is, run, deliver, share } = journey();
    is({ place: "waiting", ...atShop });
    run(accept());
    is({ place: "coming", ...atShop });
    run([driver, pickup]);
    // It could be anywhere, so a point would be a guess.
    is({ place: "driver" });
    run([driver, send]);
    is(onTheWay);
    const at = north(door, 900);
    share(at);
    is({ ...onTheWay, stopsAhead: 0,
      driver: { at, door, vehicle: "van", seenAt: f.now.toISOString(), old: false, simulated: false } });
    deliver();
    is({ place: "delivered", town: dura });
  });

  it("only says who has it while the outside carrier does", () => {
    const { is, run } = journey();
    run(accept(parcelId, { kind: "carrier" }));
    is({ place: "coming", ...atShop });
    run([dispatch, pickup]);
    is({ place: "carrier" });
    run([dispatch, send]);
    is({ place: "carrier" });
    run([dispatch, back]);
    is({ place: "going_back" });
  });

  it("only says who has it while delivery is stopped", () => {
    const { is, run } = journey();
    run([dispatch, hold]);
    is({ place: "shop", ...atShop });
    run([dispatch, lift], accept(), [dispatch, hold]);
    is({ place: "shop", ...atShop });
    run([dispatch, lift], [driver, pickup], [dispatch, hold]);
    is({ place: "driver" });
    run([dispatch, lift], [driver, send], [dispatch, hold]);
    is({ place: "driver" });
    run([dispatch, lift], [driver, fail]);
    is({ place: "driver" });
    run([dispatch, { type: "scheduleRetry", parcelId, buyerAgreed: true, window: { ...window, from: "12:00", to: "14:00" } }]);
    is({ place: "driver" });
    run([driver, send]);
    is(onTheWay);
  });

  it("follows a return to the shop, and leaves a cancelled order there", () => {
    const { is, run } = journey();
    run(...ready, [dispatch, back]);
    is({ place: "going_back" });
    run([dispatch, hold]);
    is({ place: "driver" });
    run([dispatch, lift], [driver, handBack]);
    is({ place: "returned", ...atShop });

    const cancelled = journey();
    cancelled.run([shop, { type: "cancelParcel", parcelId, reason: "New size" }]);
    cancelled.is({ place: "cancelled" });
  });

  it("uses words alone for a place it cannot locate", () => {
    const { f, run } = journey();
    const look = (s = f.s) => whereabouts(s, parcelId, "live", f.now);
    // An address can be someone's home, so only a town we know by name is passed on.
    const address = { en: "12 Ein Sara Street", ar: "شارع عين سارة 12" };
    expect(look({ ...f.s, shops: f.s.shops.map(x => ({ ...x, address })) })).toMatchObject({ place: "waiting", town: null, at: null });
    run(...ready);
    expect(look({ ...f.s, areas: [] })).toMatchObject({ place: "to_you", town: dura, at: null });
    expect(whereabouts(f.s, "ABU-404", "live", f.now)).toBeNull();
  });

  it("never gives the shop's exact spot, only its town", () => {
    const { f, see } = journey();
    const { at } = f.s.shops[0];
    expect(see().at).not.toEqual(at);
    expect(JSON.stringify(see())).not.toContain(String(at!.lat));
  });
});

describe("the driver's position", () => {
  it("waits until this is the driver's next stop, and only counts what comes first", () => {
    const { f, see, run, deliver, share, wait, neighbor } = journey();
    run(...ready);
    neighbor(north(door, -1500));
    // A shop still to visit comes before every home.
    f.run(shop, { ...create, submitKey: "three", draft: order(undefined, "S-3") });
    run(accept("ABU-3"));
    share(north(door, 5000));
    expect(see().stopsAhead).toBeGreaterThan(1);
    expect(see().driver).toBeNull();
    f.run(driver, { ...pickup, parcelId: "ABU-3" });
    f.run(driver, { ...send, parcelIds: ["ABU-3"] });
    expect(see()).toEqual({ ...onTheWay, stopsAhead: 1, driver: null });
    expect(see("live", "ABU-2").driver).not.toBeNull();
    deliver("ABU-2");
    wait(3);
    share(north(door, 5000));
    expect(see()).toMatchObject({ stopsAhead: 0, driver: { at: north(door, 5000) } });
    // Whoever comes later still learns nothing but a number.
    expect(see("live", "ABU-3")).toMatchObject({ stopsAhead: 1, driver: null });
  });

  it("counts today's stops only, and drops a cancelled one", () => {
    const { f, see, run, share } = journey();
    run(...ready);
    share(north(door, 5000));
    expect(see().stopsAhead).toBe(0);
    const next = { parcelId: "ABU-2" } as const;
    f.run(shop, { ...create, submitKey: "two", draft: order(undefined, "S-2") });
    run(accept("ABU-2"));
    f.run(dispatch, { type: "reorderStops", driverId: driver, parcelIds: ["ABU-2", parcelId] });
    expect(see().stopsAhead).toBeGreaterThan(0);
    f.run(dispatch, { type: "changeWindow", ...next, window: { ...window, day: "2026-12-26" } });
    // Tomorrow's delivery still has a pickup today.
    expect(see().stopsAhead).toBe(1);
    f.run(dispatch, { type: "changeWindow", ...next, window: { ...window, from: "12:00", to: "14:00" } });
    expect(see().stopsAhead).toBeGreaterThan(0);
    f.run(shop, { type: "cancelParcel", ...next, reason: "Mistake" });
    expect(see().stopsAhead).toBe(0);
  });

  it.each([
    ["phone", "delivered"], ["phone", "attempt_failed"], ["pretend", "delivered"], ["pretend", "attempt_failed"],
  ] as const)("stays hidden near a home the driver has just left: %s, %s", (source, outcome) => {
    const { f, see, run, deliver, share, wait, neighbor } = journey();
    const home = north(door, 2000);
    run(...ready);
    neighbor(home);
    if (outcome === "delivered") deliver("ABU-2");
    else f.run(driver, { ...fail, parcelId: "ABU-2" });
    expect(f.parcel("ABU-2").status).toBe(outcome);
    wait(1);
    for (const away of [0, 120, 480]) {
      share(north(home, -away), source);
      expect(see(), away + " m").toEqual({ ...onTheWay, stopsAhead: null, driver: null });
    }
    share(north(home, -520), source);
    expect(see().driver?.at).toEqual(north(home, -520));
  });

  it("stays hidden until the driver has left the shop, which can be a home too", () => {
    const { f, see, run, share } = journey();
    const from = f.s.shops[0].at!;
    run(...ready);
    for (const away of [0, 180]) {
      share(north(from, away));
      expect(see().driver, away + " m").toBeNull();
    }
    share(north(from, 220));
    expect(see().driver).not.toBeNull();
  });

  it("stays hidden near a shop that just got a package back, and near the door that failed", () => {
    const { f, see, run, share, wait, neighbor } = journey();
    const at = f.s.shops[0].at!, home = north(door, 2000), parcelId = "ABU-2";
    run(...ready);
    neighbor(home);
    share(at);
    run([driver, { ...fail, parcelId }], [dispatch, { ...back, parcelId }], [driver, { ...handBack, parcelId }]);
    expect(f.parcel(parcelId).status).toBe("returned");
    // The phone has not reported since the hand-over.
    expect(see().driver).toBeNull();
    wait(1);
    for (const near of [north(at, 480), north(home, -480)]) {
      share(near);
      expect(see()).toEqual({ ...onTheWay, stopsAhead: null, driver: null });
    }
    for (const clear of [north(at, 520), north(home, -520)]) {
      share(clear);
      expect(see().driver?.at).toEqual(clear);
    }
  });

  it("treats a home without a map pin as anywhere in its town", () => {
    const { f, see, run, deliver, share, wait, neighbor } = journey();
    run(...ready);
    neighbor();
    deliver("ABU-2");
    wait(1);
    share(north(center, 1900));
    expect(see().driver).toBeNull();
    share(north(center, 2100));
    expect(see().driver).not.toBeNull();
    // If even the town is unknown, nothing is safe to show.
    const areas = f.s.areas.filter(a => a.id !== "dura");
    expect(whereabouts({ ...f.s, areas }, parcelId, "live", f.now)?.driver).toBeNull();
  });

  it("does not stop at a later customer's door either", () => {
    const { f, see, run, share } = journey();
    const later = north(door, 1200);
    run(...ready);
    f.out(order(later, "S-2"));
    share(north(later, 150));
    expect(see().driver).toBeNull();
    // Driving past on the way here is fine.
    share(north(later, -250));
    expect(see().driver).not.toBeNull();
    // Another driver's customers do not matter.
    f.run(shop, { ...create, submitKey: "three", draft: order(north(door, 700), "S-3") });
    share(north(door, 700));
    expect(see().driver).not.toBeNull();
  });

  it("ignores a phone position from before the last stop was finished", () => {
    const { see, run, deliver, share, wait, neighbor } = journey();
    run(...ready);
    neighbor(north(door, 3000));
    const far = north(door, 6000);
    share(far);
    wait(2);
    deliver("ABU-2");
    expect(see().driver).toBeNull();
    // The demo's own drivers do not send new positions by themselves.
    share(far, "pretend");
    wait(1);
    expect(see().driver?.at).toEqual(far);
    share(far);
    expect(see().driver?.at).toEqual(far);
  });

  it("says when it is old, and forgets yesterday's", () => {
    const { f, see, run, share, wait } = journey(order());
    run(...ready);
    const at = north(center, 3000), seenAt = f.now.toISOString();
    share(at);
    wait(4);
    expect(see().driver).toEqual({ at, door: null, vehicle: "van", seenAt, old: false, simulated: false });
    wait(1);
    expect(see().driver).toMatchObject({ seenAt, old: true });
    // A simulated driver keeps moving on the map, so it is always now.
    share(at, "pretend");
    wait(30);
    expect(see().driver).toMatchObject({ seenAt: f.now.toISOString(), old: false, simulated: true });
    wait(24 * 60);
    expect(see()).toEqual({ ...onTheWay, stopsAhead: null, driver: null });
  });

  it("is only allowed between the start of the delivery and its end, however long it was shared", () => {
    const { f, run, share, deliver } = journey();
    const allowed = () => mayFollow(f.s, f.parcel(), f.now);
    share(north(door, 900));
    expect(allowed()).toBe(false);
    run(accept());
    expect(allowed()).toBe(false);
    run([driver, pickup]);
    expect(allowed()).toBe(false);
    run([driver, send]);
    expect(allowed()).toBe(true);
    run([dispatch, hold]);
    expect(allowed()).toBe(false);
    run([dispatch, lift]);
    deliver();
    expect(allowed()).toBe(false);
  });

  it("waits for the driver to set out again on a second try", () => {
    const { f, run, share } = journey();
    const allowed = () => mayFollow(f.s, f.parcel(), f.now);
    run(...ready, [driver, fail],
      [dispatch, { type: "scheduleRetry", parcelId, buyerAgreed: true, window: { ...window, from: "12:00", to: "14:00" } }]);
    share(north(door, 900));
    expect(allowed()).toBe(false);
    run([driver, send]);
    expect(allowed()).toBe(true);
  });

  it("goes with a driver who cancels, also when they keep sharing and someone else takes over", () => {
    const { f, see, is, run, share } = journey();
    const allowed = () => mayFollow(f.s, f.parcel(), f.now);
    const beside = north(door, 300), theirs = north(door, 900);
    run(accept());
    share(beside);
    is({ place: "coming", ...atShop });
    run([driver, giveUp]);
    is({ place: "waiting", ...atShop });
    expect(allowed()).toBe(false);

    run(accept(parcelId, { kind: "driver", userId: other }), [other, pickup], [other, send]);
    share(beside);
    // The first driver is right around the corner. Only the second one counts, and has not shared yet.
    expect(allowed()).toBe(false);
    is(onTheWay);
    f.run(other, { type: "shareLocation", at: theirs, source: "phone" });
    expect(see().driver?.at).toEqual(theirs);
    // Nobody can cancel once it left the shop. If the data ever said so, the driver would be gone at once.
    f.blocked(other, pickupCancellation(f.parcel()), "wrong_status");
    const s = { ...f.s, parcels: [{ ...f.parcel(), assignee: null }] };
    expect(mayFollow(s, s.parcels[0], f.now)).toBe(false);
    expect(whereabouts(s, parcelId, "live", f.now)).toMatchObject({ stopsAhead: null, driver: null });
  });

  const endings: [string, string, Command][] = [
    ["cannot be delivered", driver, fail],
    ["is put on hold", dispatch, hold],
    ["goes back to the shop", dispatch, back],
    ["is asked back by the shop", shop, { type: "requestReturn", parcelId, reason: "Exchange" }],
    ["belongs to a driver who stops sharing", driver, { type: "stopSharingLocation" }],
    ["belongs to a driver who ends the shift", driver, { type: "endShift", countedAgorot: 0,
      carry: { parcelIds, until: "2026-12-26", reason: "Tomorrow" } }],
    ["belongs to a suspended driver", "u-admin", { type: "suspendUser", userId: driver }],
  ];
  it.each(endings)("is gone as soon as the package %s", (_, who, command) => {
    const { see, run, share } = journey();
    run(...ready);
    share(north(door, 900));
    expect(see().driver).not.toBeNull();
    run([who, command]);
    expect(see()).toMatchObject({ stopsAhead: null, driver: null });
  });

  it("is gone once the package is delivered, rescheduled or with another driver", () => {
    const { f, see, run, deliver, share } = journey();
    run(...ready);
    share(north(door, 900));
    const { buyerToken: token } = f.parcel();
    f.run({ kind: "buyer", token }, { type: "buyerReschedule", preferredDay: "2026-12-26" });
    expect(see()).toMatchObject({ place: "driver", stopsAhead: null, driver: null });
    f.run({ kind: "buyer", token }, { type: "buyerConfirm" });
    expect(see().driver).not.toBeNull();
    // Custody and assignment must agree before anyone is followed.
    const moved = { ...f.parcel(), assignee: { kind: "driver", userId: other } as const };
    expect(whereabouts({ ...f.s, parcels: [moved] }, parcelId, "live", f.now)?.driver).toBeNull();
    const handed = { ...f.parcel(), holder: { kind: "driver", userId: other } as const };
    expect(whereabouts({ ...f.s, parcels: [handed] }, parcelId, "live", f.now)?.driver).toBeNull();
    deliver();
    expect(see()).toMatchObject({ stopsAhead: null, driver: null });
  });

  it("never gives away another home, a phone number or a name, whoever is next", () => {
    const f = fixture();
    const homes = [0, 260, 700, 1900, 4000].map(metres => north(door, metres));
    const ids = homes.map((pin, i) => f.out(order(pin, "S-" + i)));
    // The part of a phone number that is the same under every code.
    const phones = [draft.buyer.phone, ...f.s.users.map(u => u.phone)].map(phone => localNumber(phone!)!.slice(1));
    const secrets = [...phones, draft.buyer.name, "ABU-",
      ...f.s.users.flatMap(u => [u.id, u.name.en, u.name.ar]), ...f.s.parcels.map(p => p.buyerToken)];
    let followed = 0;
    for (const id of ids) {
      for (const source of ["phone", "pretend"] as const) {
        homes.forEach((at, visited) => {
          f.run(driver, { type: "shareLocation", at, source });
          ids.forEach((viewer, own) => {
            const seen = JSON.stringify(whereabouts(f.s, viewer, "live", f.now));
            if (seen.includes("vehicle")) followed++;
            expect(secrets.filter(secret => seen.includes(secret))).toEqual([]);
            homes.forEach((home, i) => { if (i !== own) expect(seen, id + visited + own).not.toContain(String(home.lat)); });
          });
        });
      }
      f.run(driver, { type: "completeDelivery", parcelId: id, ...proof, receipt: { ...receipt, number: "R-" + id } });
      f.now.setTime(+f.now + 60_000);
    }
    // The search above means nothing if nobody was ever shown.
    expect(followed).toBeGreaterThan(0);
  });
});

describe("a recipient's cut-down copy of the data", () => {
  /** Their own package, its driver without contacts, and a position only when mayFollow says so. */
  function copyFor(s: AppState, p: Parcel, now: Date): AppState {
    const id = p.assignee?.kind === "driver" ? p.assignee.userId : "";
    return { ...s, parcels: [p], messages: [], issues: [], audit: [], payouts: [], remittances: [],
      users: s.users.filter(u => u.id === id).map(({ vehicle, status, roles }) =>
        ({ id, vehicle, status, roles, name: { en: "Karam", ar: "كرم" }, sessions: [] })),
      driverLocations: mayFollow(s, p, now) ? s.driverLocations.filter(l => l.userId === id) : [] };
  }

  it("says the same as the full data at every step, except how many stops come first", () => {
    const { f, see, run, deliver, share, wait, neighbor } = journey();
    const copy = () => whereabouts(copyFor(f.s, f.parcel(), f.now), parcelId, "live", f.now);
    function same() {
      expect(mayFollow(f.s, f.parcel(), f.now)).toBe(!!see().driver);
      expect(copy()).toEqual({ ...see(), stopsAhead: see().driver && 0 });
    }
    same();
    for (const step of [accept(), [driver, giveUp] as Step, ...ready]) { run(step); same(); }
    share(north(door, 5000));
    same();
    neighbor(north(door, 2000));
    // The copy cannot count the others, so it must not claim to be next.
    expect(see().stopsAhead).toBe(1);
    same();
    deliver("ABU-2");
    wait(1);
    share(north(door, 1900));
    same();
    share(north(door, 900));
    expect(copy()?.driver?.at).toEqual(north(door, 900));
    same();
    run([dispatch, hold]);
    same();
    run([dispatch, lift]);
    deliver();
    same();
  });
});

describe("when a package should arrive", () => {
  // Three hours after the pickup, which is right away.
  const expected = { day: "2026-12-25", by: "15:00", late: false };

  it("is known from the moment someone accepts it until it is delivered", () => {
    const { f, run, deliver, wait } = journey();
    const due = () => expectedArrival(f.s, parcelId, f.now);
    expect(due()).toBeNull();
    for (const step of [accept(), [driver, giveUp] as Step]) {
      run(step);
      expect(due()).toEqual(f.parcel().assignee && expected);
    }
    for (const step of ready) {
      run(step);
      expect(due()).toEqual(expected);
    }
    wait(179);
    expect(due()).toEqual(expected);
    wait(2);
    expect(due()).toEqual({ ...expected, late: true });
    deliver();
    expect(due()).toBeNull();
    expect(expectedArrival(f.s, "ABU-404", f.now)).toBeNull();
  });

  it("is left out while delivery is stopped or the package goes back", () => {
    const { f, run } = journey();
    const due = () => expectedArrival(f.s, parcelId, f.now);
    run(...ready, [dispatch, hold]);
    expect(due()).toBeNull();
    run([dispatch, lift]);
    expect(due()).toEqual(expected);
    run([driver, fail]);
    expect(due()).toBeNull();
    run([dispatch, back]);
    expect(due()).toBeNull();
  });
});
