import type { LatLng } from "@/domain";

// Keys are "fromLat,fromLng>toLat,toLng". Store the whole line in driving
// order, including both endpoints. Roads can differ in the reverse direction.
const roads: Record<string, readonly LatLng[]> = {};

export function roadBetween(a: LatLng, b: LatLng): readonly LatLng[] {
  return roads[`${a.lat},${a.lng}>${b.lat},${b.lng}`] ?? [a, b];
}
