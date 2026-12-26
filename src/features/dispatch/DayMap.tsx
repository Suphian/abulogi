"use client";

import { useMemo } from "react";
import { runGeometry } from "@/components/runGeometry";
import { words } from "@/components/strings";
import { useRouteTicker } from "@/data/ticker";
import { placesFor, shopsFor, type DayBoard, type DayPlace, type Parcel, type RunView } from "@/domain";
import { formatRelative, plural } from "@/i18n";
import { LiveMap, type MapPoint } from "@/ui/map";
import { driverKey } from "./model";
import { placeMarks, positionAge } from "./panel";
import { parcelCount } from "./plan/strings";
import { useDispatch } from "./shared";
import { s } from "./strings";

export type Chosen = { parcel?: string | null; driver?: string | null; place?: string | null };

/** The places of the day for the parcels given, hub first. */
export function useDayPlaces(parcels: readonly Parcel[], withHub: boolean) {
  const { state, actor } = useDispatch();
  return useMemo(() => {
    const { hub } = state.settings;
    const places = placesFor(parcels, shopsFor(state, actor), state.areas, hub);
    if (withHub && !places.some(place => place.kind === "hub")) {
      places.unshift({ key: "hub", kind: "hub", name: hub.name, at: hub.at, parcels: [] });
    }
    return places;
  }, [parcels, withHub, state, actor]);
}

/** The whole day on one map: drivers, the hub, shops and towns with what waits there. */
export function DayMap({ board, places, runs, chosen, steady, onDriver, onPlace }: {
  board: DayBoard;
  places: readonly DayPlace[];
  runs: readonly RunView[];
  chosen: Chosen;
  /** Changes when the filters change. The map fits again only then. */
  steady: string;
  onDriver(key: string): void;
  onPlace(place: DayPlace): void;
}) {
  const { t, lang, now } = useDispatch();
  const seconds = useRouteTicker(runs.some(run => run.position?.source === "pretend" && run.left > 0));
  const driver = chosen.driver && chosen.driver !== "all" ? chosen.driver : null;
  const lines = useMemo(() => runGeometry(runs, lang, seconds, driver), [runs, lang, seconds, driver]);

  // Orange is for what moves. A route is quiet until its driver is chosen.
  const routes = lines.routes.map(route => ({ ...route, quiet: route.key !== driver }));
  const vehicles = lines.vehicles.map(vehicle => {
    const run = runs.find(run => driverKey(run.who) === vehicle.key);
    const age = run && positionAge(run, now);
    return {
      ...vehicle, stale: !!age?.old,
      tag: formatRelative(age?.minutes && run?.position ? run.position.at : now, now, lang, "short"),
    };
  });
  const points: MapPoint[] = places.map(place => {
    const { stopped, late, free } = placeMarks(place, board);
    const marks = [
      stopped && t(s.problemCount, { count: stopped }),
      late && t(words.lateCount, { count: late }),
      free && t(words.noDriverCount, { count: free }),
    ].filter(Boolean).join(" · ");
    return {
      key: place.key, at: place.at, state: "next", kind: place.kind === "town" ? "area" : "place",
      icon: place.kind === "town" ? undefined : place.kind,
      title: t(place.name), tag: plural(place.parcels.length, parcelCount, lang), detail: marks || undefined,
      count: place.parcels.length, alert: stopped ? "bad" : late ? "warn" : undefined, open: free > 0,
      selected: place.key === chosen.place || place.parcels.some(p => p.id === chosen.parcel),
      quiet: !!driver && !place.parcels.some(p => driverKey(p.assignee) === driver),
    };
  });

  return (
    <LiveMap routes={routes} vehicles={vehicles} points={points} label={t(s.dayMap)} lang={lang}
      focus="all" steady={steady} note={t(words.simulated)}
      onVehicle={onDriver}
      onPoint={key => {
        const place = places.find(place => place.key === key);
        if (place) onPlace(place);
      }}
      words={{
        zoomIn: t(words.zoomIn), zoomOut: t(words.zoomOut),
        recenter: t(words.recenter), mapUnavailable: t(words.mapUnavailable),
      }}
    />
  );
}
