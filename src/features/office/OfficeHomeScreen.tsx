"use client";

import { Money, parcelGroups, parcelLine, useParcelOptions } from "@/components";
import {
  dayBoard, dayOf, overview, parcelsFor, payableParcels, payoutLineFor, payoutsFor, remittancesFor,
  type ParcelStatus, type Text2,
} from "@/domain";
import { parcelStatus } from "@/i18n";
import { Chips, EmptyState, GroupedList, StateIcon, Text, Workspace, type LineGroup, type StateShape } from "@/ui";
import { Icon } from "@/ui/icons";
import { change, Missing, Office, useOffice } from "./common";
import { expiring } from "./helpers";
import { ParcelDetails } from "./ParcelDetails";
import { places, w } from "./strings";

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
    ...["toPickUp", "atHub", "onTheWay", "delivered"].map(key => groups.find(g => g.key === key)!),
    { key: "late", title: w.late, parcels: board.late },
    groups.find(g => g.key === "problems")!,
  ] : [];
  const bar = board && <Chips label={t(w.waitingDaily)} value={filter ?? ""}
    options={flow.map(g => ({ value: g.key, label: <>{t(g.title)} <Text tone="muted">{g.parcels.length}</Text></> }))}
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
  return <Workspace title={t(w.office)} bar={bar}>
    {totals && <div className="grid lg:grid-cols-2">
      <GroupedList label={t(w.parcels)} groups={[{
        key: "status", title: t(w.parcels), count: Object.values(totals.parcelsByStatus).reduce((n, count) => n + count, 0),
        lines: [
          ...(Object.keys(shapes) as ParcelStatus[]).map(status => ({
            key: status, icon: <StateIcon shape={shapes[status]} />, title: t(parcelStatus[status]),
            end: totals.parcelsByStatus[status], onSelect: () => change({ view: "status-" + status }),
          })),
          { key: "hold", title: t(w.held), icon: <Icon name="onHold" />, end: totals.onHold, onSelect: () => change({ view: "hold" }) },
        ],
      }]} />
      <GroupedList label={t(w.money)} groups={[{
        key: "money", title: t(w.money), count: Object.keys(places).length,
        lines: (Object.keys(places) as (keyof typeof places)[]).map(key => ({
          key, icon: <StateIcon shape={key === "shortAgorot" && totals[key] ? "stopped" : key === "paidToShopsAgorot" ? "done" : "empty"} />,
          title: t(places[key]), end: <Money agorot={totals[key]} />, href: "/office/money?place=" + key,
        })),
      }]} />
    </div>}
    <WorkQueue overdue={totals ? totals.overdueShops : undefined} />
  </Workspace>;
}

function WorkQueue({ overdue }: { overdue?: number }) {
  const { t, state, actor, self, users, shops, now, allowed } = useOffice();
  const payouts = payoutsFor(state, actor);
  const handovers = remittancesFor(state, actor);
  const lines: LineGroup["lines"][number][] = [];
  function add(label: Text2, count: number, href: string, shape: StateShape = "empty") {
    lines.push({ key: href, title: t(label), end: count, href, icon: <StateIcon shape={count ? shape : "closed"} /> });
  }
  if (overdue !== undefined) add(w.overdue, overdue, "/office/money?place=overdue", "stopped");
  if (allowed("matchRemittance")) add(w.matchQueue, handovers.filter(r => r.status === "submitted").length, "/office/close?status=submitted");
  if (allowed("resolveShortage")) add(w.shortages, handovers.filter(r => r.status === "short").length, "/office/close?status=short", "stopped");
  if (allowed("preparePayout")) add(w.prepareQueue,
    shops.filter(s => payableParcels(state, actor, s.id).reduce((sum, p) => sum + payoutLineFor(p).netAgorot, 0) > 0).length,
    "/office/settlements?status=ready");
  if (allowed("approvePayout")) add(w.approveQueue, payouts.filter(b => b.status === "prepared" && b.preparedBy !== self.id).length,
    "/office/settlements?status=prepared&review=1");
  if (allowed("confirmPayoutSent")) add(w.sendQueue, payouts.filter(b => b.status === "approved").length, "/office/settlements?status=approved");
  if (allowed("resendInvite")) add(w.expiring, users.filter(u => expiring(u, now)).length, "/office/users?status=expiring");
  return <GroupedList label={t(w.tasks)} groups={lines.length ? [{
    key: "tasks", title: t(w.tasks), lines, count: lines.reduce((sum, line) => sum + Number(line.end), 0),
  }] : []} empty={<EmptyState title={t(w.noTasks)} />} />;
}
