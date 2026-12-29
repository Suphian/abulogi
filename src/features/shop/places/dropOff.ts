import { nearestTown, type Area, type Buyer, type LatLng, type PickupPlace } from "@/domain";
import { parseMapPin, type DraftFields } from "../draft";
import { mapStart, pinText } from "./choice";

export type Near = Partial<Pick<PickupPlace, "at" | "locality">>;

/** What a pin changes on the form. It brings its town along, and with it the price. Outside all
 * our towns the shop has to pick one. The town stays when the pin is removed. */
export function dropOffAt(areas: readonly Area[], at: LatLng | null): Partial<DraftFields> {
  if (!at) return { mapPin: "" };
  const found = nearestTown(areas, at);
  return { mapPin: pinText(at), areaId: found?.area.id ?? "", locality: found?.town.en ?? "" };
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
