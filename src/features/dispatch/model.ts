import { dayOf, type Assignee, type DayBoard, type Parcel, type RunView } from "@/domain";

export function validDay(value: string | null, fallback: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value))) return fallback;
  return new Date(value).toISOString().slice(0, 10) === value ? value : fallback;
}

export function shiftDay(day: string, delta: number) {
  return new Date(Date.parse(day) + delta * 86400000).toISOString().slice(0, 10);
}

export function driverKey(who: Assignee | RunView["who"] | null) {
  if (!who) return "";
  return who.kind === "carrier" ? "carrier" : "user" in who ? who.user.id : who.userId;
}

export function priorityRun(runs: RunView[]) {
  function score(run: RunView) {
    const delay = run.latestUpdate?.update.kind;
    const blocked = delay === "checkpoint" || delay === "road_closed";
    return [Number(blocked && run.left > 0), run.late, run.failed, Number(delay === "running_late"), run.left];
  }
  return runs.filter(run => run.points.length || run.load.open).sort((a, b) => {
    const other = score(b);
    return score(a).map((n, i) => other[i] - n).find(Boolean) ?? 0;
  })[0];
}

export function boardParcels(board: DayBoard) {
  return [...board.toCheck, ...board.toPickUp, ...board.collected, ...board.atHub.map(row => row.parcel),
    ...board.onTheWay, ...board.problems, ...board.delivered];
}

// Display controls at the handoff where they apply. The command validates the whole batch.
export function assignmentTarget(p: Parcel) {
  return (p.holder.kind === "shop" && p.status === "confirmed") ||
    (p.holder.kind === "hub" && ["picked_up", "returning", "attempt_failed"].includes(p.status));
}

export function checkInTarget(p: Parcel) {
  return (p.holder.kind === "driver" || p.holder.kind === "carrier") &&
    ["picked_up", "returning", "attempt_failed"].includes(p.status);
}

export function scanIds(value: string) {
  return [...new Set(value.toUpperCase().split(/[\s,،;]+/).filter(Boolean))];
}

export function runHistory(run: RunView, parcels: Parcel[]) {
  const key = driverKey(run.who);
  const history = parcels.flatMap(p => {
    let previous: Parcel["holder"] | undefined;
    return p.history.flatMap(e => {
      // Dispatch can record the driver's hub arrival, even if another driver takes over later.
      const broughtIn = e.type === "arrived_hub" && previous?.kind === "driver" && previous.userId === key;
      if (e.holder) previous = e.holder;
      return e.track === "parcel" && (e.by === key || broughtIn) && dayOf(new Date(e.at)) === run.day
        ? [{ ...e, parcelId: p.id }] : [];
    });
  });
  return history.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

export function move<T>(items: T[], index: number, delta: number) {
  const to = index + delta;
  if (to < 0 || to >= items.length || !items[index]) return items;
  const copy = items.slice();
  copy.splice(to, 0, ...copy.splice(index, 1));
  return copy;
}

export function manifestStops(parcels: Parcel[], driverId: string, day: string) {
  return parcels.filter(p => driverKey(p.assignee) === driverId && p.window?.day === day
    && !["delivered", "returned", "cancelled"].includes(p.status))
    .sort((a, b) => (a.stopOrder ?? 0) - (b.stopOrder ?? 0));
}
