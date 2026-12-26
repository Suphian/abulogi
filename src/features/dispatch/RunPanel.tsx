"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import {
  HolderText, Money, NextStepText, RunMap, RunSummary, WindowText, useParcelOptions,
} from "@/components";
import { updateText } from "@/components/ParcelTrack";
import { driverAvatar } from "@/components/parcelLine";
import { parcelsFor, type DayBoard, type Parcel, type RunView } from "@/domain";
import { formatTime, parcelEventType, runTiming, useLang } from "@/i18n";
import {
  Avatar, Button, Divider, EmptyState, Facts, GroupedList, Line, Ltr, Row, Stack, Text, Timeline,
} from "@/ui";
import { Icon } from "@/ui/icons";
import { Assignment } from "./Assignment";
import { EditRoute } from "./EditRoute";
import { assignmentTarget, boardParcels, driverKey, runHistory } from "./model";
import { dispatchLine, OpenParcel, parcelUrl, useDispatch } from "./shared";
import { s } from "./strings";

export function AllDrivers({ runs, onSelect }: { runs: RunView[]; onSelect(key: string): void }) {
  const { t, lang, state } = useDispatch();
  return (
    <>
      <RunMap runs={runs} onSelect={onSelect} />
      <Text as="h2" strong className="hidden px-4 py-3 lg:block">{t(s.drivers)}</Text>
      {runs.map(run => {
        const { who, load, latestUpdate } = run;
        const key = driverKey(who);
        const name = t(who.kind === "driver" ? who.user.name : state.settings.carrierName);
        return (
          <Line key={key} onSelect={() => onSelect(key)}
            icon={who.kind === "driver" ? driverAvatar(who.user, lang) : <Avatar name={name} />}
            title={<span className="flex flex-col gap-1 py-2">
              <span>{name} · {t(s.collect)} <Money agorot={run.toCollectAgorot} /></span>
              <Text tone="muted" size="small">
                {t(s.pickups)} {run.pickups.length} · {t(s.deliveries)} {run.deliveries.length} · {t(s.load)}{" "}
                <Ltr>{load.max === null ? load.open : [load.open, load.max].join("/")}</Ltr>
              </Text>
              <Text tone="muted" size="small">
                {t(s.done)} {run.done} · {t(s.left)} {run.left} · {t(runTiming.late)} {run.late}
              </Text>
              {latestUpdate && <Text size="small">{updateText(latestUpdate.update, lang)} · {formatTime(latestUpdate.at, lang)}</Text>}
            </span>} />
        );
      })}
    </>
  );
}

type PanelProps = {
  run: RunView; selected?: Parcel; board: DayBoard; onAll(): void; onSelect(id: string): void;
};

export function RunPanel({ run, selected, board, onAll, onSelect }: PanelProps) {
  const { t, state, actor, lang, allowed } = useDispatch();
  const [dialog, setDialog] = useState<"change" | "edit">();
  const [showHistory, setShowHistory] = useState(false);
  const { who, day } = run;
  const key = driverKey(who);
  const name = t(who.kind === "driver" ? who.user.name : state.settings.carrierName);
  const assigned = boardParcels(board).filter(p => driverKey(p.assignee) === key && p.status !== "delivered"
    && (p.holder.kind === "driver" || p.holder.kind === "carrier" || !p.window || p.window.day <= day));
  const moving = assigned.filter(assignmentTarget);
  const staying = assigned.filter(p => !assignmentTarget(p));
  const history = runHistory(run, parcelsFor(state, actor));
  const next = run.points.find(point => point.state === "current");
  const editable = run.pickups.length > 1 || run.deliveries.length + run.returns.length > 1;
  const close = () => setDialog(undefined);
  return (
    <>
      <RunMap runs={[run]} selected={key} />
      <Stack className="p-4">
        <RunSummary run={run} />
        <Facts items={[
          ...(next ? [{ key: "next", label: t(s.nextStop), value: t(next.name) }] : []),
          { key: "collect", label: t(s.collect), value: <Money agorot={run.toCollectAgorot} /> },
        ]} />
        <Row gap={2}>
          <Button variant="secondary" onClick={onAll}>{t(s.drivers)}</Button>
          {who.kind === "driver" && <Button variant="quiet"
            href={"/dispatch/manifest/" + encodeURIComponent(key) + "?day=" + day}>{t(s.manifest)}</Button>}
          {assigned.length > 0 && allowed("assignParcels") &&
            <Button variant="quiet" onClick={() => setDialog("change")}>{t(s.changeDriver)}</Button>}
          {who.kind === "driver" && editable && allowed("reorderStops") &&
            <Button variant="quiet" onClick={() => setDialog("edit")}>{t(s.editRoute)}</Button>}
        </Row>
        {selected && <>
          <Divider />
          <Row className="justify-between"><Text strong><Ltr>{selected.id}</Ltr></Text><OpenParcel parcel={selected} /></Row>
          <Facts items={[
            { key: "holder", label: t(s.holder), value: <HolderText parcel={selected} /> },
            { key: "step", label: t(s.nextStep), value: <NextStepText parcel={selected} /> },
            { key: "time", label: t(s.window), value: <WindowText window={selected.window} /> },
          ]} />
        </>}
        {history.length > 0 && <>
          <Divider />
          <Row>
            <Button variant="quiet" aria-expanded={showHistory} icon={<Icon name={showHistory ? "close" : "expand"} />}
              onClick={() => setShowHistory(!showHistory)}>{t(s.trip)}</Button>
          </Row>
          {showHistory && <Timeline items={history.map(event => ({
            title: event.update ? updateText(event.update, lang) : t(parcelEventType[event.type]),
            detail: <><Ltr>{event.parcelId}</Ltr> {event.place && t(event.place)}</>,
            time: formatTime(event.at, lang), done: true,
          }))} />}
        </>}
      </Stack>
      <RunStops run={run} selected={selected} board={board} onSelect={onSelect} />
      {/* Keep dialog groups outside the sticky phone panel header. */}
      {dialog && createPortal(dialog === "change"
        ? <Assignment current={{ key, name }} parcels={moving} staying={staying} onClose={close} />
        : <EditRoute run={run} onClose={close} />, document.body)}
    </>
  );
}

function RunStops({ run, selected, board, onSelect }: Omit<PanelProps, "onAll">) {
  const { t } = useLang();
  const options = useParcelOptions();
  const parcels = new Map([...run.doneToday, ...boardParcels(board)].map(p => [p.id, p]));
  const late = new Set(board.late.map(p => p.id));
  const focus = run.points.find(point => !point.doneAt && point.parcelIds.includes(selected?.id ?? ""))
    ?? run.points.findLast(point => point.parcelIds.includes(selected?.id ?? ""));
  const groups = run.points.map((point, index) => {
    const labels = { shop: s.pickups, hub: s.hub, delivery: s.deliveries, return: s.returns };
    const lines = point.parcelIds.flatMap(id => {
      const p = parcels.get(id);
      if (!p) return [];
      const sameRun = driverKey(p.assignee) === driverKey(run.who);
      const line = dispatchLine(p, { ...options, selected: id === selected?.id && point === focus,
        late: late.has(id), ...(sameRun && p.status !== "returned"
          ? { onSelect: () => onSelect(id) } : { href: parcelUrl(id) }) });
      return [{
        ...line, title: <><Ltr>{id}</Ltr> · {line.title}</>,
        end: <span className="flex flex-col"><span>{line.end}</span><Text tone="muted" size="small">{line.endNote}</Text></span>,
        endNote: undefined,
      }];
    });
    const title = [index + 1, t(labels[point.kind]), point.kind === "hub" ? null : t(point.name),
      point.doneAt ? t(s.done) : null].filter(Boolean).join(" · ");
    return { key: point.key, title, count: lines.length, lines, startsClosed: !!point.doneAt && point !== focus };
  });
  return <GroupedList groups={groups} label={t(s.run)} empty={<EmptyState title={t(s.noStops)} />} />;
}
