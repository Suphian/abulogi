import { active, shopOf } from "./access";
import { fail, required, type Context, type Handlers } from "./context";
import { validPoint } from "./rules";
import type { Actor, AppState, Id, Parcel, PickupChoice, PickupPlace, Shop, Text2 } from "./types";

type Details = Omit<PickupPlace, "id">;

/** The address the office saved. It is the shop's only pickup place until the shop saves a list. */
function ownPlace({ id, name, address, at }: Shop): PickupPlace {
  return { id, name, locality: address, landmark: "", at };
}

function savedPlaces(shop: Shop) {
  return shop.pickupPlaces ?? [ownPlace(shop)];
}

function savedPlace(shop: Shop, placeId: Id) {
  return savedPlaces(shop).find(p => p.id === placeId);
}

/** The quote uses the same shop and default as creation, without saving a one-time pin. */
export function draftPlace(shop: Shop, choice?: PickupChoice): Details | undefined {
  if (!choice) return savedPlaces(shop)[0];
  return "once" in choice ? choice.once : savedPlace(shop, choice.placeId);
}

/** Where a parcel is collected, and where a return goes back to: its own place, or the shop's address.
 * Everyone reads it here. A buyer's view has no parcel to ask about. */
export function pickupOf({ shops }: { shops: readonly Shop[] }, p: Parcel): PickupPlace {
  return p.pickup ?? ownPlace(shops.find(s => s.id === p.shopId)!);
}

/** A driver who accepts agrees to the place, so it stays as it is from then on. */
export function canChangePickup(p: Parcel) {
  return p.status === "submitted";
}

/** "Khutwa Shoes · Warehouse", or just the shop when that is all the place is called. */
export function placeTitle(shop: Pick<Shop, "name">, place: Pick<PickupPlace, "name">): Text2 {
  const { en, ar } = place.name;
  if (en === shop.name.en && ar === shop.name.ar) return shop.name;
  return { en: shop.name.en + " · " + en, ar: shop.name.ar + " · " + ar };
}

/** A merchant's own list, the default first. */
export function pickupPlacesFor(state: AppState, actor: Actor): PickupPlace[] {
  const user = active(state, actor);
  const shop = user && shopOf(state, user);
  return shop ? savedPlaces(shop) : [];
}

/** saved: a place that stays on the shop's list, which always has a town. */
function details({ name, locality, landmark, at, photoId }: Details, saved = false): Details {
  if (at && !validPoint(at)) fail("missing_field", "at");
  return {
    name: { en: required(name?.en, "name"), ar: required(name?.ar, "name") },
    ...((locality || saved) && { locality: { en: required(locality?.en, "locality"), ar: required(locality?.ar, "locality") } }),
    landmark: at ? landmark?.trim() ?? "" : required(landmark, "landmark"),
    ...(at && { at: { lat: at.lat, lng: at.lng } }),
    ...(photoId && { photoId }),
  };
}

const facts = ({ name, locality, landmark, at, photoId }: Details) =>
  JSON.stringify([name.en, name.ar, locality?.en, locality?.ar, landmark, at?.lat, at?.lng, photoId]);

const summary = ({ name, locality, landmark }: Details) =>
  [name.en, locality?.en, landmark].filter(Boolean).join(" · ");

/** Undefined means the shop's own address, which the office can still correct. */
export function choosePlace(ctx: Context, shopId: Id, choice?: PickupChoice, editing?: Parcel): PickupPlace | undefined {
  const shop = ctx.state.shops.find(s => s.id === shopId)!;
  if (!choice) return editing ? editing.pickup : shop.pickupPlaces?.[0];
  if (editing && !canChangePickup(editing)) {
    if ("placeId" in choice && choice.placeId === pickupOf(ctx.state, editing).id) return editing.pickup;
    fail("wrong_status", "pickup", editing.id);
  }
  if ("once" in choice) {
    if (!choice.once.at) fail("missing_field", "pickup");
    return { ...details(choice.once), id: ctx.env.newId() };
  }
  const place = savedPlace(shop, choice.placeId) ?? fail("not_found", "pickup");
  return shop.pickupPlaces && place;
}

/** A shop that signs up starts with one saved place, so its first parcel already has somewhere to be collected. */
export function firstPlace(ctx: Context, place: Details): Pick<Shop, "address" | "at" | "pickupPlaces"> {
  const first: PickupPlace = { ...details(place, true), id: ctx.env.newId() };
  return { address: first.locality!, ...(first.at && { at: first.at }), pickupPlaces: [first] };
}

function merchantShop(ctx: Context) {
  return shopOf(ctx.state, ctx.user) ?? fail("not_allowed");
}

export const pickups = {
  // The buyer has nothing to confirm again.
  changePickup(ctx, { parcelId, pickup }) {
    const p = ctx.parcel(parcelId), from = pickupOf(ctx.state, p);
    p.pickup = choosePlace(ctx, p.shopId, pickup, p);
    if (pickupOf(ctx.state, p).id === from.id) ctx.ignored = true;
    else ctx.event(p, "pickup_changed");
  },
  savePickupPlace(ctx, { place }) {
    const shop = merchantShop(ctx), places = savedPlaces(shop);
    const old = places.find(p => p.id === place.id);
    if (place.id && !old) fail("not_found");
    const next: PickupPlace = { ...details(place, true), id: old?.id ?? ctx.env.newId() };
    if (old && facts(old) === facts(next)) {
      ctx.ignored = true;
      return;
    }
    // Parcels still waiting for a driver follow the correction. The others keep what the driver agreed to.
    for (const p of old ? ctx.state.parcels : []) {
      if (p.shopId !== shop.id || !canChangePickup(p) || pickupOf(ctx.state, p).id !== next.id) continue;
      p.pickup = next;
      ctx.event(p, "pickup_changed");
    }
    shop.pickupPlaces = old ? places.map(p => p === old ? next : p) : [...places, next];
    ctx.audit("shop", shop.id, old && summary(old), summary(next));
  },
  setDefaultPickupPlace(ctx, { placeId }) {
    const shop = merchantShop(ctx), places = savedPlaces(shop);
    const next = places.find(p => p.id === placeId) ?? fail("not_found");
    if (next === places[0]) {
      ctx.ignored = true;
      return;
    }
    shop.pickupPlaces = [next, ...places.filter(p => p !== next)];
    ctx.audit("shop", shop.id, summary(places[0]), summary(next));
  },
  removePickupPlace(ctx, { placeId }) {
    const shop = merchantShop(ctx), places = savedPlaces(shop);
    const old = places.find(p => p.id === placeId) ?? fail("not_found");
    if (places.length === 1) fail("wrong_status");
    shop.pickupPlaces = places.filter(p => p !== old);
    ctx.audit("shop", shop.id, summary(old));
  },
} satisfies Partial<Handlers>;
