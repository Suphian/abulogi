import { nearestTown, type Area, type Buyer, type LatLng } from "@/domain";

/** A driver agreed to the destination. A merchant can still correct the door,
 * remove a pin in favour of a landmark, or leave a legacy address untouched. */
export function matchesAcceptedStop(
  areas: readonly Area[], buyer: Pick<Buyer, "areaId" | "locality" | "mapPin">, at?: LatLng,
) {
  if (!at || (buyer.mapPin?.lat === at.lat && buyer.mapPin.lng === at.lng)) return true;
  const found = nearestTown(areas, at);
  return found?.area.id === buyer.areaId && found.town.en === buyer.locality.en;
}
