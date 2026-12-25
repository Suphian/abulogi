"use client";

import { useMemo } from "react";
import { useRouteTicker } from "@/data/ticker";
import type { RunView } from "@/domain";
import { useLang } from "@/i18n";
import { Text } from "@/ui";
import { LiveMap } from "@/ui/map";
import { runGeometry } from "./runGeometry";
import { words } from "./strings";

export function RunMap({ runs, selected, onSelect }: {
  runs: readonly RunView[];
  selected?: string | null;
  onSelect?: (driverId: string) => void;
}) {
  const { t, lang } = useLang();
  const seconds = useRouteTicker(runs.some(r => r.position?.source === "pretend" && r.left > 0));
  const map = useMemo(() => runGeometry(runs, lang, seconds, selected), [runs, lang, seconds, selected]);
  const focus = selected && map.vehicles.some(v => v.key === selected) ? { vehicle: selected } : "all";

  // @/ui/map itself loads the renderer with next/dynamic and ssr: false.
  return (
    <div>
      <LiveMap {...map} label={t(words.mapLabel)} lang={lang} focus={focus}
        onVehicle={onSelect}
        onPoint={onSelect && (key => onSelect(decodeURIComponent(key.split(":")[0])))}
        words={{
          zoomIn: t(words.zoomIn), zoomOut: t(words.zoomOut),
          recenter: t(words.recenter), mapUnavailable: t(words.mapUnavailable),
        }}
      />
      <Text as="p" tone="muted" size="small" className="px-3 py-1">{t(words.simulated)}</Text>
    </div>
  );
}
