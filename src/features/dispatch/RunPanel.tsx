"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Disclosure, Money, OnlineTag, PersonLinks, useParcelOptions } from "@/components";
import { updateText } from "@/components/ParcelTrack";
import { driverAvatar, duration } from "@/components/parcelLine";
import { parcelsFor, type DayBoard, type DayPlace, type RunView } from "@/domain";
import { formatRelative, formatTime, parcelEventType, plural, runTiming, useLang, vehicleKind } from "@/i18n";
import {
  Avatar, EmptyState, Facts, GroupedList, Line, Ltr, Menu, Meter, Pill, Progress, Row, Stack, Tag, Text, Timeline,
  type Tone,
} from "@/ui";
import { Icon } from "@/ui/icons";
import { Assignment } from "./Assignment";
import { EditRoute } from "./EditRoute";
import { assignmentTarget, boardParcels, driverKey, runHistory } from "./model";
import { BoardCount } from "./online/BoardCount";
import { positionAge } from "./panel";
import { parcelCount } from "./plan/strings";
import { dispatchLine, parcelUrl, useDispatch } from "./shared";
import { s } from "./strings";

const tone: Record<RunView["timing"], Tone> = {
  not_started: "neutral", on_time: "info", late: "warn", finished: "good",
};

function share(run: RunView) {
  return run.timing === "finished" ? 1 : run.done / Math.max(1, run.left + run.done);
}

/** Nothing chosen: every driver's day in one line each. */
export function DriversPanel({ runs, onSelect }: { runs: RunView[]; onSelect(key: string): void }) {
  const { t, lang, state } = useDispatch();
  return (
    <>
      <Text as="h2" strong className="hidden px-4 py-3 lg:block lg:ps-12">{t(s.team)}</Text>
      <BoardCount />
      {runs.map(run => {
        const { who, latestUpdate } = run;
        const key = driverKey(who);
        const name = t(who.kind === "driver" ? who.user.name : state.settings.carrierName);
        const total = run.done + run.left;
        return (
          <Line key={key} stacked onSelect={() => onSelect(key)}
            icon={who.kind === "driver" ? driverAvatar(who.user, lang) : <Avatar name={name} />}
            title={<span className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">{name}{who.kind === "driver" && <OnlineTag driver={who.user} />}</span>
              {run.late > 0 ? <Tag tone="warn">{t(runTiming.late)} {run.late}</Tag>
                : <Text tone="muted" size="small">{t(runTiming[run.timing])}</Text>}
            </span>}
            note={<span className="flex flex-col gap-2 pt-1">
              <Meter label={t(s.run)} value={share(run)} moving={!!run.startedAt && run.timing !== "finished"} />
              <span>{t(s.stopsDone, { done: run.done, total })}
                {latestUpdate && <> · {updateText(latestUpdate.update, lang)}</>}</span>
            </span>} />
        );
      })}
      {!runs.length && <EmptyState title={t(s.noStops)} />}
    </>
  );
}

type PanelProps = { run: RunView; board: DayBoard; onAll(): void; onSelect(id: string): void };

/** One driver: on time or not, how far along, then the stops. */
export function RunPanel({ run, board, onAll, onSelect }: PanelProps) {
  const { t, state, actor, lang, now, allowed } = useDispatch();
  const router = useRouter();
  const [dialog, setDialog] = useState<"change" | "edit">();
  const { who, day, latestUpdate, expectedEnd, timing, load } = run;
  const driver = who.kind === "driver" ? who.user : null;
  const key = driverKey(who);
  const name = t(driver ? driver.name : state.settings.carrierName);
  const assigned = boardParcels(board).filter(p => driverKey(p.assignee) === key && p.status !== "delivered"
    && (p.holder.kind === "driver" || p.holder.kind === "carrier" || !p.window || p.window.day <= day));
  const moving = assigned.filter(assignmentTarget);
  const staying = assigned.filter(p => !assignmentTarget(p));
  const history = runHistory(run, parcelsFor(state, actor));
  const editable = run.pickups.length > 1 || run.deliveries.length + run.returns.length > 1;
  const total = run.done + run.left;
  const minutes = expectedEnd ? Math.max(0, Math.ceil((Date.parse(expectedEnd) - now.getTime()) / 60_000)) : null;
  const age = positionAge(run, now);
  const blocked = latestUpdate?.update.kind === "checkpoint" || latestUpdate?.update.kind === "road_closed";
  const close = () => setDialog(undefined);
  const menu = [
    ...(driver ? [{ key: "manifest", title: t(s.manifest),
      onChoose: () => router.push("/dispatch/manifest/" + encodeURIComponent(key) + "?day=" + day) }] : []),
    ...(assigned.length > 0 && allowed("assignParcels")
      ? [{ key: "change", title: t(s.changeDriver), onChoose: () => setDialog("change") }] : []),
    ...(driver && editable && allowed("reorderStops")
      ? [{ key: "edit", title: t(s.editRoute), onChoose: () => setDialog("edit") }] : []),
    { key: "all", title: t(s.drivers), onChoose: onAll },
  ];
  return (
    <>
      <Stack gap={4} className="p-4 lg:pt-2">
        {/* A phone names the driver in the page header, so the face stands in for the name here. */}
        <Row gap={2} className="justify-between lg:ps-9">
          <Row gap={2} className="min-w-0 flex-1">
            <span className="flex lg:hidden">
              {driver ? driverAvatar(driver, lang, "large") : <Avatar name={name} size="large" />}
            </span>
            <Stack gap={0} className="min-w-0">
              <Row gap={2}>
                <Text as="h2" strong className="hidden lg:block">{name}</Text>
                <Pill tone={tone[timing]}>{t(runTiming[timing])}</Pill>
                {run.late > 0 && timing !== "late" && <Tag tone="warn">{t(runTiming.late)} {run.late}</Tag>}
                {driver && <OnlineTag driver={driver} />}
              </Row>
              {driver?.vehicle && (
                <Text tone="muted" size="small"><bdi>{driver.vehicle.name ?? t(vehicleKind[driver.vehicle.kind])}</bdi>
                  {driver.vehicle.plate && <> · <Ltr>{driver.vehicle.plate}</Ltr></>}</Text>
              )}
            </Stack>
          </Row>
          <Row gap={1}>
            {driver?.phone && <PersonLinks phone={driver.phone} whatsapp={driver.whatsapp} />}
            <Menu label={t(s.moreActions)} trigger={<Icon name="more" />} items={menu} />
          </Row>
        </Row>
        <Progress label={t(s.run)} value={share(run)} moving={!!run.startedAt && timing !== "finished"}
          start={t(s.stopsDone, { done: run.done, total })}
          end={timing === "finished" || minutes === null ? undefined : t(s.timeLeft, { time: duration(minutes, lang) })} />
        {latestUpdate && (
          <Text tone={blocked ? "warn" : undefined}>
            {updateText(latestUpdate.update, lang)} · {formatRelative(latestUpdate.at, now, lang, "short")}
          </Text>
        )}
      </Stack>
      <RunStops run={run} board={board} onSelect={onSelect} />
      <Stack gap={2} className="p-4">
        <Facts items={[
          { key: "load", label: t(s.load),
            value: <Ltr>{load.max === null ? load.open : [load.open, load.max].join("/")}</Ltr> },
          { key: "collect", label: t(s.collect), value: <Money agorot={run.toCollectAgorot} /> },
          ...(driver ? [{ key: "position", label: t(s.position), value: !age ? t(s.notShared)
            : age.old ? <Text tone="warn">{t(s.lastSeen, { time: formatRelative(run.position!.at, now, lang, "short") })}</Text>
            : [age.simulated && t(s.simulatedNow), age.minutes ? formatRelative(run.position!.at, now, lang, "short")
              : formatRelative(now, now, lang, "short")].filter(Boolean).join(" · ") }] : []),
        ]} />
        {history.length > 0 && (
          <Disclosure title={t(s.trip)}>
            <Timeline items={history.map(event => ({
              title: event.update ? updateText(event.update, lang) : t(parcelEventType[event.type]),
              detail: <><Ltr>{event.parcelId}</Ltr> {event.place && t(event.place)}</>,
              time: formatTime(event.at, lang), done: true,
            }))} />
          </Disclosure>
        )}
      </Stack>
      {/* Keep dialog groups outside the sticky phone panel header. */}
      {dialog && createPortal(dialog === "change"
        ? <Assignment current={{ key, name }} parcels={moving} staying={staying} onClose={close} />
        : <EditRoute run={run} onClose={close} />, document.body)}
    </>
  );
}

/** A parcel line for a panel: the code leads, and the window sits under the amount. */
function narrow(line: ReturnType<typeof dispatchLine>) {
  return {
    ...line, title: <><Ltr>{line.key}</Ltr> · {line.title}</>,
    end: <span className="flex flex-col"><span>{line.end}</span><Text tone="muted" size="small">{line.endNote}</Text></span>,
    endNote: undefined,
  };
}

/** The next stop by name, then one line for each stop after it. Finished
 * stops wait behind one fold. A stop shows its parcels when it is opened. */
function RunStops({ run, board, onSelect }: Omit<PanelProps, "onAll">) {
  const { t, lang } = useLang();
  const options = useParcelOptions();
  const parcels = new Map([...run.doneToday, ...boardParcels(board)].map(p => [p.id, p]));
  const late = new Set(board.late.map(p => p.id));
  const labels = { shop: s.pickups, delivery: s.deliveries, return: s.returns };
  const lines = (point: RunView["points"][number]) => point.parcelIds.flatMap(id => {
    const p = parcels.get(id);
    if (!p) return [];
    const sameRun = driverKey(p.assignee) === driverKey(run.who);
    return [narrow(dispatchLine(p, { ...options, late: late.has(id), ...(sameRun && p.status !== "returned"
      ? { onSelect: () => onSelect(id) } : { href: parcelUrl(id) }) }))];
  });
  const stop = (point: RunView["points"][number]) => {
    const rows = lines(point);
    return {
      key: point.key, count: rows.length, lines: rows, startsClosed: true,
      title: [t(labels[point.kind]), t(point.name)].join(" · "),
    };
  };
  const next = run.points.find(point => point.state === "current") ?? run.points.find(point => point.state === "next");
  const later = run.points.filter(point => point.state !== "done" && point !== next);
  const done = run.points.filter(point => point.state === "done");
  const first = next && lines(next);
  return (
    <>
      {next && first && (
        <>
          <Stack gap={0} className="px-4 pb-3">
            <Text tone="muted">{t(s.nextStop)}</Text>
            <Text as="h3" strong size="lead">{t(next.name)}</Text>
            <Text tone="muted">{t(labels[next.kind])} · {plural(first.length, parcelCount, lang)}</Text>
          </Stack>
          <GroupedList label={t(s.nextStop)}
            groups={[{ key: next.key, title: t(s.parcels), count: first.length, lines: first, startsClosed: true }]} />
        </>
      )}
      {later.length > 0 && <GroupedList label={t(s.laterStops)} groups={later.map(stop)} />}
      {done.length > 0 && (
        <div className="px-4">
          <Disclosure title={t(s.doneStops, { count: done.length })}>
            <GroupedList label={t(s.doneStops, { count: done.length })} groups={done.map(stop)} />
          </Disclosure>
        </div>
      )}
      {!run.points.length && <EmptyState title={t(s.noStops)} />}
    </>
  );
}

/** A spot on the map that holds more than one parcel. */
export function PlacePanel({ place, board, onSelect }: {
  place: DayPlace; board: DayBoard; onSelect(id: string): void;
}) {
  const { t } = useLang();
  const options = useParcelOptions();
  const late = new Set(board.late.map(p => p.id));
  return (
    <>
      <Text as="h2" strong className="hidden px-4 py-3 lg:block lg:ps-12">{t(place.name)}</Text>
      <GroupedList label={t(place.name)} groups={[{
        key: place.key, title: t(s.parcels), count: place.parcels.length,
        lines: place.parcels.map(p =>
          narrow(dispatchLine(p, { ...options, late: late.has(p.id), onSelect: () => onSelect(p.id) }))),
      }]} />
    </>
  );
}
