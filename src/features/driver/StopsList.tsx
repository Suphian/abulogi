"use client";

import { useState } from "react";
import { FragileNote, Money, parcelLine, useParcelOptions } from "@/components";
import type { Parcel } from "@/domain";
import { placeTitle } from "@/domain/pickups";
import { useLang } from "@/i18n";
import { Button, EmptyState, GroupedList, IconButton, Ltr, Row, StateIcon, type LineGroup, type StateShape } from "@/ui";
import { Icon } from "@/ui/icons";
import { useNewMessages } from "../contact/useNewMessages";
import { usePermission, type DriverDay } from "./driver";
import { Move } from "./Move";
import { NextStop } from "./NextStop";
import { moment } from "./online/strings";
import { nextVisit, outstanding, startable } from "./route";
import { words } from "./strings";

interface Props {
  day: DriverDay;
  selected: string | null;
  parcelsView: boolean;
  map: boolean;
  open: (id: string) => void;
}

export function StopsList({ day, selected, parcelsView, map, open }: Props) {
  const { sections } = day;
  const { t, say } = useLang();
  const options = useParcelOptions();
  const allowed = usePermission();
  const messages = useNewMessages();
  const [choice, setChoice] = useState<{ key: string; ids: string[] }>({ key: "", ids: [] });
  const groups: LineGroup[] = [];
  const visit = nextVisit(sections);
  let number = 0;
  let selecting = false;

  function group(key: string, title: string, shape: StateShape, parcels: Parcel[]) {
    if (!parcels.length) return;
    const pickup = key.startsWith("shop-");
    const route = pickup || key.startsWith("stops-");
    const action = pickup ? "markPickedUp" : "startDelivery";
    const eligible = allowed(action) && route ? parcels.filter(p => pickup || startable(p)) : [];
    const checked = key === choice.key ? eligible.filter(p => choice.ids.includes(p.id)) : [];
    if (checked.length) selecting = true;
    if (pickup) number++;
    groups.push({
      key, title: checked.length ? t(words.selected) : title,
      count: checked.length || parcels.length, icon: <StateIcon shape={shape} />,
      startsClosed: key === "done" || key === "other",
      action: checked.length ? (
        <Row gap={1}>
          <IconButton label={t(words.clear)} icon={<Icon name="close" />} onClick={() => setChoice({ key, ids: [] })} />
          <Move action={action} compact parcels={checked} secondary={!!selected}
            onDone={() => setChoice({ key, ids: [] })} />
        </Row>
      ) : eligible.length > 0 && (
        <Button variant="quiet" onClick={() => setChoice({ key, ids: eligible.map(p => p.id) })}>
          {t(words.selectAll)}
        </Button>
      ),
      lines: parcels.map(parcel => {
        if (route && !pickup) number++;
        const { buyer, id } = parcel;
        const line = parcelLine(parcel, {
          ...options, selected: selected === id, onSelect: () => open(id),
          check: eligible.includes(parcel) ? {
            checked: checked.includes(parcel), label: t(words.select, { id }),
            onChange: value => setChoice({ key, ids: value
              ? [...checked.map(p => p.id), id] : checked.filter(p => p !== parcel).map(p => p.id) }),
          } : undefined,
        });
        const reference = pickup || parcelsView;
        const paid = parcel.status === "delivered" && !outstanding(parcel);
        const pay = day.earnings.byParcel.get(id);
        return {
          ...line, key: id, person: undefined,
          title: <>{route && <span className="me-1"><Ltr>{t(words.number, { n: number })}</Ltr></span>}
            {reference && <span className="me-2 lg:hidden"><Ltr>{id}</Ltr></span>}
            {buyer.name ? <bdi>{say(buyer.name)}</bdi> : line.title}</>,
          note: <>{parcel.fragile && <FragileNote />}{parcel.status === "returning" ? t(words.returns) : buyer.landmark
            ? <><span className="me-1 lg:hidden">{t(buyer.locality)}</span><bdi>{say(buyer.landmark)}</bdi></>
            : line.note}</>,
          meta: line.meta?.map(column => ({ ...column, phone: !buyer.landmark })),
          end: paid ? t(words.paid) : line.end,
          endNote: pay !== undefined && <>{t(words.earn)} <Money agorot={pay} /></>,
          action: messages.mark(id),
        };
      }),
    });
  }

  for (const visit of sections.route) {
    const { parcels } = visit;
    if ("shop" in visit) group("shop-" + parcels[0].id, t(placeTitle(visit.shop, visit.place)), "empty", parcels);
    else group("stops-" + parcels[0].id, t(words.stops),
      parcels.some(p => p.status === "out_for_delivery") ? "moving" : "third", parcels);
  }
  group("holds", t(words.onHold), "stopped", sections.holds);
  // Work accepted ahead of time, by when to pick it up.
  const later = sections.other.filter(p => p.status === "confirmed");
  const start = (p: Parcel) => p.pickupAt ?? p.window?.day ?? p.createdAt;
  for (const at of new Set(later.map(start).sort())) {
    group("later-" + at, moment(at, options.now, options.lang), "empty", later.filter(p => start(p) === at));
  }
  group("done", t(words.done), "done", sections.done);
  if (parcelsView) group("other", t(words.other), "closed", sections.other.filter(p => !later.includes(p)));

  return (
    <>
      {!parcelsView && visit && <NextStop day={day} map={map} secondary={!!selected} selecting={selecting} />}
      {!visit && !parcelsView && <EmptyState title={t(sections.holds.length ? words.waiting : words.empty)}
        action={<Button href="/driver/shift" variant="secondary">{t(words.shift)}</Button>} />}
      <GroupedList label={t(parcelsView ? words.parcels : words.stops)} groups={groups}
        empty={parcelsView && <EmptyState title={t(words.noParcels)} />} />
      {messages.sheet}
    </>
  );
}
