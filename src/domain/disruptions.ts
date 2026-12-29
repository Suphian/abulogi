import { activeDriverUpdate, isOpen, nextStep } from "./rules";
import { fail, type Context } from "./context";
import type { Area, Day, Parcel, RoadReview } from "./types";

export function roadReport(p: Parcel) {
  if (p.hold?.reason === "road_closed") return "held";
  if (p.status === "attempt_failed" && p.attempts.at(-1)?.reason === "road_closed") return "road_closed";
  const kind = activeDriverUpdate(p)?.update?.kind;
  return kind === "checkpoint" || kind === "road_closed" ? kind : null;
}

export function canReviseRoadStop(p: Parcel) {
  return p.hold?.reason === "road_closed" && !p.returnRequest &&
    (p.status === "confirmed" || p.status === "picked_up" || p.status === "out_for_delivery") &&
    (p.buyerReply.state === "waiting" || p.buyerReply.state === "confirmed");
}

function eligible(p: Parcel, day: Day, resume: boolean) {
  if (!isOpen(p)) return false;
  if (resume) return p.hold?.reason === "road_closed";
  return !!p.window && p.window.day <= day && p.status !== "returning" && nextStep(p) !== "decide";
}

// A report does not tell us which roads other drivers can use. List nearby stops
// as candidates only. A dispatcher selects them explicitly before any changes.
export function affectedStops(area: Area, parcels: Parcel[], day: Day) {
  const stops = parcels.filter(p => p.buyer.areaId === area.id && isOpen(p));
  const reported = stops.filter(roadReport);
  if (!reported.length && !area.paused) return null;
  const held = stops.filter(p => eligible(p, day, true));
  const candidates = stops.filter(p => eligible(p, day, false));
  const protectedCount = stops.filter(p => p.hold && p.hold.reason !== "road_closed").length;
  return { area, reported, held, candidates, protectedCount };
}

export type RoadGroup = NonNullable<ReturnType<typeof affectedStops>>;

export function roadReview(areaId: string, selected: Parcel[]): RoadReview {
  return { areaId, parcels: selected.map(p => ({ id: p.id, lastEventId: p.history.at(-1)!.id })) };
}

export function reviewedStops(ctx: Context, parcelId: string, review: RoadReview, resume: boolean) {
  const area = ctx.area(review.areaId);
  if (area.paused) fail("on_hold");
  const selected = ctx.parcels(review.parcels.map(p => p.id));
  const day = ctx.localTime().day;
  if (selected[0].id !== parcelId) fail("wrong_status", "review");
  if (!resume && !ctx.state.parcels.some(p =>
    p.buyer.areaId === area.id && isOpen(p) && roadReport(p))) fail("wrong_status", "review");
  for (const [i, p] of selected.entries()) {
    if (p.buyer.areaId !== area.id || p.history.at(-1)?.id !== review.parcels[i].lastEventId ||
      !eligible(p, day, resume)) fail("wrong_status", "review", p.id);
  }
  // execute() audits the first parcel. Include the rest of the batch as well.
  for (const p of selected.slice(1)) ctx.writeAudit(ctx.action, { kind: "parcel", id: p.id });
  return selected;
}
