import type { DayPlace } from "./api";
import { nextStep } from "./rules";
import type { Area, LatLng, Parcel, Shop, TripDetails } from "./types";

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

export function pickupSpot(trip: TripDetails, shop: Shop) {
  const place = trip.pickup ?? shop;
  const name = { en: place.name.en, ar: place.name.ar };
  const at = place.at ? { lat: place.at.lat, lng: place.at.lng } : null;
  const key = trip.pickup ? JSON.stringify([shop.id, place.id, at, name]) : shop.id;
  return { name, at, key };
}

export function pickupOf(state: { shops: readonly Shop[] }, parcel: Parcel): Shop {
  const shop = state.shops.find(s => s.id === parcel.shopId)!;
  if (!parcel.pickup || !shop) return shop;
  const { name, at } = pickupSpot(parcel, shop);
  return { ...shop, name, address: name, at: at ?? undefined };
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

/** Groups open parcels by where their next handoff happens: the shop or
 * the buyer's town. A town sits on its centre, so a shared map never shows a
 * buyer's door. Pass parcels from a permission-checked read. Places the map
 * cannot locate are left out. */
export function placesFor(
  parcels: readonly Parcel[], shops: readonly Shop[], areas: readonly Area[],
): DayPlace[] {
  const places = new Map<string, DayPlace>();
  for (const p of parcels) {
    const kind = placeKind(p);
    if (!kind) continue;
    const shop = kind === "shop" ? pickupOf({ shops }, p) : undefined;
    const town = p.buyer.locality;
    const key = kind === "shop" ? "shop:" + (shop && pickupSpot(p, shop).key) : "town:" + town.en;
    const place = places.get(key);
    if (place) {
      place.parcels.push(p);
      continue;
    }
    const at = kind === "shop" ? shop?.at
      : townPins[town.en] ?? areas.find(a => a.id === p.buyer.areaId)?.center;
    const name = kind === "shop" ? shop?.name : town;
    if (at && name) places.set(key, { key, kind, name, at, parcels: [p] });
  }
  return [...places.values()];
}
