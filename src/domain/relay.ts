import { active, assigned, currentDriver, has } from "./access";
import { fail } from "./context";
import { isOpen, mobile } from "./rules";
import type { Actor, AppState, Env, Id, Parcel } from "./types";

/** How a driver and a recipient phone each other. Neither ever gets the other's number. */
export interface Relay {
  /** A number AbuLogi owns. */
  number: string;
  /** Only this participant's private code for this assignment. */
  code: string;
}

// Intentionally non-routable. Only the pretend provider owns this line.
export const demoLine = "+00000000000";

const space = 10_000_000_000;
const limit = Math.floor(2 ** 48 / space) * space;

function issue(env: Env, used: Set<string>) {
  for (let i = 0; i < 32; i++) {
    const id = env.newId();
    // Browser ids are 16 independent random bytes encoded as hex. Reject
    // the incomplete last block so all ten-digit strings are equally likely.
    const sample = /^[a-f\d]{32}$/i.test(id) ? parseInt(id.slice(-12), 16)
      // The test environments also supply short, deterministic ids.
      : Array.from(id).reduce((n, c) => (n * 131 + c.charCodeAt(0)) % space, 0);
    if (sample >= limit) continue;
    const code = String(sample % space).padStart(10, "0");
    if (used.has(code)) continue;
    used.add(code);
    return code;
  }
  return fail("duplicate_reference", "callCode");
}

// This is run on the private command draft. Failed batches discard the codes
// too. Reserve the previous pair until the entire assignment change is over.
export function updateCallCodes(s: AppState, changed: Iterable<Parcel>, env: Env) {
  let used: Set<string> | undefined;
  for (const p of changed) {
    const old = s.callCodes?.[p.id];
    if (!isOpen(p) || p.status === "submitted" || p.assignee?.kind !== "driver") {
      if (old && s.callCodes) delete s.callCodes[p.id];
      continue;
    }
    const driverId = p.assignee.userId;
    if (old?.driverId === driverId && old.buyerToken === p.buyerToken) continue;
    const codes = s.callCodes ??= {};
    used ??= new Set(Object.values(codes).flatMap(pair => [pair.buyer, pair.driver]));
    codes[p.id] = { driverId, buyerToken: p.buyerToken, buyer: issue(env, used), driver: issue(env, used) };
  }
}

/** Older browser saves have no code table. Issue once without changing links or history. */
export function upgradeCallCodes(state: AppState, env: Env): AppState {
  if (state.callCodes || !state.parcels.length) return state;
  const upgraded = { ...state, callCodes: {} };
  updateCallCodes(upgraded, state.parcels, env);
  return upgraded;
}

/** Trusted side only. Check the current assignment and phones even for a saved pair. */
export function callPair(state: AppState, p: Parcel) {
  const pair = state.callCodes?.[p.id];
  const driver = currentDriver(state, p);
  if (!driver || !pair || driver.id !== pair.driverId || !p.buyerToken || p.buyerToken !== pair.buyerToken ||
      !/^\d{10}$/.test(pair.buyer) || !/^\d{10}$/.test(pair.driver) || pair.buyer === pair.driver) return;
  const recipient = mobile(p.buyer.phone ?? "");
  const phone = mobile(driver.phone ?? "");
  if (!phone || !recipient || phone === recipient) return;
  if (state.users.some(u => u !== driver && u.status === "active" &&
    has(u, "driver") && mobile(u.phone ?? "") === phone)) return;
  return pair;
}

// A screen receives at most its own half, bound to the reader. This projection
// cannot authorize an inbound call and is never persisted.
export type RelaySnapshot = AppState & {
  myCalls?: { actor: Actor; codes: Record<Id, string> };
  buyerStopsAhead?: number | null;
};

export function codeFor(s: RelaySnapshot, actor: Actor, p: Parcel) {
  if (!isOpen(p) || p.status === "submitted" || p.assignee?.kind !== "driver") return;
  if (actor.kind === "buyer") {
    if (!actor.token || actor.token !== p.buyerToken) return;
  } else if (actor.kind !== "user" || !assigned(p, actor.userId) || !has(active(s, actor), "driver")) return;
  if (s.myCalls) {
    const reader = s.myCalls.actor;
    const same = actor.kind === "buyer" ? reader.kind === "buyer" && actor.token === reader.token
      : reader.kind === "user" && actor.userId === reader.userId;
    return same ? s.myCalls.codes[p.id] : undefined;
  }
  const pair = callPair(s, p);
  return actor.kind === "buyer" ? pair?.buyer : pair?.driver;
}

/** Null when these two may not call each other now. The same call works for both sides. */
export function relayFor(state: AppState, actor: Actor, parcelId: Id): Relay | null {
  const p = state.parcels.find(p => p.id === parcelId);
  const code = p && codeFor(state, actor, p);
  return code ? { number: demoLine, code } : null;
}
