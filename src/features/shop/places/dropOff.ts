import { nearestTown, type Area, type Buyer, type LatLng, type PickupPlace } from "@/domain";
import { parseMapPin, type DraftFields } from "../draft";
import { mapStart, pinText } from "./choice";

export type Near = Partial<Pick<PickupPlace, "at" | "locality">>;

/** The area and price follow the pin. Removing it must also clear the previous destination. */
export function dropOffAt(areas: readonly Area[], at: LatLng | null): Partial<DraftFields> {
  if (!at) return { mapPin: "", areaId: "", locality: "" };
  const found = nearestTown(areas, at);
  return { mapPin: pinText(at), areaId: found?.area.id ?? "", locality: found?.town.en ?? "" };
}

/** A draft may predate automatic area detection, or coverage may have changed since it was saved.
 * Do not quote a neighbouring area's fee if the saved destination is no longer served. */
export function resolvedDropOff<T extends Pick<DraftFields, "mapPin" | "areaId" | "locality">>(
  areas: readonly Area[], fields: T,
): T {
  const pin = parseMapPin(fields.mapPin);
  if (!pin) return fields;
  const found = nearestTown(areas, pin);
  if (!fields.areaId && !fields.locality) {
    return found ? { ...fields, areaId: found.area.id, locality: found.town.en } : fields;
  }
  if (found?.area.id === fields.areaId && found.town.en === fields.locality) return fields;
  // Retain the old area for the unavailable-location prompt, but require a new pin.
  return { ...fields, locality: "" };
}

/** Whether the form already has this address. Two doors in one town can differ by their pin alone. */
export function holdsDropOff(
  fields: DraftFields, { areaId, locality, landmark, mapPin }: Pick<Buyer, "areaId" | "locality" | "landmark" | "mapPin">,
) {
  const pin = parseMapPin(fields.mapPin);
  return fields.areaId === areaId && fields.locality === locality.en && fields.landmark === landmark &&
    (!mapPin || (pin?.lat === mapPin.lat && pin.lng === mapPin.lng));
}

/** Where the map opens while nothing is pinned: in the chosen town, or else near the pickup. */
export function dropOffStart(
  areas: readonly Area[], { areaId, locality }: Pick<DraftFields, "areaId" | "locality">, near?: Near,
) {
  const area = areas.find(item => item.id === areaId);
  const town = area?.localities.find(item => item.en === locality);
  return mapStart(areas, town ? { locality: town } : area ? { at: area.center } : near);
}
