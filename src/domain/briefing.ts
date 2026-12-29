import { active, dispatchScope } from "./access";
import { affectedStops, roadReport } from "./disruptions";
import { buyerKey } from "./identity";
import { suggestPlan } from "./planner";
import { activeDriverUpdate, dayOf, nextStep, windowEnd } from "./rules";
import { dayBoard } from "./runs";
import type { Actor, AppState, Day, Parcel } from "./types";

const minute = 60_000;
export type Check = "order" | "window" | "driver" | "reply" | "directions" | "phone" | "hold" | "newDay" | "failed" | "access";

function readiness(p: Parcel) {
  const checks: Check[] = [];
  if (p.hold) checks.push("hold");
  if (p.status === "attempt_failed") checks.push("failed");
  else if (!p.hold && roadReport(p)) checks.push("access");
  if (p.status === "submitted") checks.push("order");
  else {
    if (!p.window) checks.push("window");
    if (!p.assignee) checks.push("driver");
    if (p.buyerReply.state === "waiting") checks.push("reply");
    if (p.buyerReply.state === "reschedule_requested") checks.push("newDay");
  }
  if (!buyerKey(p.buyer)) checks.push("phone");
  if (!p.buyer.landmark.trim() && !p.buyer.mapPin) checks.push("directions");
  return checks;
}

function deadline(p: Parcel) {
  return p.window ? windowEnd(p.window) : Infinity;
}

// Estimate only a delivery whose window hasn't closed. Overdue parcels are
// already on the Late list. An old delay decays instead of moving with the clock.
function forecast(p: Parcel, baseline: number | undefined, now: number) {
  const end = deadline(p);
  if (!p.window || now > end || nextStep(p) === "decide") return;
  const report = activeDriverUpdate(p);
  const kind = report?.update?.kind;
  if (kind === "road_closed" || kind === "checkpoint") return;
  const until = report && kind === "running_late" ? Date.parse(report.at) + (report.update?.minutesLate ?? 0) * minute : 0;
  const delay = Math.max(0, until - now);
  const eta = (baseline ?? now) + delay;
  if (eta > end) return { eta: new Date(eta).toISOString(), miss: Math.ceil((eta - end) / minute),
    delay: Math.ceil(delay / minute) };
}

// Reuse Plan day's existing itinerary with all drivers excluded from changes:
// this estimates today's actual assignments, never a hypothetical new route.
export function briefingFor(state: AppState, actor: Actor, now: Date, day: Day = dayOf(now)) {
  const viewer = active(state, actor);
  const board = dayBoard(state, actor, day, now);
  if (!viewer || !board) return null;
  const live = dayOf(now) === day;
  const open = [...board.toCheck, ...board.toPickUp, ...board.collected, ...board.atHub.map(row => row.parcel),
    ...board.onTheWay, ...board.problems];
  const due = open.filter(p => (p.window?.day ?? dayOf(new Date(p.createdAt))) <= day);
  const drivers = board.runs.flatMap(r => r.who.kind === "driver" ? [r.who.user.id] : []);
  const plan = suggestPlan(state, actor, day, now, drivers);
  const estimates = new Map<string, number>();
  for (const run of plan?.runs ?? []) {
    for (const stop of run.stops) {
      if (stop.kind === "delivery") estimates.set(stop.parcelIds[0], Date.parse(stop.at));
    }
  }

  const deliveries = due.filter(p => p.status !== "returning" && !p.returnRequest)
    .map(parcel => ({
      parcel, checks: readiness(parcel), end: deadline(parcel), canAct: dispatchScope(viewer, parcel.buyer.areaId),
      risk: forecast(parcel, estimates.get(parcel.id), now.getTime()),
    })).sort((a, b) => a.end - b.end);
  const scheduled = deliveries.filter(row => row.parcel.window?.day === day);
  const cod = scheduled.filter(({ parcel: p }) => p.payment === "on_delivery" && nextStep(p) !== "decide");
  const atRisk = deliveries.filter(row => row.risk);
  const returns = open.filter(p => (p.status === "returning" || p.returnRequest) &&
    (live || (p.window?.day ?? day) <= day));
  const capacity = board.runs.flatMap(run => run.who.kind === "driver" ? [{
    key: run.who.user.id, name: run.who.user.name, load: run.load.open, limit: run.load.max,
  }] : []);
  const full = capacity.filter(c => c.limit !== null && c.load >= c.limit).length;
  const roads = live ? board.areas.flatMap(({ area }) => {
    const group = affectedStops(area, open, day);
    return group ? [{ ...group, canAct: dispatchScope(viewer, area.id) }] : [];
  }) : [];

  return { day, scheduled, cod, deliveries, atRisk, roads, capacity, full, returns,
    expectedAgorot: cod.reduce((sum, row) => sum + row.parcel.amountDueAgorot, 0),
    unconfirmed: deliveries.filter(row => row.checks.includes("reply")),
    checks: deliveries.filter(row => row.checks.length),
    ready: deliveries.filter(row => !row.checks.length),
    areas: board.areas, late: deliveries.filter(row => row.end < now.getTime()).map(row => row.parcel),
  };
}

export type Briefing = NonNullable<ReturnType<typeof briefingFor>>;
export type BriefingRow = Briefing["deliveries"][number];
