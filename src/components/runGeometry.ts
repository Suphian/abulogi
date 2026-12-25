import { roadBetween } from "@/data/roads";
import type { Lang, LatLng, RunPoint, RunView } from "@/domain";
import { formatWindow } from "@/i18n";
import { lineLength, pointAt, splitLine, type MapPoint, type MapRoute, type MapVehicle } from "@/ui/map";

type Located = RunPoint & { at: LatLng };

function line(stops: Located[]) {
  const path: LatLng[] = [];
  stops.forEach(({ at }, i) => {
    if (!i) path.push(at);
    else path.push(...roadBetween(stops[i - 1].at, at).slice(1));
  });
  return path;
}

/** A fix belongs to the active leg only. A later visit to the same shop must
 * not move the vehicle backwards along an already completed leg. */
function routeFor(run: RunView, visited: Located[], upcoming: Located[], seconds: number) {
  const done = line(visited);
  const ahead = line(upcoming);
  const last = done.at(-1);
  const next = ahead[0];
  const fix = run.position;
  if (!next) return { done, ahead, at: fix };
  if (!fix) {
    if (last) ahead.unshift(...roadBetween(last, next).slice(0, -1));
    return { done, ahead, at: null };
  }

  const origin = { lat: fix.lat, lng: fix.lng };
  const leg = roadBetween(last ?? origin, next);
  const split = splitLine(leg, origin);
  if (last) done.push(...split.done.slice(1, -1));
  // Keep the first fix, including when the demo starts off the straight line.
  const remaining = [origin, ...split.ahead.slice(1)];
  if (remaining.length === 1) remaining.push(next);
  let at = origin;
  if (fix.source === "pretend" && seconds > 0 && run.timing !== "finished") {
    // Stay just short of the next handoff until someone records it.
    const share = Math.min(0.98, seconds * 9 / Math.max(1, lineLength(remaining)));
    at = pointAt(remaining, share) ?? origin;
    const progress = splitLine(remaining, at);
    done.push(...progress.done.slice(0, -1));
    ahead.unshift(...progress.ahead.slice(1, -1));
  } else {
    ahead.unshift(...remaining.slice(1, -1));
  }
  done.push(at);
  ahead.unshift(at);
  return { done, ahead, at };
}

export function runGeometry(runs: readonly RunView[], lang: Lang, seconds: number, selected?: string | null) {
  const routes: MapRoute[] = [];
  const vehicles: MapVehicle[] = [];
  const points: MapPoint[] = [];
  for (const run of runs) {
    const driver = run.who.kind === "driver" ? run.who.user : null;
    const key = driver?.id ?? "carrier";
    const stops = run.points.filter((point): point is Located => point.at !== null);
    const visited = stops.filter(p => p.state === "done").sort((a, b) => (a.doneAt ?? "").localeCompare(b.doneAt ?? ""));
    const upcoming = stops.filter(p => p.state !== "done");
    const { done, ahead, at } = routeFor(run, visited, upcoming, seconds);
    routes.push({ key, done, ahead, quiet: !!selected && key !== selected });
    if (driver && at) vehicles.push({
      key, at, kind: driver.vehicle?.kind ?? "car", label: driver.name[lang], selected: key === selected,
    });
    const ordered = [...visited, ...upcoming];
    ordered.forEach((stop, i) => {
      points.push({
        key: encodeURIComponent(key) + ":" + stop.key, at: stop.at, state: stop.state,
        title: stop.kind === "hub" ? undefined : stop.name[lang],
        tag: stop.kind === "hub" ? stop.name[lang] : undefined,
        kind: stop.kind === "hub" ? "place" : !i ? "start" : i === ordered.length - 1 ? "end" : "stop",
        detail: stop.window ? formatWindow(stop.window, lang) : undefined,
      });
    });
  }
  return { routes, vehicles, points };
}
