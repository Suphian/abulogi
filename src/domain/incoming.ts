// Private side of the line. Only a trusted carrier adapter may see a destination.
import { callPair, demoLine } from "./relay";
import { mobile } from "./rules";
import type { AppState, Id, IsoTime } from "./types";

interface Incoming {
  caller: string | null;
  dialed: string;
  /** Absent on arrival, empty if the caller timed out. */
  code?: string;
  failures?: number;
}

interface Connection {
  kind: "connect";
  callerId: string;
  to: string;
  parcelId: Id;
  driverId: Id;
  from: "buyer" | "driver";
}

type Decision = Connection | { kind: "ask" | "support" } | { kind: "retry"; failures: number };

export function incomingCall(state: AppState, call: Incoming, ownedLine = demoLine): Decision {
  const support = { kind: "support" } as const;
  const caller = mobile(call.caller ?? "");
  const failures = call.failures ?? 0;
  if (!caller || !ownedLine || call.dialed !== ownedLine ||
    !Number.isInteger(failures) || failures < 0 || failures >= 3) return support;

  let recognized = false;
  let match: Connection | undefined;
  for (const p of state.parcels) {
    const pair = callPair(state, p);
    if (!pair) continue;
    const driverId = pair.driverId;
    const driver = mobile(state.users.find(u => u.id === driverId)!.phone!)!;
    const buyer = mobile(p.buyer.phone!)!;
    if (caller !== driver && caller !== buyer) continue;
    recognized = true;
    if (call.code !== (caller === driver ? pair.driver : pair.buyer)) continue;
    if (match) return support;
    match = { kind: "connect", callerId: ownedLine, parcelId: p.id, driverId,
      from: caller === driver ? "driver" : "buyer", to: caller === driver ? buyer : driver };
  }
  if (match) return match;
  if (!recognized) return support;
  if (call.code === undefined) return { kind: "ask" };
  return failures === 2 ? support : { kind: "retry", failures: failures + 1 };
}

export function disputeRecord({ driverId, parcelId, from }: Connection, at: IsoTime, seconds: number) {
  return { driverId, parcelId, from, at, seconds };
}
