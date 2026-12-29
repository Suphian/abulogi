"use client";

import { useState } from "react";
import { FragileNote, Money, parcelLine, useParcelOptions } from "@/components";
import { useAppState } from "@/data";
import { pickupOf, type Parcel } from "@/domain";
import { placeTitle } from "@/domain/pickups";
import { holdReason, parcelStatus, useLang } from "@/i18n";
import { Button, EmptyState, GroupedList, IconButton, Ltr, Row, StateIcon, Text, type LineGroup, type StateShape } from "@/ui";
import { Icon } from "@/ui/icons";
import { useNewMessages } from "../contact/useNewMessages";
import { usePermission, type DriverDay } from "./driver";
import { Move } from "./Move";
import { NextStop } from "./NextStop";
import { moment } from "./online/strings";
import { nextVisit, outstanding, startable } from "./route";
import { selectionWords } from "./selectionWords";
import { visit as visitLabel, words } from "./strings";

interface Props {
  day: DriverDay;
  parcelsView: boolean;
  map: boolean;
  open: (id: string) => void;
}

/** Keep selection local to one driver and one view. */
export function StopsList(props: Props) {
  return <Stops key={props.day.driverId + "/" + props.parcelsView} {...props} />;
}

function Stops({ day, parcelsView, map, open }: Props) {
  const state = useAppState();
  const { sections } = day;
  const { t, say } = useLang();
  const options = useParcelOptions();
  const allowed = usePermission();
  const messages = useNewMessages();
  const [choice, setChoice] = useState<{ key: string; ids: string[] } | null>(null);
  const selecting = parcelsView || choice !== null;
  const groups: LineGroup[] = [];
  const visit = nextVisit(sections);
  let canSelect = false;

  function jobNote(parcel: Parcel) {
    const { status, hold, buyer } = parcel;
    const place = ["confirmed", "returning", "returned"].includes(status) ? pickupOf(state, parcel) : null;
    const location = place ? place.locality ?? place.name : buyer.locality;
    const label = hold ? holdReason[hold.reason] : status === "confirmed" ? visitLabel.shop
      : status === "returning" ? visitLabel.return : parcelStatus[status];
    return <>{t(label)} · <bdi>{t(location)}</bdi></>;
  }

  function group(key: string, title: string, shape: StateShape, parcels: Parcel[]) {
    if (!parcels.length) return;
    const pickup = key.startsWith("shop-");
    const route = pickup || key.startsWith("stops-");
    const action = pickup ? "markPickedUp" : "startDelivery";
    const eligible = allowed(action) && route ? parcels.filter(p => pickup || startable(p)) : [];
    if (eligible.length) canSelect = true;
    const checked = key === choice?.key ? eligible.filter(p => choice.ids.includes(p.id)) : [];
    groups.push({
      key, title: checked.length ? t(words.selected) : title,
      count: checked.length || parcels.length, icon: <StateIcon shape={shape} />,
      startsClosed: key === "done" || key === "other",
      action: checked.length ? (
        <Row gap={1}>
          <IconButton label={t(words.clear)} icon={<Icon name="close" />} onClick={() => setChoice({ key, ids: [] })} />
          <Move action={action} compact parcels={checked} onDone={() => setChoice(null)} />
        </Row>
      ) : selecting && eligible.length > (parcelsView ? 0 : 1) && (
        <Button variant="quiet" onClick={() => setChoice({ key, ids: eligible.map(p => p.id) })}>
          {t(words.selectAll)}
        </Button>
      ),
      lines: parcels.map(parcel => {
        const { buyer, id } = parcel;
        const line = parcelLine(parcel, {
          ...options, onSelect: () => open(id),
          check: selecting && eligible.includes(parcel) ? {
            checked: checked.includes(parcel), label: t(words.select, { id }),
            onChange: value => setChoice({ key, ids: value
              ? [...checked.map(p => p.id), id] : checked.filter(p => p !== parcel).map(p => p.id) }),
          } : undefined,
        });
        const number = route && <span className="me-1"><Ltr>{t(words.number, { n: sections.numbers.get(id)! })}</Ltr></span>;
        const name = buyer.name && <bdi>{say(buyer.name)}</bdi>;
        const fragile = parcel.fragile && <FragileNote />;
        const action = messages.mark(id);
        // Keep the collection amount and driver pay on the stop itself. On the route
        // each row needs just the person, the task, the place and one parcel ID.
        if (!parcelsView) return {
          key: id, icon: line.icon, check: line.check, onSelect: line.onSelect, action,
          stacked: true, priorityNote: true,
          title: <>{!pickup && number}{name || line.note || line.title}</>,
          note: <>{fragile}{jobNote(parcel)}</>, end: line.id,
        };
        const paid = parcel.status === "delivered" && !outstanding(parcel);
        const pay = day.earnings.byParcel.get(id);
        return {
          ...line, key: id, person: undefined, action,
          title: <>{number}<span className="me-2 lg:hidden"><Ltr>{id}</Ltr></span>{name || line.title}</>,
          note: <>{fragile}{parcel.status === "returning" ? t(words.returns) : buyer.landmark
            ? <><span className="me-1 lg:hidden">{t(buyer.locality)}</span><bdi>{say(buyer.landmark)}</bdi></>
            : line.note}</>,
          meta: line.meta?.map(column => ({ ...column, phone: !buyer.landmark })),
          end: paid ? t(words.paid) : line.end,
          endNote: pay !== undefined && <>{t(words.earn)} <Money agorot={pay} /></>,
        };
      }),
    });
  }

  for (const visit of sections.route) {
    const { parcels } = visit;
    if ("shop" in visit) group("shop-" + parcels[0].id, t(placeTitle(visit.shop, visit.place)), "empty", parcels);
    else {
      const deliveries = parcels.filter(p => p.status !== "returning").length;
      const title = parcelsView ? words.stops : !deliveries ? words.returns
        : deliveries === parcels.length ? words.deliveries : selectionWords.deliveriesAndReturns;
      group("stops-" + parcels[0].id, t(title),
        parcels.some(p => p.status === "out_for_delivery") ? "moving" : "third", parcels);
    }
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
      {!parcelsView && visit && <NextStop day={day} map={map} secondary={false} selecting={selecting && canSelect} />}
      {!visit && !parcelsView && !later.length && <EmptyState title={t(sections.holds.length ? words.waiting : words.empty)}
        action={<Button href="/driver/shift" variant="secondary">{t(words.shift)}</Button>} />}
      {!parcelsView && canSelect && (
        <Row className="justify-between px-4">
          <Text strong>{t(selectionWords.route)}</Text>
          <Button variant="quiet" aria-pressed={selecting} onClick={() => setChoice(selecting ? null : { key: "", ids: [] })}>
            {t(selecting ? selectionWords.done : selectionWords.select)}
          </Button>
        </Row>
      )}
      <GroupedList label={t(parcelsView ? words.parcels : words.stops)} groups={groups}
        empty={parcelsView && <EmptyState title={t(words.noParcels)} />} />
      {messages.sheet}
    </>
  );
}
