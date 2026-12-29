import type { DayPlace } from "./api";
import { pickupOf, placeTitle } from "./pickups";
import { nextStep } from "./rules";
import type { Area, LatLng, Parcel, Settings, Shop, Text2 } from "./types";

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

function placeKind(p: Parcel): DayPlace["kind"] | null {
  const held = p.holder.kind;
  switch (nextStep(p)) {
    case "none": return null;
    case "confirm": case "assign_pickup": case "pick_up": case "hand_back": return "shop";
    case "to_hub": case "assign_delivery": return "hub";
    case "deliver": return "town";
    // A hold or a failed stop stays where the parcel is.
    default: return held === "shop" ? "shop" : held === "hub" ? "hub" : "town";
  }
}

/** Groups open parcels by where their next handoff happens: the shop's pickup place, the hub or
 * the buyer's town. A town sits on its centre, so a shared map never shows a
 * buyer's door. Pass parcels from a permission-checked read. Places the map
 * cannot locate are left out. */
export function placesFor(
  parcels: readonly Parcel[], shops: readonly Shop[], areas: readonly Area[], hub: Settings["hub"],
): DayPlace[] {
  const places = new Map<string, DayPlace>();
  for (const p of parcels) {
    const kind = placeKind(p);
    if (!kind) continue;
    const shop = kind === "shop" ? shops.find(s => s.id === p.shopId) : undefined;
    const stop = shop && pickupOf({ shops }, p);
    const town = p.buyer.locality;
    const key = kind === "hub" ? "hub" : kind === "shop" ? "shop:" + (stop?.id ?? p.shopId) : "town:" + town.en;
    const place = places.get(key);
    if (place) {
      place.parcels.push(p);
      continue;
    }
    const at = kind === "hub" ? hub.at : kind === "shop" ? stop?.at
      : townPins[town.en] ?? areas.find(a => a.id === p.buyer.areaId)?.center;
    const name = kind === "hub" ? hub.name : kind === "shop" ? shop && stop && placeTitle(shop, stop) : town;
    if (at && name) places.set(key, { key, kind, name, at, parcels: [p] });
  }
  return [...places.values()];
}
