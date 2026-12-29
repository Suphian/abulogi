"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, useSyncExternalStore } from "react";
import { parcelGroups, useParcelOptions } from "@/components";
import { exceptionsFor, parcelFor, type DayBoard, type DayPlace, type Parcel } from "@/domain";
import { errorText, formatDay, runTiming, useLang } from "@/i18n";
import {
  Button, Chips, EmptyState, GroupedList, IconButton, Menu, Notice, Row, Skeleton, StateIcon, Text, Workspace,
  useToast,
} from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { Assignment } from "./Assignment";
import { Areas, BoardFilter, EmptyAssignment, clearFilters } from "./BoardTools";
import { BriefingBar } from "./briefing/BriefingBar";
import { DayMap, useDayPlaces } from "./DayMap";
import { ParcelPanel } from "./ParcelPanel";
import { PlanPanel } from "./PlanPanel";
import { DriversPanel, PlacePanel, RunPanel } from "./RunPanel";
import { assignmentTarget, boardParcels, driverKey, shiftDay } from "./model";
import { visibleActions } from "./ParcelActions";
import { mainAction } from "./panel";
import { DayPicker, dispatchLine, navigate, useDispatchBoard } from "./shared";
import { s } from "./strings";
import { ViewSwitch } from "./week/ViewSwitch";
import { WeekScreen } from "./week/WeekScreen";

export function RouteScreen() {
  return <Suspense fallback={<Skeleton />}><Today /></Suspense>;
}

function Today() {
  return useSearchParams().get("view") === "week" ? <WeekScreen /> : <Board />;
}

function Board() {
  const data = useDispatchBoard();
  const { t, board } = data;
  if (!board) return <Workspace title={t(s.today)}><Notice tone="bad" title={t(errorText.not_allowed)} /></Workspace>;
  return <BoardList board={board} data={data} key={board.day} />;
}

type Popup = "filter" | { assignment: Parcel[] };

// Smaller laptops can open any panel, but start with room for all the columns.
const roomForRun = "(min-width: 75rem)";
const nothingChosen = { parcel: null, driver: null, place: null, panel: null };

function viewParams(map: boolean, chip: string | null | undefined) {
  return { view: map ? "map" : null, chip: !chip || chip === "all" ? null : chip };
}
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
  const [selecting, setSelecting] = useState(false);
  const [popup, setPopup] = useState<Popup>();
  const area = params.get("area"), shop = params.get("shop"), courier = params.get("courier");
  const map = params.get("view") === "map";
  const hidden = (params.get("hide") ?? "").split(",").filter(Boolean);
  const filterCount = [area, shop, courier, hidden.length].filter(Boolean).length;
  const late = new Set(board.late.map(p => p.id));
  const free = new Set(board.unassigned.map(p => p.id));
  const groups = parcelGroups(board).filter(group => !hidden.includes(group.key))
    .map(group => ({ ...group, parcels: group.parcels.filter(p => (!area || p.buyer.areaId === area)
      && (!shop || p.shopId === shop) && (!courier || driverKey(p.assignee) === courier)) }));
  const filters = [
    { value: "all", title: s.all, match: () => true },
    { value: "pickups", title: s.pickups, match: (_p: Parcel, key: string) => key === "finding" || key === "confirmed" },
    { value: "late", title: runTiming.late, match: (p: Parcel) => late.has(p.id) },
    { value: "free", title: s.noDriver, match: (p: Parcel) => free.has(p.id) },
  ];
  const { value: chip, match } = filters.find(f => f.value === params.get("chip")) ?? filters[0];
  const shown = groups.map(group => ({
    ...group, parcels: group.parcels.filter(p => match(p, group.key)),
  })).filter(group => group.parcels.length);
  const choices = filters.map(({ value, title, match }) => {
    const count = groups.reduce((total, g) => total + g.parcels.filter(p => match(p, g.key)).length, 0);
    return { value, label: [t(title), count].join(" ") };
  });
  const listed = shown.flatMap(group => group.parcels);
  const places = useDayPlaces(listed);
  const side = useBoardSide(board, places, wide, data);
  const compact = desktop && !!side.panel && !wide;
  const quickFilters = !compact || chip === "late" || chip === "free" ? choices
    : choices.filter(({ value }) => value !== "late" && value !== "free");
  const selected = map ? [] : listed.filter(p => checked.includes(p.id) && assignmentTarget(p));
  const planning = params.get("panel") === "plan" && allowed("applyPlan");
  const selectDriver = () => navigate({ ...nothingChosen, driver: "all" });
  const areas = () => navigate({ ...nothingChosen, panel: "areas" });
  const choose = (changes: Record<string, string | null>) => navigate({ ...nothingChosen, ...changes });
  const assign = (parcels: Parcel[]) => setPopup({ assignment: parcels });
  function filter(changes: Record<string, string | null>) {
    setChecked([]);
    navigate({ ...changes, ...viewParams(map, changes.chip), ...nothingChosen });
  }
  function close() { setPopup(undefined); }
  function saved() { close(); setChecked([]); setSelecting(false); }
  const changeDay = (value: string) => navigate({ day: value, parcel: null });
  const menu = [
    ...(!desktop && !map && !selecting && allowed("assignParcels") && listed.some(assignmentTarget)
      ? [{ key: "select", title: t(s.selectParcels), onChoose: () => setSelecting(true) }] : []),
    { key: "areas", title: t(s.areas), onChoose: areas },
    { key: "drivers", title: t(s.drivers), onChoose: selectDriver },
    ...(allowed("createParcel") ? [{ key: "new", title: t(s.newParcel), onChoose: () => router.push("/shop/new") }] : []),
    ...(!desktop ? [
      { key: "prev", title: t(s.prev), onChoose: () => changeDay(shiftDay(day, -1)) },
      { key: "next", title: t(s.next), onChoose: () => changeDay(shiftDay(day, 1)) },
      ...(day !== today ? [{ key: "today", title: t(s.today), onChoose: () => changeDay(today) }] : []),
    ] : []),
  ];
  const switcher = <ViewSwitch value={map ? "map" : "list"} compact={!desktop || compact}
    onChange={value => value === "week"
      ? choose({ ...clearFilters, view: "week", week: day === today ? null : day, day: null })
      : navigate(viewParams(value === "map", chip))} />;

  return (
    <Workspace width={map ? "fill" : "full"} title={!desktop ? day === today ? t(s.today) : formatDay(day, lang)
      : <DayPicker day={day} onChange={changeDay} />}
      actions={<>
        {desktop && !compact && switcher}
        {(desktop || !selected.length) && <Menu label={t(s.moreActions)} trigger={<Icon name="more" />} items={menu} />}
        {!selected.length ? allowed("applyPlan") &&
          <Button disabled={planning} variant={planning || side.acting ? "secondary" : "primary"} icon={<Icon name="route" />}
            onClick={() => navigate({ panel: "plan" })}>{t(s.planDay)}</Button>
          : allowed("assignParcels") && <Button onClick={() => assign(selected)}>
            {t(s.assign)}{selected.length > 0 && <span aria-hidden>{selected.length}</span>}
          </Button>}
      </>}
      bar={!selected.length && (desktop || !selecting || map) ? !desktop ? (
        <Row gap={1} className="w-full justify-between">
          {switcher}
          <Row gap={1}>
            {day === today && <BriefingBar compact />}
            <Button variant="quiet" icon={<Icon name="settings" />} aria-label={t(s.filter)}
              onClick={() => setPopup("filter")}>{filterCount + Number(chip !== "all") || null}</Button>
          </Row>
        </Row>
      ) : <>
        {compact && <div className="flex w-full justify-center">{switcher}</div>}
        <div className="flex w-full items-start justify-between gap-2">
          <Chips label={t(s.parcels)} value={chip} onChange={value => filter({ chip: value })} options={quickFilters} />
          <div className="shrink-0">
            <Button variant="secondary" onClick={() => setPopup("filter")}>
              {t(s.filter)}{filterCount || null}
            </Button>
          </div>
        </div>
        {day === today && <BriefingBar />}
      </> : <Row gap={1} className="w-full">
          <Text strong>{t(s.selected)} {selected.length}</Text>
          <IconButton className="ms-auto" label={t(s.clearSelection)} icon={<Icon name="close" />}
            onClick={() => { setChecked([]); setSelecting(false); }} />
        </Row>}
      side={side.panel}>
      {map ? (places.length || board.runs.some(run => run.position) ? (
        <DayMap board={board} places={places} chosen={side.chosen}
          runs={courier ? board.runs.filter(run => driverKey(run.who) === courier) : board.runs}
          steady={[board.day, chip, area, shop, courier, hidden].join("|")}
          onDriver={key => choose({ driver: key })}
          onPlace={place => choose(place.parcels.length === 1 ? { parcel: place.parcels[0].id } : { place: place.key })} />
      ) : (
        <EmptyState title={t(s.noMatches)}
          action={<Button variant="secondary" onClick={() => filter(clearFilters)}>{t(s.reset)}</Button>} />
      )) : <GroupedList label={t(s.today)}
        empty={<EmptyState title={t(filterCount || chip !== "all" ? s.noMatches : s.noParcels)}
          action={filterCount || chip !== "all"
            ? <Button variant="secondary" onClick={() => filter(clearFilters)}>{t(s.reset)}</Button>
            : <Button href="/dispatch" variant="secondary">{t(s.today)}</Button>} />}
        groups={shown.map(group => ({
          key: group.key, title: t(group.title), count: group.parcels.length, icon: <StateIcon shape={group.shape} />,
          startsClosed: group.key === "delivered" && shown.length > 1,
          lines: group.parcels.map(p => {
            const canAssign = allowed("assignParcels") && assignmentTarget(p);
            const line = dispatchLine(p, {
              ...options, late: late.has(p.id), selected: side.selected === p.id,
              onSelect: () => choose({ parcel: p.id }),
              check: canAssign && (desktop || selecting) ? {
                label: t(s.select, { id: p.id }), checked: checked.includes(p.id),
                onChange: yes => {
                  if (planning) navigate({ panel: null }, true);
                  setChecked(ids => yes ? [...ids, p.id] : ids.filter(id => id !== p.id));
                },
              } : undefined,
            });
            if (compact) line.end = undefined;
            if (!desktop) line.icon = undefined;
            if (!desktop && (group.key === "confirmed" || group.key === "finding")) {
              const shop = group.key === "finding";
              const name = shop ? options.shops?.find(item => item.id === p.shopId)?.name
                : options.drivers?.find(driver => driver.id === driverKey(p.assignee))?.name;
              const role = shop ? s.shop : !p.assignee ? s.noDriver : p.assignee.kind === "carrier" ? s.carrier : s.driver;
              line.note = <>{late.has(p.id) && <Text tone="warn">{t(runTiming.late)} · </Text>}
                {t(role)}{name && <> <bdi>{t(name)}</bdi></>}</>;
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
        }))} />}
      {popup === "filter" && <BoardFilter board={board} chip={chip} options={choices} onClose={close} onApply={filter} />}
      {typeof popup === "object" && <Assignment parcels={popup.assignment} onClose={close} onSaved={saved} />}
    </Workspace>
  );
}

/** What the panel beside the list or the map shows. The address decides, so
 * a change made in another tab never closes it. */
function useBoardSide(board: DayBoard, places: readonly DayPlace[], wide: boolean,
  { params, allowed, state, actor, now }: ReturnType<typeof useDispatchBoard>) {
  const { t } = useLang();
  const toast = useToast();
  const id = params.get("parcel");
  const driver = params.get("driver");
  const placeKey = params.get("place");
  const spot = placeKey?.startsWith("shop:") || placeKey?.startsWith("town:") ? placeKey : null;
  const mode = params.get("panel");
  const chosen = { parcel: id, driver, place: spot };
  const close = () => navigate({ ...nothingChosen, panel: "closed" }, true);
  const common = { closeLabel: t(s.close), onClose: close };
  const show = (key: string) => navigate({ ...nothingChosen, driver: key });
  const open = (parcel: string) => navigate({ ...nothingChosen, parcel });
  const drivers = { ...common, title: t(s.team), children: <DriversPanel runs={board.runs} onSelect={show} /> };
  if (mode === "plan" && allowed("applyPlan")) {
    const cancel = () => navigate({ panel: null }, true);
    const applied = () => {
      toast(t(s.planApplied), "good");
      cancel();
    };
    return { chosen, panel: { ...common, title: t(s.planDay), onClose: cancel,
      children: <PlanPanel day={board.day} onCancel={cancel} onApplied={applied} />,
    } };
  }
  if (mode === "areas") return { chosen, panel: { ...common, title: t(s.areas), children: <Areas board={board} /> } };
  if (id) {
    // A parcel that has just left the board stays open until someone closes it.
    const parcel = boardParcels(board).find(p => p.id === id) ?? parcelFor(state, actor, id);
    if (!parcel) return { chosen, panel: { ...common, title: t(s.today), children: <EmptyState title={t(s.missing)} /> } };
    const paused = !!state.areas.find(a => a.id === parcel.buyer.areaId)?.paused;
    const acting = !!mainAction(parcel, exceptionsFor(state, actor, now), visibleActions(parcel, allowed, paused),
      allowed("resolveIssue")) || (paused && parcel.hold?.reason === "area_paused");
    return { chosen, selected: id, acting, panel: { ...common, title: t(s.parcel) + " " + parcel.id, inlineTitle: true,
      children: <ParcelPanel key={parcel.id} parcel={parcel} onDriver={show} /> } };
  }
  if (driver === "all") return { chosen, panel: drivers };
  if (driver) {
    const run = board.runs.find(r => driverKey(r.who) === driver);
    return { chosen, panel: run ? {
      ...common, title: run.who.kind === "driver" ? t(run.who.user.name) : t(state.settings.carrierName),
      children: <RunPanel key={driver + board.day} run={run} board={board} onAll={() => show("all")} onSelect={open} />,
    } : { ...common, title: t(s.today), children: <EmptyState title={t(s.missingDriver)} /> } };
  }
  if (spot) {
    const place = places.find(p => p.key === spot);
    return { chosen, panel: place?.parcels.length ? {
      ...common, title: t(place.name), children: <PlacePanel place={place} board={board} onSelect={open} />,
    } : { ...common, title: t(s.today), children: <EmptyState title={t(s.nothingHere)} /> } };
  }
  return { chosen, panel: wide && mode !== "closed" ? drivers : undefined };
}
