type Stop = { x: number; y: number; next: boolean };

// The visible strokes leave air around the dots. The motion path continues
// through their centres, with exactly the same bends in both paths.
export function trackPath(stops: readonly Stop[]) {
  let solid = "";
  let dashed = "";
  let route = stops.length ? `M${stops[0].x} ${stops[0].y}` : "";

  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1];
    const b = stops[i];
    const middle = (a.y + b.y) / 2;
    const gap = Math.min(6, (b.y - a.y) / 4);
    // Keep the S compact even when an open detail pushes two rows far apart.
    const radius = Math.min(Math.abs(b.x - a.x), middle - a.y - gap);
    const bend = radius > 0
      ? `V${middle - radius}C${a.x} ${middle} ${b.x} ${middle} ${b.x} ${middle + radius}`
      : "";
    const stroke = `M${a.x} ${a.y + gap}${bend}V${b.y - gap}`;
    if (b.next) dashed += stroke;
    else solid += stroke;
    route += `${bend}V${b.y}`;
  }

  return { solid, dashed, route };
}
