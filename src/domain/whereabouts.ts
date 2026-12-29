import { assigned } from "./access";
import { privatePin } from "./deliveryPin";
import { pickupOf } from "./pickups";
import { townPins } from "./places";
import { dayOf, isOpen, nextStep, windowEnd } from "./rules";
import { runFor } from "./runs";
import type { AppState, Day, DriverLocation, Id, IsoTime, LatLng, Parcel, ParcelEventType, Text2, Vehicle } from "./types";

/** The private link may follow the driver. A page for a typed tracking number only gets the place. */
export type Detail = "live" | "place";

/** All a recipient may learn about where a package is. Never another stop, a route, a name or a phone number. */
export interface Whereabouts {
  /** waiting: at the shop, nobody has accepted it. coming: at the shop, a driver has.
   * shop, driver and carrier: who has it while it is not on its way to the recipient. */
  place: "waiting" | "coming" | "shop" | "driver" | "to_you" | "carrier" | "delivered" | "going_back" | "returned" | "cancelled";
  /** The shop's town while it is there, then the recipient's own. */
  town: Text2 | null;
  /** The middle of that town. Null where a point would be a guess. */
  at: LatLng | null;
  /** Stops before this one. 0 only while the driver may be followed. */
  stopsAhead: number | null;
  /** Only while this package is the driver's next stop. */
  driver: {
    at: LatLng;
    seenAt: IsoTime;
    old: boolean;
    simulated: boolean;
    vehicle: Vehicle["kind"];
    /** The recipient's own map pin. Null when we only know the town. */
    door: LatLng | null;
  } | null;
}

export const oldAfterMinutes = 5;

// Metres to keep between a driver we show and a place that can be someone's home: a delivery or
// a return made today, a pickup or a later customer close by, and the middle of the town when a
// place visited today has no map pin.
const apart = { visited: 500, passing: 200, town: 2000 };

function metres(a: LatLng, b: LatLng) {
  return 111195 * Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos(a.lat * Math.PI / 180));
}

function middleOf(s: AppState, town: Text2) {
  return townPins[town.en] ?? s.areas.find(area => area.name.en === town.en)?.center ?? null;
}

/** Could this position give away where another customer lives, or where a shop hands over its
 * parcels? A home still to come that has no map pin is not checked: we cannot tell where it is. */
function givesAway(s: AppState, p: Parcel, fix: DriverLocation) {
  const today = dayOf(new Date(fix.at));
  const near = (at: LatLng | null | undefined, distance: number) => !!at && metres(at, fix) < distance;
  /** Was the driver there today, and could they still be close to it? */
  function justLeft(q: Parcel, events: ParcelEventType[], pin: LatLng | undefined, town: Text2) {
    const visit = q.history.findLast(e => events.includes(e.type) && e.by === fix.userId && dayOf(new Date(e.at)) === today);
    if (!visit) return false;
    // A phone that has not reported since then may still show that door.
    if (fix.source === "phone" && fix.at <= visit.at) return true;
    const middle = middleOf(s, town);
    return pin ? near(pin, apart.visited) : !middle || near(middle, apart.town);
  }
  return s.parcels.some(q => {
    const from = pickupOf(s, q), { locality } = q.buyer;
    const mapPin = privatePin(s, q) ?? q.buyer.mapPin;
    const theirs = isOpen(q) && assigned(q, fix.userId);
    if ((theirs && near(from.at, apart.passing)) || justLeft(q, ["returned"], from.at, from.locality ?? q.buyer.locality)) return true;
    return q.id !== p.id && ((theirs && near(mapPin, apart.passing)) ||
      justLeft(q, ["delivered", "attempt_failed"], mapPin, locality));
  });
}

function approach(s: AppState, p: Parcel, now: Date): { stopsAhead: number | null; fix: DriverLocation | null } {
  const unknown = { stopsAhead: null, fix: null };
  const { holder } = p;
  if (nextStep(p) !== "deliver" || holder.kind !== "driver") return unknown;
  // With incomplete route data there is no safe way to tell who is next.
  if (s.parcels.some(q => assigned(q, holder.userId) &&
    (!s.areas.some(a => a.id === q.buyer.areaId) || !s.shops.some(shop => shop.id === q.shopId)))) return unknown;
  // Count the exact sequence of pickups and drop-offs the driver sees.
  const run = runFor(s, { kind: "user", userId: holder.userId }, holder.userId, dayOf(now), now);
  const before = run?.points.filter(point => !point.doneAt)
    .findIndex(point => point.kind === "delivery" && point.parcelIds.includes(p.id)) ?? -1;
  if (before > 0) return { stopsAhead: before, fix: null };
  // A copy of the data without the driver's other stops looks just like being next, so
  // nobody is told that they are next without a position to prove it.
  const fix = run?.position;
  return before < 0 || !fix || givesAway(s, p, fix) ? unknown : { stopsAhead: 0, fix };
}

/** May the recipient of this parcel see where its driver is? Pass the full state. It also works on
 * the recipient's own copy, as long as that keeps the driver's id, roles, status and vehicle. */
export function mayFollow(s: AppState, p: Parcel, now: Date) {
  return !!approach(s, p, now).fix;
}

function placeOf(p: Parcel): Whereabouts["place"] {
  const { status, holder } = p;
  if (status === "delivered" || status === "returned" || status === "cancelled") return status;
  const step = nextStep(p);
  // Nothing is moving for sure until someone decides, so only say who has it.
  const stopped = step === "decide";
  if (holder.kind === "shop") return stopped ? "shop" : p.assignee ? "coming" : "waiting";
  if (status === "returning" && !stopped) return "going_back";
  if (holder.kind === "carrier") return "carrier";
  return step === "deliver" ? "to_you" : "driver";
}

/** Where a package is, for its recipient. Every page that shows it to one uses this. */
export function whereabouts(s: AppState, parcelId: Id, detail: Detail, now: Date): Whereabouts | null {
  const p = s.parcels.find(p => p.id === parcelId);
  if (!p) return null;
  // A private page receives only the result computed with the driver's other stops.
  const scoped = (s as AppState & { buyerWhereabouts?: Whereabouts }).buyerWhereabouts;
  if (scoped) {
    const { driver } = scoped;
    if (detail !== "live") return { ...scoped, driver: null, stopsAhead: null };
    if (!driver) return scoped;
    const seen = new Date(driver.seenAt);
    if (dayOf(seen) !== dayOf(now)) return { ...scoped, driver: null, stopsAhead: null };
    return { ...scoped, driver: { ...driver, old: !driver.simulated && +now - +seen >= oldAfterMinutes * 60_000 } };
  }
  const place = placeOf(p);
  const nothing: Whereabouts = { place, town: null, at: null, stopsAhead: null, driver: null };
  switch (place) {
    case "waiting": case "coming": case "shop": case "returned": {
      // A shop can be someone's home, so never its address or the exact spot.
      const town = s.shops.find(shop => shop.id === p.shopId)?.address;
      if (!town) return nothing;
      const at = middleOf(s, town);
      return at ? { ...nothing, town, at } : nothing;
    }
    case "to_you": {
      const own = { ...nothing, town: p.buyer.locality, at: middleOf(s, p.buyer.locality) };
      if (detail === "place") return own;
      const { stopsAhead, fix } = approach(s, p, now);
      if (!fix) return { ...own, stopsAhead };
      // The demo moves a pretend driver along by itself, so that position is always current.
      const simulated = fix.source === "pretend";
      const seenAt = simulated ? now.toISOString() : fix.at;
      return { ...own, stopsAhead, driver: {
        at: { lat: fix.lat, lng: fix.lng }, seenAt, simulated,
        old: now.getTime() - Date.parse(seenAt) >= oldAfterMinutes * 60_000,
        vehicle: s.users.find(user => user.id === fix.userId)?.vehicle?.kind ?? "car",
        door: privatePin(s, p) ?? p.buyer.mapPin ?? null,
      } };
    }
    case "delivered":
      return { ...nothing, town: p.buyer.locality };
    default:
      return nothing;
  }
}

/** When it should arrive. Null until someone accepts it, while delivery is stopped and once it is
 * no longer coming. The window starts at the pickup, so only its end says anything. */
export function expectedArrival(s: AppState, parcelId: Id, now: Date): { day: Day; by: string; late: boolean } | null {
  const p = s.parcels.find(p => p.id === parcelId);
  if (!p?.window || !p.assignee || !isOpen(p) || p.status === "returning" || nextStep(p) === "decide") return null;
  return { day: p.window.day, by: p.window.to, late: windowEnd(p.window) < now.getTime() };
}
