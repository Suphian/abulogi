import type { ServedTown } from "./api";
import { townPins } from "./places";
import type { Area, LatLng } from "./types";

// Further than this from every known town, a pin is somewhere we do not go.
const nearKm = 5;

function townsOf(areas: readonly Area[]): ServedTown[] {
  // Staff can type one name twice in an area, or list it in two areas.
  const list = areas.flatMap(area => area.localities
    .filter((town, i, all) => all.findIndex(other => other.en === town.en) === i)
    .map(town => ({ key: area.id + "/" + town.en, area, town, open: !area.paused })));
  return list.map(item => ({
    ...item, shared: list.some(other => other.key !== item.key && other.town.en === item.town.en),
  }));
}

/** Every town a parcel can go to. Its area decides the price, so nobody has to pick an area. */
export function servedTowns(areas: readonly Area[]): ServedTown[] {
  return townsOf(areas.filter(area => area.active));
}

/** The middle of an area stands in for its main town: the one it is named after, or else the first. */
function positionOf({ area, town }: ServedTown): LatLng | undefined {
  const main = area.localities.find(item => item.en === area.name.en) ?? area.localities[0];
  return townPins[town.en] ?? (town.en === main.en ? area.center : undefined);
}

function km(a: LatLng, b: LatLng) {
  return 111.195 * Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos(a.lat * Math.PI / 180));
}

/** The served town a pin is in, or null when it is outside all of them. The town can be in
 * a paused area (`open` is false), so the shop learns why instead of getting a wrong neighbour. */
export function nearestTown(areas: readonly Area[], at: LatLng): ServedTown | null {
  const served = servedTowns(areas);
  // A pin in an area we stopped serving must not move to the served town next to it.
  const stopped = townsOf(areas.filter(area => !area.active));
  let nearest: ServedTown | undefined;
  let limit = nearKm;
  // Open towns first, so they win when two areas list the same one.
  for (const item of [...served.filter(town => town.open), ...served.filter(town => !town.open), ...stopped]) {
    const position = positionOf(item);
    const distance = position ? km(at, position) : Infinity;
    if (distance < limit) {
      nearest = item;
      limit = distance;
    }
  }
  return nearest?.area.active ? nearest : null;
}
