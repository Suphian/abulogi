"use client";

import { Money, parcelGroups, parcelLine, useParcelOptions } from "@/components";
import { dayBoard, dayOf, overview, parcelsFor, type ParcelStatus } from "@/domain";
import { parcelStatus } from "@/i18n";
import { Chips, EmptyState, GroupedList, List, ListRow, StateIcon, Workspace, type StateShape } from "@/ui";
import { Icon } from "@/ui/icons";
import { change, Disclosure, Missing, Office, useOffice } from "./common";
import { ParcelDetails } from "./ParcelDetails";
import { places, w } from "./strings";
import { WorkQueue } from "./WorkQueue";

export function OfficeHomeScreen() {
  return <Office roles={["owner", "admin", "finance", "payout_approver"]}><Home /></Office>;
}

const shapes: Record<ParcelStatus, StateShape> = {
  submitted: "dashed", confirmed: "empty", picked_up: "third", out_for_delivery: "moving",
  delivered: "done", attempt_failed: "stopped", returning: "back", returned: "closed", cancelled: "closed",
};

function Home() {
  const { t, state, actor, params, panel, allowed, now } = useOffice();
  const options = useParcelOptions();
  const admin = allowed("inviteUser");
  const board = admin && dayBoard(state, actor, dayOf(now), now);
  const totals = admin && overview(state, actor, now);
  const filter = params.get("view");
  const id = params.get("parcel");
  const groups = board ? parcelGroups(board) : [];
  const flow = board ? [
    groups.find(g => g.key === "problems")!,
    { key: "late", title: w.late, parcels: board.late },
    ...["finding", "confirmed", "collected", "onTheWay", "delivered"].map(key => groups.find(g => g.key === key)!),
  ] : [];
  const bar = board && <Chips label={t(w.waitingDaily)} value={filter ?? ""}
    options={flow.map(g => ({ value: g.key, label: t(g.title) }))}
    onChange={view => change({ view: filter === view ? null : view, parcel: null })} />;
  if (admin && (filter || id !== null)) {
    const group = flow.find(g => g.key === filter);
    const status = (Object.keys(shapes) as ParcelStatus[]).find(s => "status-" + s === filter);
    const title = group?.title ?? (status ? parcelStatus[status] : filter === "hold" ? w.held : w.parcels);
    const parcels = group?.parcels ?? parcelsFor(state, actor).filter(p =>
      status ? p.status === status : filter === "hold" ? p.hold : !filter);
    const lines = parcels.map(p => ({ key: p.id, ...parcelLine(p, { ...options,
      late: !!board && board.late.some(l => l.id === p.id), selected: id === p.id, onSelect: () => change({ parcel: p.id }),
    }) }));
    return <Workspace title={t(w.office)} back={{ href: "/office", label: t(w.back) }} bar={bar}
      side={id !== null ? panel(id, t(w.parcel), <ParcelDetails id={id} />, () => change({ parcel: null }, true)) : undefined}>
      {filter && !group && !status && filter !== "hold" ? <Missing /> :
        <GroupedList label={t(title)} groups={lines.length ? [{ key: filter ?? "all", title: t(title), count: lines.length, lines }] : []}
          empty={<EmptyState title={t(title)} detail={t(w.empty)} />} />}
    </Workspace>;
  }
  return <Workspace title={t(w.office)}>
    <WorkQueue />
    {totals && <div className="px-4">
      <Disclosure title={t(w.waitingDaily)}>
        <List>
          {flow.map(group => (
            <ListRow key={group.key} title={t(group.title)} trailing={group.parcels.length}
              onClick={() => change({ view: group.key })} />
          ))}
        </List>
      </Disclosure>
      <Disclosure title={t(w.parcels)}>
        <List>
          <ListRow title={t(w.held)} leading={<Icon name="onHold" />} trailing={totals.onHold}
            onClick={() => change({ view: "hold" })} />
          {(Object.keys(shapes) as ParcelStatus[]).map(status => (
            <ListRow key={status} leading={<StateIcon shape={shapes[status]} />} title={t(parcelStatus[status])}
              trailing={totals.parcelsByStatus[status]} onClick={() => change({ view: "status-" + status })} />
          ))}
        </List>
      </Disclosure>
      <Disclosure title={t(w.money)}>
        <List>
          <ListRow title={t(w.overdue)} trailing={totals.overdueShops} href="/office/money?place=overdue" />
          {(Object.keys(places) as (keyof typeof places)[]).map(key => (
            <ListRow key={key} title={t(places[key])} trailing={<Money agorot={totals[key]} />}
              href={"/office/money?place=" + key} />
          ))}
        </List>
      </Disclosure>
    </div>}
  </Workspace>;
}
