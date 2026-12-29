import { emailFor } from "./identity";
import { onlyDigits, trackingNumberFrom } from "./trackingNumber";
import type { AppState, DeliveryWindow, Holder, IsoTime, Parcel, ParcelEventType, ParcelStatus, Text2 } from "./types";

/**
 * Everything a typed tracking number shows. Anyone can read this, so it leaves out who the
 * recipient and the driver are, how to reach them, what is inside and what it costs.
 */
export interface PublicTracking {
  number: string;
  status: ParcelStatus;
  onHold: boolean;
  window: DeliveryWindow | null;
  shopName: Text2;
  /** Where it is going: the town, never the address. */
  town: Text2;
  /** Who has it now. A driver has no name and no position here. */
  where: Holder["kind"];
  /** Each step once, in order. The last one with a time is the current one, the rest are still to come. */
  steps: { status: ParcelStatus; at: IsoTime | null }[];
  /** Set while a driver can be contacted. `ask` is what proves it is the recipient. */
  contact: { ask: "digits" | "email"; lockedUntil: IsoTime | null } | null;
}

/**
 * The event that starts each step. The rest of the history stays private: payments, and quick
 * driver messages, which can say where a driver is right now.
 */
const starts: Record<ParcelStatus, ParcelEventType> = {
  submitted: "submitted", confirmed: "confirmed", picked_up: "picked_up", out_for_delivery: "out_for_delivery",
  delivered: "delivered", attempt_failed: "attempt_failed", returning: "return_started", returned: "returned",
  cancelled: "cancelled",
};
const trip: ParcelStatus[] = ["submitted", "confirmed", "picked_up", "out_for_delivery", "delivered"];

function stepsOf({ history, status: current }: Parcel): PublicTracking["steps"] {
  // A cancelled pickup must stay undone even if the shop then cancels the parcel.
  const reset = history.findLastIndex(event => event.type === "pickup_cancelled" || event.type === "unassigned");
  const started = (Object.keys(starts) as ParcelStatus[]).flatMap(status => {
    const index = history.findLastIndex(event => event.type === starts[status]);
    if (index < 0 || (status === "confirmed" && index < reset)) return [];
    return [{ status, index }];
  }).sort((a, b) => a.index - b.index);
  // Anything later was undone, such as by a driver who cancelled, so it is still to come.
  const done = started.slice(0, started.findIndex(step => step.status === current) + 1)
    .map(({ status, index }) => ({ status, at: history[index].at }));
  const ahead: ParcelStatus[] = current === "returning" ? ["returned"]
    : trip.includes(current) ? trip.slice(trip.indexOf(current) + 1) : [];
  return [...done, ...ahead.map(status => ({ status, at: null }))];
}

function parcelBy(state: AppState, input: string) {
  const number = trackingNumberFrom(input);
  return number ? state.parcels.find(p => p.trackingNumber === number) : undefined;
}

/** The same stages in which a driver can see the recipient's details. */
export function driverReachable(p: Parcel) {
  return p.assignee?.kind === "driver" && ["confirmed", "picked_up", "out_for_delivery"].includes(p.status);
}

function proofOf(p: Parcel) {
  const { phone, whatsapp, email } = p.buyer;
  const endings = [phone, whatsapp].map(number => onlyDigits(number ?? "").slice(-4)).filter(end => end.length === 4);
  if (endings.length) return { ask: "digits" as const, endings };
  const address = emailFor(email ?? "");
  return address ? { ask: "email" as const, address } : null;
}

export function publicTracking(state: AppState, input: string): PublicTracking | null {
  const p = parcelBy(state, input);
  const shop = p && state.shops.find(s => s.id === p.shopId);
  if (!p || !shop) return null;
  const ask = driverReachable(p) && proofOf(p)?.ask;
  return {
    number: p.trackingNumber, status: p.status, onHold: !!p.hold, window: p.window,
    shopName: shop.name, town: p.buyer.locality, where: p.holder.kind, steps: stepsOf(p),
    contact: ask ? { ask, lockedUntil: state.recipientChecks?.find(c => c.parcelId === p.id)?.lockedUntil ?? null } : null,
  };
}

export type RecipientCheck =
  | { status: "valid"; path: string }
  | { status: "incorrect" }
  | { status: "locked"; until: IsoTime };

// The same limits as a sign-in code.
const tries = 5;
const wait = 5 * 60_000;

/**
 * Proves that a visitor is the recipient before opening the private page. A failed command would
 * throw its changes away and never count the mistake, so this returns the next state itself.
 */
export function checkRecipient(state: AppState, input: string, answer: string, now: Date): {
  state: AppState; result: RecipientCheck;
} {
  const p = parcelBy(state, input);
  const proof = p && driverReachable(p) && proofOf(p);
  if (!p || !proof) return { state, result: { status: "incorrect" } };

  const checks = state.recipientChecks ?? [];
  const last = checks.find(c => c.parcelId === p.id);
  const waiting = !!last?.lockedUntil && Date.parse(last.lockedUntil) > now.getTime();
  if (waiting) return { state, result: { status: "locked", until: last.lockedUntil! } };

  const others = checks.filter(c => c !== last);
  const digits = onlyDigits(answer);
  const right = proof.ask === "digits" ? digits.length >= 4 && proof.endings.includes(digits.slice(-4))
    : emailFor(answer) === proof.address;
  if (right) {
    return { state: last ? { ...state, recipientChecks: others } : state,
      result: { status: "valid", path: "/b/" + encodeURIComponent(p.buyerToken) } };
  }

  // A finished wait starts a new count.
  const failures = (last && !last.lockedUntil ? last.failures : 0) + 1;
  const lockedUntil = failures >= tries ? new Date(now.getTime() + wait).toISOString() : null;
  return { state: { ...state, recipientChecks: [...others, { parcelId: p.id, failures, lockedUntil }] },
    result: lockedUntil ? { status: "locked", until: lockedUntil } : { status: "incorrect" } };
}
