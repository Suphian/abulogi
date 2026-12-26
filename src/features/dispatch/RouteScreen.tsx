"use client";

import { Suspense, useState } from "react";
import { parcelGroups, useParcelOptions } from "@/components";
import { type DayBoard, type Parcel } from "@/domain";
import { errorText, formatDay, runTiming, useLang } from "@/i18n";
import {
  Button, Chips, EmptyState, GroupedList, IconButton, Menu, Notice, Row, Skeleton, StateIcon, Workspace, useToast,
} from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { Assignment, HubScan } from "./Assignment";
import { Areas, BoardFilter, EmptyAssignment } from "./BoardTools";
import { ParcelDetails } from "./ParcelScreen";
import { AllDrivers, RunPanel } from "./RunPanel";
import { assignmentTarget, boardParcels, checkInTarget, driverKey, priorityRun, shiftDay } from "./model";
import { DayPicker, dispatchLine, navigate, useDispatchBoard } from "./shared";
import { s } from "./strings";

export function RouteScreen() {
  return <Suspense fallback={<Skeleton />}><Board /></Suspense>;
}

function Board() {
  const data = useDispatchBoard();
  const { t, board, params } = data;
  const hub = params.get("view") === "hub";
  if (!board) return <Workspace title={t(s.today)}><Notice tone="bad" title={t(errorText.not_allowed)} /></Workspace>;
  return <BoardList board={board} data={data} hub={hub} key={board.day + hub} />;
}

type Popup = "filter" | "scan" | { assignment: Parcel[] };

function BoardList({ board, data, hub }: {
  board: DayBoard; data: ReturnType<typeof useDispatchBoard>; hub: boolean;
}) {
  const { t, day, today, params, allowed, lang } = data;
  const options = useParcelOptions();
  const toast = useToast();
  const desktop = useDesktop();
  const [checked, setChecked] = useState<string[]>([]);
  const [popup, setPopup] = useState<Popup>();
  const area = params.get("area"), shop = params.get("shop"), courier = params.get("courier");
  const chip = params.get("chip") ?? "all";
  const hidden = (params.get("hide") ?? "").split(",").filter(Boolean);
  const filterCount = [area, shop, courier].filter(Boolean).length;
  const late = new Set(board.late.map(p => p.id));
  const free = new Set(board.unassigned.map(p => p.id));
  const groups = parcelGroups(board).filter(group => !hub || group.key === "atHub");
  const filtered = groups.map(group => ({ ...group, parcels: group.parcels.filter(p =>
    (!area || p.buyer.areaId === area) && (!shop || p.shopId === shop) && (!courier || driverKey(p.assignee) === courier)),
  }));
  const all = filtered.flatMap(group => group.parcels);
  const shown = filtered.filter(group => !hidden.includes(group.key)).map(group => ({
    ...group, parcels: group.parcels.filter(p => chip === "late" ? late.has(p.id) : chip === "free" ? free.has(p.id) : true),
  })).filter(group => group.parcels.length);
  const selected = shown.flatMap(group => group.parcels).filter(p => checked.includes(p.id));
  const assignable = selected.filter(assignmentTarget);
  const delivery = assignable.filter(p => p.holder.kind === "hub");
  const scans = selected.filter(checkInTarget);
  const title = hub ? s.hub : s.today;
  const side = useBoardSide(board, desktop, data);
  const selectDriver = (id: string) => navigate({ driver: id, panel: null, parcel: null, view: hub ? "hub" : null });
  const areas = () => navigate({ panel: "areas", driver: null, parcel: null, view: hub ? "hub" : null });
  const scan = () => setPopup("scan");
  function assign(parcels: Parcel[]) {
    if (!parcels.length) toast(t(s.selectFirst), "info");
    else setPopup({ assignment: parcels });
  }
  function filter(changes: Record<string, string | null>) {
    setChecked([]);
    navigate(changes);
  }
  function close() { setPopup(undefined); }
  function saved() { close(); setChecked([]); }
  const changeDay = (value: string) => navigate({ day: value, parcel: null });
  const menu = [
    ...(allowed("arriveAtHub") ? [{ key: "scan", title: t(s.arrived), onChoose: scan }] : []),
    { key: "areas", title: t(s.areas), onChoose: areas },
    { key: "drivers", title: t(s.drivers), onChoose: () => selectDriver("all") },
    ...(!desktop || hub ? [
      { key: "prev", title: t(s.prev), onChoose: () => changeDay(shiftDay(day, -1)) },
      { key: "next", title: t(s.next), onChoose: () => changeDay(shiftDay(day, 1)) },
      { key: "today", title: t(s.today), onChoose: () => changeDay(today) },
    ] : []),
  ];
  const primaryDelivery = delivery.length > 0 && delivery.length === selected.length;

  return (
    <Workspace title={!desktop || hub ? day === today ? t(title) : formatDay(day, lang)
      : <DayPicker day={day} onChange={changeDay} />}
      actions={<>
        {(desktop || !selected.length) && <Menu label={t(s.more)} trigger={<Icon name="more" />} items={menu} />}
        {allowed("createParcel") && !selected.length ?
          <Button href="/shop/new" icon={<Icon name="add" />}>{t(s.newParcel)}</Button>
          : !!scans.length && !assignable.length ? <Button onClick={scan}>{t(s.arrived)}</Button>
          : allowed("assignParcels") && <Button onClick={() => assign(assignable)}>
            {t(primaryDelivery ? s.assignDelivery : s.assign)}{assignable.length > 0 && <span aria-hidden>{assignable.length}</span>}
          </Button>}
      </>}
      bar={<>
        <div className="max-[380px]:-ms-3">
          <Chips label={t(s.parcels)} value={chip} onChange={value => filter({ chip: value })}
          options={[
            { value: "all", label: [t(s.all), all.length].join(" ") },
            { value: "late", label: [t(runTiming.late), all.filter(p => late.has(p.id)).length].join(" ") },
            { value: "free", label: [t(s.noDriver), all.filter(p => free.has(p.id)).length].join(" ") },
          ]} />
        </div>
        <div className="ms-auto -me-3 flex items-center lg:me-0 lg:gap-1">
          {desktop ? <Button variant="secondary" onClick={() => setPopup("filter")}>
            {t(s.filter)}{filterCount || null}
          </Button> : <IconButton icon={<Icon name="settings" />} label={t(s.filter)} onClick={() => setPopup("filter")} />}
          {!hub && (desktop || !selected.length) && <Menu label={t(s.display)} trigger={desktop ? t(s.display) : <Icon name="menu" />}
            items={groups.map(group => ({
              key: group.key, title: t(group.title), checked: !hidden.includes(group.key),
              onChoose: () => filter({ hide: (hidden.includes(group.key)
                ? hidden.filter(key => key !== group.key) : [...hidden, group.key]).join(",") }),
            }))} />}
          {!!selected.length && <IconButton label={t(s.close)} icon={<Icon name="close" />} onClick={() => setChecked([])} />}
        </div>
        {!!selected.length && ((!primaryDelivery && !!delivery.length) || (!!scans.length && !!assignable.length)) && <Row gap={1}>
          {delivery.length > 0 && !primaryDelivery &&
            <Button variant="secondary" onClick={() => assign(delivery)}>{t(s.assignDelivery)}</Button>}
          {!!scans.length && !!assignable.length && <Button variant="secondary" onClick={scan}>{t(s.arrived)}</Button>}
        </Row>}
      </>}
      side={side.panel}>
      <GroupedList label={t(title)}
        empty={<EmptyState title={t(all.length || filterCount ? s.noMatches : s.noParcels)}
          action={filterCount || hidden.length || chip !== "all"
            ? <Button variant="secondary" onClick={() => filter({ chip: null, area: null, shop: null, courier: null, hide: null })}>{t(s.reset)}</Button>
            : hub ? <Button variant="secondary" onClick={scan}>{t(s.arrived)}</Button>
            : <Button href="/dispatch" variant="secondary">{t(s.today)}</Button>} />}
        groups={shown.map(group => ({
          key: group.key, title: t(group.title), count: group.parcels.length, icon: <StateIcon shape={group.shape} />,
          startsClosed: group.key === "delivered" && shown.length > 1,
          lines: group.parcels.map(p => {
            const canAssign = allowed("assignParcels") && assignmentTarget(p);
            const canCheck = allowed("arriveAtHub") && checkInTarget(p);
            const line = dispatchLine(p, {
              ...options, late: late.has(p.id), selected: side.selected === p.id,
              onSelect: () => navigate({ parcel: p.id, driver: null, panel: null, view: hub ? "hub" : null }),
              check: canAssign || canCheck ? {
                label: t(s.select, { id: p.id }), checked: checked.includes(p.id),
                onChange: yes => setChecked(ids => yes ? [...ids, p.id] : ids.filter(id => id !== p.id)),
              } : undefined,
            });
            if (desktop && !line.check) line.icon = <span className="ps-[26px]">{line.icon}</span>;
            if (!p.assignee) return {
              ...line, person: undefined, action: canAssign ? <EmptyAssignment parcel={p} onClick={() => assign([p])} /> : undefined,
            };
            return line;
          }),
        }))} />
      {popup === "filter" && <BoardFilter board={board} onClose={close} onApply={filter} />}
      {popup === "scan" && <HubScan ids={scans.map(p => p.id)} onClose={close} onSaved={saved} />}
      {typeof popup === "object" && <Assignment parcels={popup.assignment} onClose={close} onSaved={saved} />}
    </Workspace>
  );
}

function useBoardSide(board: DayBoard, desktop: boolean, { params }: ReturnType<typeof useDispatchBoard>) {
  const { t } = useLang();
  const id = params.get("parcel");
  const driver = params.get("driver");
  const mode = params.get("panel");
  const map = params.get("view") === "map";
  const view = params.get("view") === "hub" ? "hub" : null;
  const close = () => navigate({ panel: "closed", driver: null, parcel: null, view }, true);
  const common = { closeLabel: t(s.close), onClose: close };
  const show = (key: string) => navigate({ driver: key, parcel: null, view, panel: null });
  if (mode === "areas") return { panel: { ...common, title: t(s.areas), children: <Areas board={board} /> } };
  if (driver === "all" || map) return {
    panel: { ...common, title: t(s.drivers), children: <AllDrivers runs={board.runs} onSelect={show} /> },
  };
  const parcels = boardParcels(board);
  const parcel = id ? parcels.find(p => p.id === id) : undefined;
  const key = driver ?? driverKey(parcel?.assignee ?? null);
  const run = key ? board.runs.find(r => driverKey(r.who) === key)
    : !id && desktop && mode !== "closed" ? priorityRun(board.runs) : undefined;
  if (run && (!id || parcel)) {
    const next = run.points.find(point => point.state === "current");
    const selected = parcel ?? board.late.find(p => driverKey(p.assignee) === driverKey(run.who))
      ?? parcels.find(p => next?.parcelIds.includes(p.id) && !p.hold && p.status !== "attempt_failed");
    return { selected: selected?.id, panel: {
      ...common, title: run.who.kind === "driver" ? t(run.who.user.name) : t(s.carrier),
      children: <RunPanel key={driverKey(run.who) + board.day} run={run} board={board} selected={selected}
        onAll={() => show("all")} onSelect={parcel => navigate({ parcel, driver: null, view, panel: null })} />,
    } };
  }
  if (parcel) return { selected: id, panel: { ...common, title: parcel.id,
    children: <ParcelDetails key={parcel.id} parcel={parcel} panel /> } };
  if (id || driver) return { panel: { ...common, title: t(s.today),
    children: <EmptyState title={t(id ? s.missing : s.missingDriver)} /> } };
  return {};
}
