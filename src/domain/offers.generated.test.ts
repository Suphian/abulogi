import { expect, it } from "vitest";
import { draft, driver, fixture, shop, user } from "./fixtures";
import { execute, offersFor, type AppState, type Parcel, type User } from "./index";
import { assigned, inArea } from "./access";
import { townCentre } from "./places";
import { byOrder, estimate, routeTools, startPoint } from "./routing";
import { fits, vehicleKinds } from "./vehicles";

function day(seed: number, count: number, fleet: number) {
  let n = seed;
  const draw = (max: number) => (n = n * 16807 % 2147483647) % max;
  const f = fixture();
  f.now.setUTCDate(f.now.getUTCDate() + seed);
  f.run(shop, { type: "createParcel", submitKey: "a", draft: { invoiceNumber: "a", weightGrams: 900,
    buyer: draft.buyer, size: "small", payment: "on_delivery", itemAgorot: 1000, feeAgorot: 2000 } });
  const s = f.s, sample = s.users.find(u => u.id === driver)!;
  const drivers = Array.from({ length: fleet }, (_, i) => ({ ...sample, id: "driver" + i, online: i !== 1 || fleet === 15,
    vehicle: { kind: vehicleKinds[(seed + i) % vehicleKinds.length] },
    areaIds: i % 3 ? [] : ["hebron"], maxStops: 4 + draw(6) }));
  s.users = drivers;
  // Exercise different pickup towns. Use their centres so public estimates and
  // accepted routes have the same endpoints, even with earlier commitments.
  const places = s.shops[0].pickupPlaces = s.areas[0].localities.map((locality, i) => ({
    id: "place-" + i, landmark: "", name: s.shops[0].name, locality, at: townCentre(locality, s.areas),
  }));
  s.parcels = Array.from({ length: count }, (_, i): Parcel => {
    const area = s.areas[draw(3)];
    const pickupAt = i % 5 ? undefined : new Date(+f.now + (30 + draw(5) * 20) * 60000).toISOString();
    return { ...f.parcel(), id: String(i), pickupAt, feeAgorot: 1000 + draw(3000),
      pickup: places[draw(places.length)],
      buyer: { ...draft.buyer, areaId: area.id, locality: area.name },
      vehicles: i % 3 ? undefined : [vehicleKinds[draw(vehicleKinds.length)]] };
  });
  return { s, drivers, now: f.now, env: f.env, draw };
}

// Independent enumeration of all insertion positions using the same clock and map as dispatch.
function itinerary(s: AppState, d: User, now: Date) {
  const { workFor } = routeTools();
  const work = (p: Parcel) => workFor(p, s.shops[0], s.areas.find(a => a.id === p.buyer.areaId)!);
  const held = s.parcels.filter(p => assigned(p, d.id)).map(work).sort(byOrder);
  const run = (items = held) => estimate(items, startPoint(s, d, now), +now);
  const before = run();
  const eligible = s.parcels.filter(p => p.status === "submitted" && d.online && held.length < d.maxStops! &&
    inArea(d, p.buyer.areaId) && fits(d, p) &&
    Array.from({ length: held.length + 1 }, (_, i) => i).some(i => {
      const next = run([...held.slice(0, i), work(p), ...held.slice(i)]);
      return !held.length || (!next.lateIds.some(id => !before.lateIds.includes(id)) && !next.missedPickups.length);
    }));
  return { before, eligible, work };
}

it("generated days preserve singles, promises, quotes, capacity and exclusive custody", () => {
  let deals = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const { s, drivers, now, env, draw } = day(seed, 24, 4);
    let state = s;
    for (let round = 0; round < 3; round++) {
      for (const d of drivers) {
        const { eligible, before, work } = itinerary(state, d, now);
        const cards = offersFor(state, user(d.id), now);
        expect(cards.filter(c => c.parcelIds.length === 1).flatMap(c => c.parcelIds).sort())
          .toEqual(eligible.map(p => p.id).sort());
        if (!cards.length) continue;
        const card = cards[round === 0 ? 0 : draw(cards.length)];
        if (card.parcelIds.length > 1) deals++;
        const cmd = { type: "acceptOffer", parcelIds: card.parcelIds, terms: card.terms } as const;
        const result = execute(state, user(d.id), cmd, env);
        if (!result.ok) throw new Error(JSON.stringify(result.error));
        state = result.value;
        const after = itinerary(state, d, now).before;
        expect(after.lateIds.filter(id => !before.lateIds.includes(id))).toEqual([]);
        expect(after.missedPickups.filter(id => !before.missedPickups.includes(id))).toEqual([]);
        const stops = card.parcelIds.map(id => work(eligible.find(p => p.id === id)!));
        expect(card.addedKm).toBe(Math.round(estimate(stops, stops[0].pickup!, +now).distanceKm));
        expect(new Date(after.finish).toISOString()).toBe(card.finishAt);
        const won = state.parcels.filter(p => card.parcelIds.includes(p.id));
        expect(won.every(p => assigned(p, d.id))).toBe(true);
        expect(won.reduce((sum, p) => sum + p.feeAgorot, 0)).toBe(card.payAgorot);
        const rival = drivers.find(r => r.online && r.id !== d.id)!;
        expect(execute(state, user(rival.id), cmd, env).ok).toBe(false);
      }
    }
  }
  expect(deals).toBeGreaterThan(10);
});

it("times a single board across 15 online drivers and 200 waiting shipments", () => {
  const { s, drivers, now } = day(91, 200, 15);
  const times = drivers.map(d => {
    const t = performance.now();
    const cards = offersFor(s, user(d.id), now);
    const elapsed = performance.now() - t;
    expect(cards.length).toBeGreaterThan(10);
    return elapsed;
  }).sort((a, b) => a - b);
  console.info("offersFor median ms", times[7].toFixed(2), "p90", times[13].toFixed(2));
  expect(times[7]).toBeLessThan(50);
  expect(times[13]).toBeLessThan(100);
});
