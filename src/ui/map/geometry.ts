export type LatLng = { lat: number; lng: number };
type Line = readonly LatLng[];

const radians = Math.PI / 180;
const earthRadius = 6_371_008.8;

/** Great-circle distance in metres. */
export function distance(a: LatLng, b: LatLng) {
  const h = Math.sin((b.lat - a.lat) * radians / 2) ** 2
    + Math.cos(a.lat * radians) * Math.cos(b.lat * radians)
    * Math.sin((b.lng - a.lng) * radians / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function lineLength(line: Line) {
  let length = 0;
  for (let i = 1; i < line.length; i++) length += distance(line[i - 1], line[i]);
  return length;
}

export function interpolate(a: LatLng, b: LatLng, share: number): LatLng {
  if (share <= 0) return a;
  if (share >= 1) return b;
  return { lat: a.lat + (b.lat - a.lat) * share, lng: a.lng + (b.lng - a.lng) * share };
}

// Local road segments. Scale longitude by latitude so angles and projections
// use the same units on both axes.
function eastScale(latitude: number) {
  return Math.cos(latitude * radians);
}

/** Clockwise degrees from north. */
export function heading(a: LatLng, b: LatLng) {
  const east = (b.lng - a.lng) * eastScale((a.lat + b.lat) / 2);
  return (Math.atan2(east, b.lat - a.lat) / radians + 360) % 360;
}

/** Share is measured along the line by distance. At a turn, look ahead. */
export function pointAndHeadingAt(line: Line, share: number) {
  if (!line.length) return null;
  let remaining = lineLength(line) * Math.max(0, Math.min(1, share));
  let angle = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    const length = distance(a, b);
    if (!length) continue;
    angle = heading(a, b);
    if (share < 1 && remaining < length) {
      return { point: interpolate(a, b, remaining / length), heading: angle };
    }
    remaining -= length;
  }
  return { point: line[line.length - 1], heading: angle };
}

export function pointAt(line: Line, share: number) {
  return pointAndHeadingAt(line, share)?.point ?? null;
}

export function headingAt(line: Line, share: number) {
  return pointAndHeadingAt(line, share)?.heading ?? 0;
}

/** Both halves include the nearest point. Equal distances prefer the first visit. */
export function splitLine(line: Line, at: LatLng): { done: LatLng[]; ahead: LatLng[] } {
  if (line.length < 2) return { done: [...line], ahead: [...line] };
  const scale = eastScale(at.lat);
  let best = Infinity, index = 0, fraction = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const dx = (b.lng - a.lng) * scale, dy = b.lat - a.lat;
    const x = (at.lng - a.lng) * scale, y = at.lat - a.lat;
    const squared = dx * dx + dy * dy;
    if (!squared) continue;
    const t = Math.max(0, Math.min(1, (x * dx + y * dy) / squared));
    const gap = (x - t * dx) ** 2 + (y - t * dy) ** 2;
    if (gap < best) {
      best = gap;
      index = i;
      fraction = t;
    }
  }
  if (best === Infinity) return { done: [line[0]], ahead: [...line] };
  const cut = interpolate(line[index], line[index + 1], fraction);
  const done = line.slice(0, index + 1), ahead = line.slice(index + 1);
  if (fraction > 0) done.push(cut);
  if (fraction < 1) ahead.unshift(cut);
  return { done, ahead };
}

export function bounds(line: Line) {
  if (!line.length) return null;
  let south = Infinity, north = -Infinity, west = Infinity, east = -Infinity;
  for (const { lat, lng } of line) {
    south = Math.min(lat, south);
    north = Math.max(lat, north);
    west = Math.min(lng, west);
    east = Math.max(lng, east);
  }
  return { south, north, west, east };
}
