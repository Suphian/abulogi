"use client";

import { Suspense } from "react";
import { useParcelOptions } from "@/components";
import { parcelsFor, shopsFor } from "@/domain";
import { Button, Chips, EmptyState, GroupedList, Skeleton, Workspace } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { actions, useParcelAction, visibleActions } from "./ParcelActions";
import { useListPanel } from "./ListPanel";
import { dispatchLine, Failure, navigate, useDispatch } from "./shared";
import { s } from "./strings";

export function PickupsScreen() {
  return <Suspense fallback={<Skeleton />}><Queue /></Suspense>;
}

function Queue() {
  const { t, state, actor, allowed } = useDispatch();
  const { side, interaction, params } = useListPanel();
  const options = useParcelOptions();
  const desktop = useDesktop();
  const { dialog, open, error } = useParcelAction();
  const chip = params.get("chip") ?? "all";
  const queue = parcelsFor(state, actor).filter(p => p.status === "submitted" || (p.status === "confirmed" && p.pickupRequested));
  const shops = shopsFor(state, actor);
  const filters = [
    { value: "all", title: s.all, parcels: queue },
    { value: "submitted", title: s.submitted, parcels: queue.filter(p => p.status === "submitted") },
    { value: "requested", title: s.requested, parcels: queue.filter(p => p.pickupRequested) },
  ];
  const parcels = filters.find(f => f.value === chip)?.parcels ?? queue;
  const groups = shops.flatMap(shop => {
    const lines = parcels.filter(p => p.shopId === shop.id).map(p => {
      const action = p.status === "submitted" ? "confirmParcel" : "assignParcels";
      const line = dispatchLine(p, {
        ...options, ...interaction(p.id),
        action: !p.hold && visibleActions(p, allowed, false).includes(action)
          ? <Button variant="secondary" onClick={() => open(p, action)}>{t(actions[action])}</Button> : undefined,
      });
      return {
        ...line, note: p.pickupRequested ? <>{t(s.requested)} · {line.note}</> : line.note,
        end: !desktop && line.action ? undefined : line.end,
        endNote: !desktop && line.action ? undefined : line.endNote,
      };
    });
    return lines.length ? [{ key: shop.id, title: t(shop.name), count: lines.length, lines }] : [];
  });
  return (
    <Workspace title={t(s.pickups)} side={side} bar={
      <Chips label={t(s.pickups)} value={chip} onChange={chip => navigate({ chip, parcel: null })}
        options={filters.map(f => ({ value: f.value, label: [t(f.title), f.parcels.length].join(" ") }))} />
    }>
      <Failure error={error} />
      <GroupedList label={t(s.pickups)} groups={groups} empty={<EmptyState title={t(s.emptyPickups)}
        action={<Button variant="secondary" href="/dispatch">{t(s.today)}</Button>} />} />
      {dialog}
    </Workspace>
  );
}
