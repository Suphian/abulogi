// Run separately from Vitest to avoid measuring contention between workers.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createJiti } from "jiti";

const load = createJiti(import.meta.url, { fsCache: false });
const { createSeedState } = await load.import("../src/domain/seed.ts");
const { screenState } = await load.import("../src/domain/photos.ts");
const { upgradeCallCodes, relayFor } = await load.import("../src/domain/relay.ts");
const now = new Date("2026-12-25T10:00:00Z");
let counter = 0;
const seed = createSeedState({ now: () => now, newId: () => "demo-" + ++counter });
const p = seed.parcels.find(p => p.id === "ABU-1020");
const driver = { kind: "user", userId: p.assignee.userId };
const parcels = Array.from({ length: 500 }, (_, i) => ({
  ...p, id: "ABU-" + (5000 + i), buyerToken: "test-link-" + i, stopOrder: i + 1,
  buyer: { ...p.buyer, phone: "056900" + (1000 + i), whatsapp: "059900" + (1000 + i),
    email: "buyer-" + i + "@example.test" },
  history: Array.from({ length: 6 }, (_, j) => ({ ...p.history[j % p.history.length], id: "event-" + i + "-" + j })),
}));
const messages = parcels.flatMap(({ id, buyerToken, buyer }) => [
  { id: "notice-" + id, at: p.createdAt, parcelId: id, template: "buyer_out_for_delivery", channel: "app",
    to: { kind: "buyer", name: buyer.name, address: buyer.phone }, values: { parcelId: id }, link: "/b/" + buyerToken },
  { id: "assign-" + id, at: p.createdAt, template: "driver_assigned", channel: "app",
    to: { kind: "driver", name: "Driver", address: seed.users.find(u => u.id === driver.userId).phone },
    values: { windows: "10:00-13:00", parcelIds: id, count: "1" } },
]);
const state = upgradeCallCodes({ ...seed, parcels, messages, callCodes: undefined,
  audit: [], issues: [], payouts: [], remittances: [] },
  { newId: () => randomBytes(16).toString("hex"), now: () => now });
assert.equal(new Set(Object.values(state.callCodes).flatMap(c => [c.buyer, c.driver])).size, 1000);
assert.equal(state.parcels.flatMap(p => p.history).length, 3000);
assert.equal(state.messages.length, 1000);

// One new immutable state per update, as on a location change. Time the
// projection only, excluding setup, storage, verification and rendering.
const customer = { kind: "buyer", token: parcels[249].buyerToken };
for (const actor of [driver, customer]) {
  const samples = [];
  for (let i = 0; i < 35; i++) {
    const change = { ...state, driverLocations: [{ userId: driver.userId, at: now.toISOString(),
      lat: 31.5 + i / 10000, lng: 35.1, source: "pretend" }] };
    const start = performance.now();
    const view = screenState(change, actor, now);
    const elapsed = performance.now() - start;
    assert.ok(view.parcels.some(row => row.id === parcels[249].id));
    assert.equal(view.callCodes, undefined);
    assert.equal(relayFor(view, actor, parcels[249].id).code,
      state.callCodes[parcels[249].id][actor.kind === "buyer" ? "buyer" : "driver"]);
    if (i >= 5) samples.push(elapsed);
  }
  samples.sort((a, b) => a - b);
  console.log(actor.kind === "user" ? "driver" : "customer",
    "median", ((samples[14] + samples[15]) / 2).toFixed(2), "p95", samples[28].toFixed(2),
    "max", samples[29].toFixed(2), "ms");
}
