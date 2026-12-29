import { createJiti } from "jiti";
import { randomBytes } from "node:crypto";
const load = createJiti(import.meta.url, { fsCache: false });
const { createSeedState } = await load.import("../src/domain/seed.ts");
const { demoLine, relayFor } = await load.import("../src/domain/relay.ts");

export function example() {
  const state = createSeedState({ now: () => new Date("2026-12-25T09:00:00Z"), newId: () => randomBytes(16).toString("hex") });
  const p = state.parcels.find(p => p.id === "ABU-1020");
  return { state,
    driverCode: relayFor(state, { kind: "user", userId: p.assignee.userId }, p.id).code,
    buyerCode: relayFor(state, { kind: "buyer", token: p.buyerToken }, p.id).code,
    driver: state.users.find(u => u.id === p.assignee.userId).phone,
    buyer: p.buyer.phone };
}

// For local tests only. The response represents carrier instructions, never a client API.
export function pretend() {
  return {
    line: demoLine,
    decode({ path, body, ...request }) {
      const fields = body ? JSON.parse(body) : request;
      return { dialed: demoLine, ...fields, path };
    },
    render: decision => decision,
  };
}
