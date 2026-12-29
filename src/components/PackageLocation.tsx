"use client";

import { useMemo } from "react";
import { useNow } from "@/data";
import { roadBetween } from "@/data/roads";
import { useRouteTicker } from "@/data/ticker";
import type { Lang } from "@/domain";
import type { Whereabouts } from "@/domain/whereabouts";
import { formatRelative, plural, useLang } from "@/i18n";
import { Stack, Text } from "@/ui";
import { distance, lineLength, LiveMap, pointAt, type MapPoint, type MapVehicle } from "@/ui/map";
import { places, stops, words } from "./PackageLocation/strings";
import { words as shared } from "./strings";

// Always empty: a line would show the streets the driver came from.
const routes: [] = [];

/** All the map may show, taken from `where` and nothing else. */
function drawing({ place, town, at, driver }: Whereabouts, seconds: number, now: Date, lang: Lang) {
  const points: MapPoint[] = [], vehicles: MapVehicle[] = [];
  const end = driver?.door ?? at;
  if (driver?.door) {
    points.push({ key: "door", kind: "place", icon: "home", at: driver.door, tag: words.you[lang] });
  } else if (at) {
    points.push({ key: "town", kind: "area", icon: place === "to_you" ? "home" : "parcel", at, tag: town?.[lang] });
  }
  let left = 0;
  if (driver) {
    let position = driver.at;
    if (end) {
      const path = roadBetween(position, end);
      // The demo moves a pretend driver the way the dispatch map does, and stops it just short of the door.
      const share = Math.min(0.98, seconds * 9 / Math.max(1, lineLength(path)));
      if (driver.simulated) position = pointAt(path, share) ?? position;
      left = distance(position, end);
    }
    vehicles.push({
      key: "driver", at: position, kind: driver.vehicle, label: words.driver[lang],
      tag: formatRelative(driver.seenAt, now, lang, "short"), stale: driver.old,
    });
  }
  // The camera stays still under the finger. It fits again each time about half of the way is done.
  const steady = [place, end?.lat, end?.lng, Math.round(Math.log2(Math.max(100, left)))].join();
  return { points, vehicles, steady };
}

/** Where a package is: the words first, then the map. Give it what `whereabouts` returns. */
export function PackageLocation({ where }: { where: Whereabouts }) {
  const { t, lang } = useLang();
  const now = useNow();
  const { place, town, stopsAhead, driver } = where;
  const seconds = useRouteTicker(!!driver?.simulated);
  const map = useMemo(() => drawing(where, seconds, now, lang), [where, seconds, now, lang]);
  // The page's status already says "On the way", so how many come first is the better answer.
  const title = stopsAhead === 0 ? t(words.next) : stopsAhead ? plural(stopsAhead, stops, lang)
    : t(places[place], { town: town?.[lang] ?? "" });

  return (
    <Stack gap={2}>
      <div aria-live="polite">
        <Text as="h2" size="lead" strong>{title}</Text>
      </div>
      {driver?.old && <Text tone="muted" size="small">{t(words.seen, { time: formatRelative(driver.seenAt, now, lang) })}</Text>}
      {map.points.length + map.vehicles.length > 0 && (
        <div className={`ui-map-room ${driver ? "h-64" : "h-48"} [--ui-map-height:100%] sm:h-80`}>
          <LiveMap {...map} routes={routes} lang={lang} focus="all" label={t(words.map)}
            note={driver?.simulated ? t(shared.simulated) : undefined}
            words={{
              zoomIn: t(shared.zoomIn), zoomOut: t(shared.zoomOut),
              recenter: t(shared.recenter), mapUnavailable: t(shared.mapUnavailable),
            }} />
        </div>
      )}
    </Stack>
  );
}
