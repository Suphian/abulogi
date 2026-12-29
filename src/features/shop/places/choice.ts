import { placeWords } from "@/components/PickupPlace/strings";
import { nearestTown, type Area, type LatLng, type PickupChoice, type PickupPlace } from "@/domain";
import { townCentre } from "@/domain/places";
import { parseMapPin } from "../draft";
import { placesWords } from "./strings";

// The parcel form keeps every field as text. A pickup is a saved place's id, "31.53, 35.1" for a
// spot pinned once, or empty while nothing else was chosen.
export const pinText = ({ lat, lng }: LatLng) => `${lat}, ${lng}`;

export function pickupChoice(value: string): PickupChoice | undefined {
  const at = parseMapPin(value);
  if (at) return { once: { name: placesWords.spot, landmark: "", at } };
  return value ? { placeId: value } : undefined;
}

/** The pin of a spot that was never saved. A saved location that was removed since keeps its own name. */
export function pinnedOnce(place: PickupPlace, places: readonly PickupPlace[]) {
  return place.name.en === placesWords.spot.en && !places.some(item => item.id === place.id) ? place.at : undefined;
}

/** Where a map opens while nothing is pinned yet: at the place, or in the middle of its town. */
export function mapStart(areas: readonly Area[], place?: Partial<Pick<PickupPlace, "at" | "locality">>) {
  return place?.at ?? townCentre(place?.locality, areas) ?? areas[0].center;
}

/** Only an existing unpinned pickup can keep its old address. A new pin always decides
 * the locality, even if a draft or saved location had a different one. */
export function pickupAddress(areas: readonly Area[], at?: LatLng | null, saved?: PickupPlace) {
  if (!at) {
    if (saved?.locality && !saved.at) return { locality: saved.locality };
    return { error: placeWords.needPin };
  }
  const found = nearestTown(areas, at);
  return found ? { locality: found.town } : { error: placeWords.outside };
}

/** The place behind that text. Nothing when it was removed since. */
export function chosenPlace(value: string, places: readonly PickupPlace[]): PickupPlace | undefined {
  const choice = pickupChoice(value);
  return choice && "once" in choice ? { ...choice.once, id: "" } : places.find(place => place.id === value);
}
