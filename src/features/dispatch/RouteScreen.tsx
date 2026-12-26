"use client";

import { useRouter } from "next/navigation";
import { Suspense, useState, useSyncExternalStore } from "react";
import { parcelGroups, useParcelOptions } from "@/components";
import { type DayBoard, type Parcel } from "@/domain";
import { errorText, formatDay, runTiming, useLang } from "@/i18n";
import {
  Button, Chips, EmptyState, GroupedList, IconButton, Menu, Notice, Row, Skeleton, StateIcon, Text, Workspace, useToast,
} from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { Assignment, HubScan } from "./Assignment";
import { Areas, BoardFilter, EmptyAssignment, clearFilters } from "./BoardTools";
import { ParcelDetails } from "./ParcelScreen";
import { PlanPanel } from "./PlanPanel";
import { AllDrivers, RunPanel } from "./RunPanel";
import { assignmentTarget, boardParcels, checkInTarget, driverKey, priorityRun, shiftDay } from "./model";
import { DayPicker, dispatchLine, navigate, useDispatchBoard } from "./shared";
import { s } from "./strings";

export function RouteScreen() {
  return <Suspense fallback={<Skeleton />}><Board /></Suspense>;
}

function Board() {
  const data = useDispatchBoard();
  const { t, board } = data;
  if (!board) return <Workspace title={t(s.today)}><Notice tone="bad" title={t(errorText.not_allowed)} /></Workspace>;
  return <BoardList board={board} data={data} key={board.day} />;
}

type Popup = "filter" | "scan" | { assignment: Parcel[] };

// Smaller laptops can open any panel, but start with room for all the columns.
const roomForRun = "(min-width: 75rem)";
function watchWidth(update: () => void) {
  const media = window.matchMedia(roomForRun);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

function BoardList({ board, data }: {
  board: DayBoard; data: ReturnType<typeof useDispatchBoard>;
}) {
  const { t, day, today, params, allowed, lang } = data;
  const options = useParcelOptions();
  const router = useRouter();
  const desktop = useDesktop();
  const wide = useSyncExternalStore(watchWidth, () => window.matchMedia(roomForRun).matches, () => true);
  const [checked, setChecked] = useState<string[]>([]);
  const [popup, setPopup] = useState<Popup>();
  const area = params.get("area"), shop = params.get("shop"), courier = params.get("courier");
  const chip = params.get("view") === "hub" ? "hub" : params.get("chip") ?? "all";
  const hidden = (params.get("hide") ?? "").split(",").filter(Boolean);
  const filterCount = [area, shop, courier, hidden.length].filter(Boolean).length;
  const side = useBoardSide(board, wide && chip === "all" && !filterCount, data);
  const compact = desktop && !!side.panel && !wide;
  const late = new Set(board.late.map(p => p.id));
  const free = new Set(board.unassigned.map(p => p.id));
  const groups = parcelGroups(board).filter(group => !hidden.includes(group.key))
    .map(group => ({ ...group, parcels: group.parcels.filter(p => (!area || p.buyer.areaId === area)
      && (!shop || p.shopId === shop) && (!courier || driverKey(p.assignee) === courier)) }));
  const filters = [
    { value: "all", title: s.all, match: () => true },
    { value: "pickups", title: s.pickups, match: (_p: Parcel, key: string) => key === "toCheck" || key === "toPickUp" },
    { value: "hub", title: s.hub, match: (_p: Parcel, key: string) => key === "atHub" },
    { value: "late", title: runTiming.late, match: (p: Parcel) => late.has(p.id) },
    { value: "free", title: s.noDriver, match: (p: Parcel) => free.has(p.id) },
  ];
  const match = filters.find(f => f.value === chip)?.match ?? filters[0].match;
  const shown = groups.map(group => ({
    ...group, parcels: group.parcels.filter(p => match(p, group.key)),
  })).filter(group => group.parcels.length);
  const choices = filters.map(({ value, title, match }) => {
    const count = groups.reduce((total, g) => total + g.parcels.filter(p => match(p, g.key)).length, 0);
    return { value, label: [t(title), count].join(" ") };
  });
  const quickFilters = (desktop && !compact) || chip === "late" || chip === "free" ? choices
    : choices.filter(({ value }) => value !== "late" && value !== "free");
  const selected = shown.flatMap(group => group.parcels).filter(p => checked.includes(p.id));
  const assignable = selected.filter(assignmentTarget);
  const delivery = assignable.filter(p => p.holder.kind === "hub");
  const scans = selected.filter(checkInTarget);
  const view = chip === "hub" ? "hub" : null;
  const planning = params.get("panel") === "plan" && allowed("applyPlan");
  const selectDriver = () => navigate({ driver: "all", panel: null, parcel: null, view });
  const areas = () => navigate({ panel: "areas", driver: null, parcel: null, view });
  const scan = () => setPopup("scan");
  const assign = (parcels: Parcel[]) => setPopup({ assignment: parcels });
  function filter(changes: Record<string, string | null>) {
    setChecked([]);
    const chip = changes.chip;
    navigate({ ...changes, view: chip === "hub" ? "hub" : null, chip: chip === "hub" || chip === "all" ? null : chip,
      driver: null, parcel: null, panel: null });
  }
  function close() { setPopup(undefined); }
  function saved() { close(); setChecked([]); }
  const changeDay = (value: string) => navigate({ day: value, parcel: null });
  const menu = [
    ...(allowed("arriveAtHub") ? [{ key: "scan", title: t(s.arrived), onChoose: scan }] : []),
    { key: "queue", title: t(s.pickupQueue), onChoose: () => router.push("/dispatch/pickups") },
    { key: "areas", title: t(s.areas), onChoose: areas },
    { key: "drivers", title: t(s.drivers), onChoose: selectDriver },
    ...(allowed("createParcel") ? [{ key: "new", title: t(s.newParcel), onChoose: () => router.push("/shop/new") }] : []),
    ...(!desktop ? [
      { key: "prev", title: t(s.prev), onChoose: () => changeDay(shiftDay(day, -1)) },
      { key: "next", title: t(s.next), onChoose: () => changeDay(shiftDay(day, 1)) },
      ...(day !== today ? [{ key: "today", title: t(s.today), onChoose: () => changeDay(today) }] : []),
    ] : []),
  ];
  const primaryDelivery = delivery.length > 0 && delivery.length === selected.length;

  return (
    <Workspace title={!desktop ? day === today ? t(s.today) : formatDay(day, lang)
      : <DayPicker day={day} onChange={changeDay} />}
      actions={<>
        {(desktop || !selected.length) && <Menu label={t(s.moreActions)} trigger={<Icon name="more" />} items={menu} />}
        {!selected.length ? allowed("applyPlan") &&
          <Button disabled={planning} variant={planning ? "secondary" : "primary"} icon={<Icon name="route" />}
            onClick={() => navigate({ panel: "plan" })}>{t(s.planDay)}</Button>
          : !!scans.length && !assignable.length ? <Button onClick={scan}>{t(s.arrived)}</Button>
          : allowed("assignParcels") && <Button onClick={() => assign(assignable)}>
            {t(primaryDelivery ? s.assignDelivery : s.assign)}{assignable.length > 0 && <span aria-hidden>{assignable.length}</span>}
          </Button>}
      </>}
      bar={!selected.length ? <div className="flex w-full items-start justify-between gap-2">
        <Chips label={t(s.parcels)} value={chip} onChange={value => filter({ chip: value })} options={quickFilters} />
        <div className="-me-3 shrink-0 lg:me-0">
          {desktop ? <Button variant="secondary" onClick={() => setPopup("filter")}>
            {t(s.filter)}{filterCount || null}
          </Button> : <Button variant="quiet" icon={<Icon name="settings" />} aria-label={t(s.filter)}
            onClick={() => setPopup("filter")}>{filterCount || null}</Button>}
        </div>
      </div> : <Row gap={1} className="w-full">
          <Text strong>{t(s.selected)} {selected.length}</Text>
          {delivery.length > 0 && !primaryDelivery &&
            <Button variant="secondary" onClick={() => assign(delivery)}>{t(s.assignDelivery)}</Button>}
          {!!scans.length && !!assignable.length && <Button variant="secondary" onClick={scan}>{t(s.arrived)}</Button>}
          <IconButton className="ms-auto" label={t(s.clearSelection)} icon={<Icon name="close" />} onClick={() => setChecked([])} />
        </Row>}
      side={side.panel}>
      <GroupedList label={t(s.today)}
        empty={<EmptyState title={t(filterCount || chip !== "all" ? s.noMatches : s.noParcels)}
          action={filterCount || chip !== "all"
            ? <Button variant="secondary" onClick={() => filter(clearFilters)}>{t(s.reset)}</Button>
            : <Button href="/dispatch" variant="secondary">{t(s.today)}</Button>} />}
        groups={shown.map(group => ({
          key: group.key, title: t(group.title), count: group.parcels.length, icon: <StateIcon shape={group.shape} />,
          startsClosed: group.key === "delivered" && shown.length > 1,
          lines: group.parcels.map(p => {
            const canAssign = allowed("assignParcels") && assignmentTarget(p);
            const canCheck = allowed("arriveAtHub") && checkInTarget(p);
            const line = dispatchLine(p, {
              ...options, late: late.has(p.id), selected: side.selected === p.id,
              onSelect: () => navigate({ parcel: p.id, driver: null, panel: null, view }),
              check: canAssign || canCheck ? {
                label: t(s.select, { id: p.id }), checked: checked.includes(p.id),
                onChange: yes => {
                  if (planning) navigate({ panel: null }, true);
                  setChecked(ids => yes ? [...ids, p.id] : ids.filter(id => id !== p.id));
                },
              } : undefined,
            });
            if (compact) line.end = undefined;
            if (!desktop && (group.key === "toPickUp" || group.key === "atHub" || group.key === "toCheck")) {
              const name = group.key === "toCheck" ? options.shops?.find(shop => shop.id === p.shopId)?.name ?? s.shop
                : !p.assignee ? s.noDriver
                : p.assignee.kind === "carrier" ? s.carrier
                : options.drivers?.find(driver => driver.id === driverKey(p.assignee))?.name ?? s.driver;
              line.note = <>{late.has(p.id) && <Text tone="warn">{t(runTiming.late)} · </Text>}{t(name)}</>;
            }
            if (desktop && !line.check) line.icon = <span className="ps-[26px]">{line.icon}</span>;
            // Reserve the same column as a driver's avatar, even before assignment.
            if (!p.assignee) return {
              ...line, person: !canAssign ? <span aria-hidden className="w-5" /> : undefined,
              action: canAssign ? <span className="flex justify-center lg:w-5">
                <EmptyAssignment parcel={p} onClick={() => assign([p])} />
              </span> : undefined,
            };
            return line;
          }),
        }))} />
      {popup === "filter" && <BoardFilter board={board} chip={chip} options={choices} onClose={close} onApply={filter} />}
      {popup === "scan" && <HubScan ids={scans.map(p => p.id)} onClose={close} onSaved={saved} />}
      {typeof popup === "object" && <Assignment parcels={popup.assignment} onClose={close} onSaved={saved} />}
    </Workspace>
  );
}

function useBoardSide(board: DayBoard, showPriority: boolean, { params, allowed }: ReturnType<typeof useDispatchBoard>) {
  const { t } = useLang();
  const toast = useToast();
  const id = params.get("parcel");
  const driver = params.get("driver");
  const mode = params.get("panel");
  const map = params.get("view") === "map";
  const view = params.get("view") === "hub" ? "hub" : null;
  const close = () => navigate({ panel: "closed", driver: null, parcel: null, view }, true);
  const common = { closeLabel: t(s.close), onClose: close };
  const show = (key: string) => navigate({ driver: key, parcel: null, view, panel: null });
  if (mode === "plan" && allowed("applyPlan")) {
    const cancel = () => navigate({ panel: null }, true);
    const applied = () => {
      toast(t(s.planApplied), "good");
      cancel();
    };
    return { panel: { ...common, title: t(s.planDay), onClose: cancel,
      children: <PlanPanel day={board.day} onCancel={cancel} onApplied={applied} />,
    } };
  }
  if (mode === "areas") return { panel: { ...common, title: t(s.areas), children: <Areas board={board} /> } };
  if (driver === "all" || map) return {
    panel: { ...common, title: t(s.drivers), children: <AllDrivers runs={board.runs} onSelect={show} /> },
  };
  const parcels = boardParcels(board);
  const parcel = id ? parcels.find(p => p.id === id) : undefined;
  const key = driver ?? driverKey(parcel?.assignee ?? null);
  const run = key ? board.runs.find(r => driverKey(r.who) === key)
    : !id && showPriority && mode !== "closed" ? priorityRun(board.runs) : undefined;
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
