import { trackingContact } from "./trackingMessage";
import { trackingNumberFrom } from "./trackingNumber";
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
  /** A driver can be contacted now, by someone who enters a code sent to the recipient. */
  contact: boolean;
  /** AbuLogi's own number. */
  supportPhone: string;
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

export function parcelBy(state: AppState, input: string) {
  const number = trackingNumberFrom(input);
  return number ? state.parcels.find(p => p.trackingNumber === number) : undefined;
}

/** The same stages in which a driver can see the recipient's details. */
export function driverReachable(p: Parcel) {
  return p.assignee?.kind === "driver" && ["confirmed", "picked_up", "out_for_delivery"].includes(p.status);
}

export function publicTracking(state: AppState, input: string): PublicTracking | null {
  const p = parcelBy(state, input);
  const shop = p && state.shops.find(s => s.id === p.shopId);
  if (!p || !shop) return null;
  return {
    number: p.trackingNumber, status: p.status, onHold: !!p.hold, window: p.window,
    shopName: shop.name, town: p.buyer.locality, where: p.holder.kind, steps: stepsOf(p),
    contact: driverReachable(p) && !!trackingContact(p.buyer), supportPhone: state.settings.supportPhone,
  };
}
