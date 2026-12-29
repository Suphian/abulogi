import type { RunView } from "./api";
import { compatible, distance, estimate, project, routeTools, type Work } from "./routing";
import { nextStep } from "./rules";
import type { LatLng } from "./types";

function km(a: LatLng, b: LatLng) {
  return distance(project(a), project(b));
}

// Keep returns and distinct delivery windows in dispatch order.
// Reverse a contiguous leg only when it reduces total estimated travel.
export function deliveryPlan(run: RunView) {
  // Only reorder the delivery stretch once collections are complete.
  if (run.pickups.length || run.returns.length) return null;
  const stops = run.deliveries.filter(p => nextStep(p) === "start_delivery" || nextStep(p) === "deliver");
  const points = new Map(run.points.filter(p => p.kind === "delivery").map(p => [p.parcelIds[0], p.at]));
  const start = run.position ?? run.estimateFrom?.origin ?? points.get(stops[0]?.id);
  const order = [...stops];
  const at = (i: number) => i < 0 ? start : points.get(order[i]?.id);
  if (!start || !order.length || order.some((p, i) => !at(i) || p.stopOrder === null) ||
    new Set(order.map(p => p.stopOrder)).size !== order.length) return null;
  const { timesFor } = routeTools();
  const work = new Map(stops.map(parcel => {
    const stop: Work = { parcel, end: project(points.get(parcel.id)!), pickup: null, scheduled: 0,
      spot: { id: parcel.id, name: parcel.buyer.locality, at: null, key: parcel.id }, ...timesFor(parcel) };
    return [parcel.id, stop];
  }));
  const now = run.estimateFrom ? Date.parse(run.estimateFrom.at) : 0;
  const score = () => estimate(order.map(p => work.get(p.id)!), project(start), now);
  const baseline = score();
  const before = baseline.distanceKm;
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
        if (!compatible(baseline, score(), [], now)) {
          order.splice(i, j - i + 1, ...order.slice(i, j + 1).reverse());
          continue;
        }
        changed = true;
      }
    }
    if (!changed) break;
  }
  const after = score().distanceKm;
  return { before, after, order, slots: stops.map(p => p.stopOrder!) };
}
