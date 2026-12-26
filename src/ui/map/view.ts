import { bounds, type LatLng } from "./geometry";
import type { LiveMapProps } from "./types";

export type Size = { width: number; height: number };
export type Pixel = { x: number; y: number };
export type Frame = Pixel & Size;
export type Extent = NonNullable<ReturnType<typeof bounds>>;

export function extent({ routes, points, vehicles }: Pick<LiveMapProps, "routes" | "points" | "vehicles">) {
  return bounds([
    ...routes.flatMap(route => [...route.done, ...route.ahead]),
    ...points.map(point => point.at),
    ...vehicles.map(vehicle => vehicle.at),
  ]);
}

// Screen coordinates always increase eastward, including in Arabic.
export function frameFor(size: Size, { lang, inset, steady }: Pick<LiveMapProps, "lang" | "inset" | "steady">,
  live: boolean, failed: boolean): Frame {
  const { start = 0, end = 0, top = 0, bottom = 0 } = inset ?? {};
  // A steady map keeps this room from the start, so its markers stay under the
  // finger when the base map arrives or fails.
  const held = steady !== undefined;
  const controls = live || held ? 60 : 0;
  const y = top + (failed || held ? 44 : 0);
  return {
    x: lang === "ar" ? end + controls : start, y,
    width: Math.max(1, size.width - start - end - controls),
    height: Math.max(1, size.height - y - bottom - 44),
  };
}

export const margin = 32;

/** North-up, uniform scale for the offline diagram. A zero span is
 * unconstrained: horizontal, vertical and one-point routes stay centred. */
export function diagram(frame: Frame, box: Extent) {
  const lng = (box.east + box.west) / 2, lat = (box.north + box.south) / 2;
  const ratio = Math.cos(lat * Math.PI / 180);
  const scale = Math.min(
    Math.max(1, frame.width - 2 * margin) / ((box.east - box.west) * ratio),
    Math.max(1, frame.height - 2 * margin) / (box.north - box.south),
    100_000,
  );
  return (at: LatLng): Pixel => ({
    x: frame.x + frame.width / 2 + (at.lng - lng) * ratio * scale,
    y: frame.y + frame.height / 2 + (lat - at.lat) * scale,
  });
}
