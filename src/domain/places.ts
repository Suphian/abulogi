import type { DayPlace } from "./api";
import { pickupOf, placeTitle } from "./pickups";
import { nextStep } from "./rules";
import type { Area, LatLng, Parcel, Shop, Text2 } from "./types";

// Approximate town centres. The individual stops are fictional offsets from them.
export const townPins: Record<string, LatLng> = {
  "Ein Sara": { lat: 31.542, lng: 35.093 },
  "Ras al-Jura": { lat: 31.553, lng: 35.092 },
  Taffuh: { lat: 31.539, lng: 35.049 },
  "Beit Jala": { lat: 31.715, lng: 35.188 },
  "Beit Sahour": { lat: 31.7, lng: 35.216 },
  "Deir Samit": { lat: 31.521, lng: 34.974 },
  "Beit Awwa": { lat: 31.51, lng: 34.951 },
  "Beit Ummar": { lat: 31.625, lng: 35.104 },
  "Sa'ir": { lat: 31.579, lng: 35.14 },
  "Al-Karmil": { lat: 31.424, lng: 35.132 },
  "As-Samu": { lat: 31.397, lng: 35.066 },
};

/** The middle of a town, for a place nobody has pinned. */
export function townCentre(town: Text2 | undefined, areas: readonly Area[]): LatLng | undefined {
  return town && (townPins[town.en] ?? areas.find(a => a.localities.some(l => l.en === town.en))?.center);
}

export function savedPickupId(p: Parcel, shop: Shop) {
  const id = p.pickup?.id ?? shop.id;
  return id === shop.id || shop.pickupPlaces?.some(place => place.id === id) ? id : null;
}

export function pickupSpot(p: Parcel, shop: Shop, areas: readonly Area[]) {
  const place = pickupOf({ shops: [shop] }, p);
  const at = place.at ?? townCentre(place.locality, areas) ?? null;
  // Repeated one-time pins have different ids. A saved place can also move
  // while a driver still has a booking at the old door.
  const door = place.at ? [place.at.lat, place.at.lng] : [place.locality?.en, place.landmark];
  const key = JSON.stringify([shop.id, savedPickupId(p, shop), ...door]);
  return { name: placeTitle(shop, place), at, key, id: place.id };
}

export function middle(points: LatLng[]): LatLng | null {
  if (!points.length) return null;
  const lat = points.reduce((sum, p) => sum + p.lat, 0) / points.length;
  const lng = points.reduce((sum, p) => sum + p.lng, 0) / points.length;
  return { lat, lng };
}

function placeKind(p: Parcel): DayPlace["kind"] | null {
  const held = p.holder.kind;
  switch (nextStep(p)) {
    case "none": return null;
    case "assign_pickup": case "pick_up": case "hand_back": return "shop";
    case "deliver": return "town";
    // A hold or a failed stop stays where the parcel is.
    default: return held === "shop" ? "shop" : "town";
  }
}

/** Groups open parcels by where their next handoff happens: the pickup place or
 * the buyer's town. A town sits on its centre, so a shared map never shows a
 * buyer's door. Pass parcels from a permission-checked read. Places the map
 * cannot locate are left out. */
export function placesFor(
  parcels: readonly Parcel[], shops: readonly Shop[], areas: readonly Area[],
): DayPlace[] {
  const places = new Map<string, DayPlace>();
  const keys = new Set<string>();
  for (const p of parcels) {
    const kind = placeKind(p);
    if (!kind) continue;
    const shop = kind === "shop" ? shops.find(s => s.id === p.shopId) : undefined;
    const spot = shop && pickupSpot(p, shop, areas);
    const town = p.buyer.locality;
    if (kind === "shop" && !spot) continue;
    const location = spot?.key ?? "town:" + town.en;
    const place = places.get(location);
    if (place) {
      place.parcels.push(p);
      continue;
    }
    const at = spot ? spot.at : townPins[town.en] ?? areas.find(a => a.id === p.buyer.areaId)?.center;
    if (!at) continue;
    // Keep coordinates and landmarks out of the dispatch URL.
    const base = spot ? "shop:" + spot.id : location;
    const key = keys.has(base) ? base + ":" + p.id : base;
    keys.add(key);
    places.set(location, { key, kind, name: spot?.name ?? town, at, parcels: [p] });
  }
  return [...places.values()];
}
