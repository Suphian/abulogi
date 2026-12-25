"use client";

import { useState } from "react";
import { parcelLine, useParcelOptions } from "@/components";
import { type Parcel } from "@/domain";
import { useLang } from "@/i18n";
import { Button, EmptyState, GroupedList, Ltr, Row, Stack, StateIcon, Text, type LineGroup, type StateShape } from "@/ui";
import { usePermission, type DriverDay } from "./driver";
import { Move } from "./Move";
import { NextStop } from "./NextStop";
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
  const { run, sections } = day;
  const { t } = useLang();
  const options = useParcelOptions();
  const allowed = usePermission();
  const [choice, setChoice] = useState<{ key: string; ids: string[] }>({ key: "", ids: [] });
  const groups: LineGroup[] = [];
  const visit = nextVisit(run, sections);
  let number = 0;
  let selecting = false;

  function group(key: string, title: string, shape: StateShape, parcels: Parcel[]) {
    if (!parcels.length) return;
    const pickup = key.startsWith("shop-");
    const hub = key === "hub";
    const route = pickup || hub || key === "deliveries" || key === "returns";
    const action = pickup ? "markPickedUp" : hub ? "arriveAtHub" : "startDelivery";
    const eligible = allowed(action) && route ? parcels.filter(p => pickup || hub || startable(p)) : [];
    const checked = key === choice.key ? eligible.filter(p => choice.ids.includes(p.id)) : [];
    const all = checked.length === eligible.length;
    if (checked.length) selecting = true;
    if (pickup || hub) number++;
    groups.push({
      key, title, count: parcels.length, icon: <StateIcon shape={shape} />,
      startsClosed: key === "done" || key === "other",
      action: eligible.length > 0 && (
        <Button variant="quiet" onClick={() => setChoice({ key, ids: all ? [] : eligible.map(p => p.id) })}>
          {t(all ? words.clear : words.selectAll)}
        </Button>
      ),
      lines: parcels.map(parcel => {
        if (route && !pickup && !hub) number++;
        const { buyer, id } = parcel;
        const line = parcelLine(parcel, {
          ...options, selected: selected === id, onSelect: () => open(id),
          check: eligible.includes(parcel) ? {
            checked: checked.includes(parcel), label: t(words.select, { id }),
            onChange: value => setChoice({ key, ids: value
              ? [...checked.map(p => p.id), id] : checked.filter(p => p !== parcel).map(p => p.id) }),
          } : undefined,
        });
        const reference = pickup || hub || parcelsView;
        const paid = parcel.payment === "prepaid" || (parcel.status === "delivered" && !outstanding(parcel));
        return {
          ...line, key: id, person: undefined,
          title: <>{route && <Ltr>{t(words.number, { n: number })} </Ltr>}
            {reference && <Ltr className="lg:hidden">{id} </Ltr>}
            {buyer.name ? <bdi>{buyer.name}</bdi> : line.title}</>,
          note: buyer.landmark
            ? <><span className="lg:hidden">{t(buyer.locality)} </span><bdi>{buyer.landmark}</bdi></>
            : line.note,
          meta: line.meta?.map(column => ({ ...column, phone: !buyer.landmark })),
          end: paid ? t(words.paid) : line.end,
        };
      }),
    });
  }

  for (const { shop, parcels } of sections.pickups) group("shop-" + shop.id, t(shop.name), "empty", parcels);
  group("hub", t(words.toHub), "third", sections.toHub);
  group("deliveries", t(visit?.kind === "stop" && !parcelsView ? words.after : words.deliveries),
    "moving", sections.deliveries);
  group("returns", t(words.returns), "back", sections.returns);
  group("holds", t(words.onHold), "stopped", sections.holds);
  group("done", t(words.done), "done", sections.done);
  if (parcelsView) group("other", t(words.other), "closed", sections.other);

  const picked = sections.pickups.find(g => choice.key === "shop-" + g.shop.id);
  const hub = choice.key === "hub";
  const selection = (picked?.parcels ?? (hub ? sections.toHub : choice.key === "returns"
    ? sections.returns : sections.deliveries)).filter(p => choice.ids.includes(p.id) && (picked || hub || startable(p)));

  return (
    <>
      {!parcelsView && visit && <NextStop day={day} map={map} secondary={!!selected || selecting} />}
      {!visit && !parcelsView && <EmptyState title={t(words.empty)}
        action={<Button href="/driver/shift" variant="secondary">{t(words.shift)}</Button>} />}
      <GroupedList label={t(parcelsView ? words.parcels : words.stops)} groups={groups}
        empty={parcelsView && <EmptyState title={t(words.noParcels)} />} />
      {selecting && (
        <Stack gap={2} className="mx-auto max-w-xl p-4">
          <Row className="justify-between">
            <Text strong>{t(words.selected, { n: selection.length })}</Text>
            <Button variant="quiet" onClick={() => setChoice({ key: "", ids: [] })}>{t(words.clear)}</Button>
          </Row>
          <Move action={picked ? "markPickedUp" : hub ? "arriveAtHub" : "startDelivery"}
            parcels={selection} secondary={!!selected} onDone={() => setChoice({ key: "", ids: [] })} />
        </Stack>
      )}
    </>
  );
}
