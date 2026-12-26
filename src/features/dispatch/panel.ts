import type { DayBoard, DayPlace, ExceptionItem, Parcel, RunView } from "@/domain";
import { problem } from "./ExceptionsScreen";
import type { Action } from "./ParcelActions";

const urgency: ExceptionItem["kind"][] = ["hold", "failed", "return_requested", "reschedule", "issue", "late"];

/** What is most in the way of this parcel: a stop or a hold, then a request, then lateness. */
export function firstTrouble(parcel: Parcel, exceptions: readonly ExceptionItem[]): ExceptionItem | undefined {
  return exceptions.filter(item => item.parcel.id === parcel.id)
    .sort((a, b) => urgency.indexOf(a.kind) - urgency.indexOf(b.kind))[0];
}

/** The one thing dispatch should do next for this parcel, or nothing when the
 * next move is the driver's. */
export function mainAction(parcel: Parcel, exceptions: readonly ExceptionItem[], available: readonly Action[],
  canResolve: boolean): { action: Action; item?: ExceptionItem } | null {
  const item = firstTrouble(parcel, exceptions);
  if (item) {
    const { action } = problem(item);
    if (action === "resolveIssue" ? canResolve : available.includes(action)) return { action, item };
  }
  const next = available.find(a => a === "liftHold" || a === "confirmParcel" || a === "scheduleRetry")
    ?? (!parcel.assignee && available.includes("assignParcels") ? "assignParcels" : undefined);
  return next ? { action: next } : null;
}

/** What stands out about a place on the map. */
export function placeMarks(place: DayPlace, board: Pick<DayBoard, "late" | "unassigned" | "problems">) {
  const ids = new Set(place.parcels.map(p => p.id));
  const count = (list: readonly Parcel[]) => list.filter(p => ids.has(p.id)).length;
  return { stopped: count(board.problems), late: count(board.late), free: count(board.unassigned) };
}

export const oldAfterMinutes = 5;

/** How old the position on the map is. A simulated one keeps moving while the
 * driver has stops left, so it is always now. Any other fix ages from its time. */
export function positionAge(run: Pick<RunView, "position" | "left" | "timing">, now: Date) {
  const fix = run.position;
  if (!fix) return null;
  const moving = fix.source === "pretend" && run.left > 0 && run.timing !== "finished";
  const minutes = moving ? 0 : Math.max(0, Math.floor((now.getTime() - Date.parse(fix.at)) / 60_000));
  return { minutes, old: minutes >= oldAfterMinutes, simulated: fix.source === "pretend" };
}
