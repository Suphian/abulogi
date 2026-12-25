export const SIGNATURE_WIDTH = 320;
export const SIGNATURE_HEIGHT = 140;
export type Point = { x: number; y: number };

// A rounded coordinate pair takes at most eight ASCII bytes, e.g. L320 140.
const MAX_PATH_BYTES = 5999;
const MAX_POINT_BYTES = 8;

export function appendStroke(value: string, points: readonly Point[]): string {
  const stroke: Point[] = [];
  for (const point of points) {
    const x = Math.round(Math.max(0, Math.min(SIGNATURE_WIDTH, point.x)));
    const y = Math.round(Math.max(0, Math.min(SIGNATURE_HEIGHT, point.y)));
    const last = stroke[stroke.length - 1];
    // Ignore finger jitter and repeated samples from the same spot.
    if (last && Math.hypot(x - last.x, y - last.y) < 2) continue;
    stroke.push({ x, y });
  }

  const capacity = Math.floor((MAX_PATH_BYTES - value.length) / MAX_POINT_BYTES);
  const count = Math.min(stroke.length, capacity);
  if (count < 2) return value;

  // Sample long strokes evenly so both ends remain visible.
  let path = value;
  for (let i = 0; i < count; i++) {
    const index = Math.round((i * (stroke.length - 1)) / (count - 1));
    const { x, y } = stroke[index];
    path += `${i ? "L" : "M"}${x} ${y}`;
  }
  return path;
}
