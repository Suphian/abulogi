import type { RunView } from "./api";
import { middle } from "./places";
import { nextStep } from "./rules";
import type { LatLng } from "./types";

function km(a: LatLng, b: LatLng) {
  return 1.35 * 111.195 * Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos(a.lat * Math.PI / 180));
}

// Keep returns and distinct delivery windows in dispatch order.
// Reverse a contiguous leg only when it reduces total estimated travel.
export function deliveryPlan(run: RunView) {
  const stops = run.deliveries.filter(p => ["deliver", "start_delivery"].includes(nextStep(p)));
  const points = new Map(run.points.filter(p => p.kind === "delivery").map(p => [p.parcelIds[0], p.at]));
  const start = run.position ?? middle(run.points.flatMap(p => p.at ?? []));
  if (!start) return null;
  const order = [...stops];
  const at = (i: number) => i < 0 ? start : points.get(order[i]?.id);
  const distance = () => order.reduce((sum, _, i) => sum + km(at(i - 1)!, at(i)!), 0);
  if (!order.length || order.some((p, i) => !at(i) || p.stopOrder === null) ||
    new Set(order.map(p => p.stopOrder)).size !== order.length) return null;
  const before = distance();
  for (let pass = 0; pass < 8; pass++) {
    let changed = false;
    for (let i = 0; i < order.length - 1; i++) {
      const w = order[i].window;
      for (let j = i + 1; j < order.length; j++) {
        const end = order[j].window;
        if (w?.day !== end?.day || w?.from !== end?.from || w?.to !== end?.to) break;
        const a = at(i - 1)!, b = at(i)!, c = at(j)!, d = at(j + 1);
        const gain = km(a, b) - km(a, c) + (d ? km(c, d) - km(b, d) : 0);
        if (gain < 0.05) continue;
        order.splice(i, j - i + 1, ...order.slice(i, j + 1).reverse());
        changed = true;
      }
    }
    if (!changed) break;
  }
  const after = distance();
  return { before, after, order, slots: stops.map(p => p.stopOrder!) };
}
