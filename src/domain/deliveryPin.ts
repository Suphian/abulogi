import { assigned, currentDriver } from "./access";
import { fail, type Context } from "./context";
import { destination } from "./routing";
import { validPoint } from "./rules";
import { nearestTown } from "./towns";
import type { AppState, Id, LatLng, Parcel } from "./types";

// Each private link has a separate conversation with each driver.
export const driverThread = (p: Parcel, driverId: Id) => "driver:" + p.buyerToken + ":" + driverId;

/** Opaque contact key for the recipient. A map left open during reassignment must
 * not send a pin to a different driver, even if the first driver later returns. */
export function driverKey(state: AppState, p: Parcel, driverId: Id) {
  const pickup = p.buyer.general && state.messages.findLast(m => m.parcelId === p.id && m.template === "pickup_accepted");
  const key = pickup ? driverId + ":" + pickup.id : driverId;
  const tag = Array.from(key).reduce((n, c) => (n * 33 + c.charCodeAt(0)) % 2 ** 32, 0).toString(36);
  return "driver:" + tag;
}

/** Only the trusted state has the raw private message. The privacy check on a
 * driver's live position also needs this point just after a stop has ended. */
export function privatePin(state: AppState, p: Parcel) {
  if (!p.deliveryPinId || !p.buyerToken || p.assignee?.kind !== "driver") return;
  const thread = driverThread(p, p.assignee.userId);
  return state.chats?.findLast(m => m.id === p.deliveryPinId && m.thread === thread && m.sender === "buyer")?.deliveryPin;
}

function arranging(p: Parcel) {
  return p.buyer.general && !p.returnRequest && p.buyerReply.state !== "refused" &&
    ["confirmed", "picked_up", "out_for_delivery"].includes(p.status);
}

/** Both sides open the map in the town the shop booked. Only their current chat
 * gets the chosen door. No shop, invoice, customer record or dispatch map does. */
export function deliveryLocation(state: AppState, p: Parcel) {
  if (!arranging(p) || !currentDriver(state, p)) return;
  const area = state.areas.find(a => a.id === p.buyer.areaId);
  if (!area) return;
  return { town: p.buyer.locality, start: destination(p.buyer, area), pin: privatePin(state, p) };
}

/** Give the current driver the agreed door for directions and route planning. */
export function withDeliveryPin(state: AppState, p: Parcel, driverId: Id) {
  if (!p.deliveryPinId || !arranging(p) || !assigned(p, driverId)) return p;
  const mapPin = privatePin(state, p);
  return mapPin ? { ...p, buyer: { ...p.buyer, mapPin } } : p;
}

export function shareDeliveryPin(ctx: Context, p: Parcel, key: string, pin: LatLng) {
  const driver = currentDriver(ctx.state, p);
  if (!driver || !arranging(p)) fail("wrong_status");
  if (key !== driverKey(ctx.state, p, driver.id)) fail("assignment_changed");
  if (!pin || !validPoint(pin)) fail("missing_field", "mapPin");
  const nearest = nearestTown(ctx.state.areas, pin);
  if (!nearest?.open || nearest.area.id !== p.buyer.areaId) fail("area_unavailable", "mapPin");
  const previous = privatePin(ctx.state, p);
  if (previous?.lat === pin.lat && previous.lng === pin.lng) {
    ctx.ignored = true;
    return;
  }
  const id = ctx.env.newId();
  (ctx.state.chats ??= []).push({ id, thread: driverThread(p, driver.id), sender: "buyer",
    text: "", at: ctx.at, deliveryPin: { lat: pin.lat, lng: pin.lng } });
  p.deliveryPinId = id;
  ctx.event(p, "buyer_directions");
}
