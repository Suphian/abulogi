"use client";

import type { ReactNode } from "react";
import { useActor, useAppState, useNow } from "@/data";
import { dayOf, parcelsFor, type RunView } from "@/domain";
import { formatRelative, formatTime, runTiming, useLang, vehicleKind } from "@/i18n";
import { Facts, Ltr, Pill, Progress, Row, Stack, Text, VehicleArt, type Tone } from "@/ui";
import { PersonLinks } from "./links";
import { driverAvatar, duration } from "./parcelLine";
import { updateText } from "./ParcelTrack";
import { words } from "./strings";

const tone: Record<RunView["timing"], Tone> = {
  not_started: "neutral", on_time: "info", late: "warn", finished: "good",
};

export function RunSummary({ run, actions }: { run: RunView; actions?: ReactNode }) {
  const { lang, t } = useLang();
  const now = useNow();
  const driver = run.who.kind === "driver" ? run.who.user : null;
  const vehicle = driver?.vehicle;
  const vehicleName = vehicle && (vehicle.name ?? t(vehicleKind[vehicle.kind]));
  const name = driver ? t(driver.name) : t(words.carrier);
  const { timing, startedAt, expectedEnd, latestUpdate, load } = run;
  // load.open includes assigned pickups and parcels waiting at the hub.
  // Physical custody only changes on a scan.
  const parcels = parcelsFor(useAppState(), useActor());
  const onBoard = parcels.filter(({ holder }) => driver
    ? holder.kind === "driver" && holder.userId === driver.id
    : holder.kind === "carrier").length;
  const last = [run.position?.at, latestUpdate?.at, startedAt, ...run.points.map(point => point.doneAt)]
    .filter((at): at is string => !!at).sort().at(-1);
  const minutes = expectedEnd ? Math.max(0, Math.ceil((Date.parse(expectedEnd) - now.getTime()) / 60_000)) : null;
  const progress = timing === "finished" ? 1 : run.done / Math.max(1, run.left + run.done);
  const fallback = t(words.unknown);

  return (
    <Stack gap={4}>
      <Row className="justify-between" gap={2}>
        {vehicle && (
          <Stack gap={0}>
            <Text strong><bdi>{vehicleName}</bdi></Text>
            {vehicle.plate && <Text tone="muted"><Ltr>{vehicle.plate}</Ltr></Text>}
          </Stack>
        )}
        <Pill tone={tone[timing]}>{t(runTiming[timing])}</Pill>
      </Row>
      {vehicle && vehicleName && <VehicleArt kind={vehicle.kind} label={vehicleName} />}
      <Row gap={2}>
        {driver && driverAvatar(driver, lang, "large")}
        <Stack gap={0} className="min-w-0 flex-1">
          <Text strong>{name}</Text>
          <Text tone="muted" size="small">
            {last ? t(words.updated, { time: formatRelative(last, now, lang, "short") }) : t(words.noUpdate)}
          </Text>
        </Stack>
        {driver?.phone && <PersonLinks phone={driver.phone} whatsapp={driver.whatsapp} />}
      </Row>
      <Progress label={t(words.runProgress)} value={progress} moving={!!startedAt && timing !== "finished"}
        start={startedAt ? formatTime(startedAt, lang) : fallback}
        end={expectedEnd ? formatTime(expectedEnd, lang) : fallback}
        startNote={run.points[0]?.name[lang]} endNote={run.points.at(-1)?.name[lang]}
      />
      <Facts items={[
        { key: "load", label: t(words.onBoard), value: dayOf(now) !== run.day ? fallback : load.max === null ? onBoard
          : t(words.capacity, { count: onBoard, limit: load.max }) },
        { key: "left", label: t(words.stopsLeft), value: run.left },
        { key: "time", label: t(words.timeLeft), value: timing === "finished" ? duration(0, lang)
          : minutes === null ? fallback : duration(minutes, lang) },
      ]} />
      {latestUpdate && (
        <Row gap={2} className="justify-between">
          <Text>{updateText(latestUpdate.update, lang)}</Text>
          <Text tone="muted">{formatTime(latestUpdate.at, lang)}</Text>
        </Row>
      )}
      {actions}
    </Stack>
  );
}
