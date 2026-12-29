"use client";

import { useState } from "react";
import { useParcelOptions } from "@/components";
import { driversFor, type Parcel } from "@/domain";
import { useLang } from "@/i18n";
import { Button, Dialog, Field, GroupedList, Ltr, Notice, Select, Stack, Text, TextArea } from "@/ui";
import { driverChoices } from "./drivers/choices";
import { driverKey, scanIds } from "./model";
import { dispatchLine, Failure, ParcelIds, useDispatch, useSave } from "./shared";
import { s } from "./strings";

type Close = { onClose(): void; onSaved?(): void };

export function Assignment({ parcels, current, staying = [], onClose, onSaved }: Close & {
  parcels: Parcel[];
  current?: { key: string; name: string };
  staying?: Parcel[];
}) {
  const { state, actor, t, lang } = useDispatch();
  const { save, error, reset } = useSave(onSaved ?? onClose);
  const [value, setValue] = useState("");
  const options = useParcelOptions();
  const other = (key: string) => current?.key !== key && !parcels.every(p => driverKey(p.assignee) === key);
  const drivers = driverChoices(parcels, driversFor(state, actor).filter(d => other(d.id)), lang);
  const targets = [
    ...drivers.options,
    ...(other("carrier") ? [{ value: "carrier", label: [t(s.carrier), t(state.settings.carrierName)].join(" · ") }] : []),
  ];
  const ids = parcels.map(p => p.id);
  return (
    <Dialog open onClose={onClose} closeLabel={t(s.close)} title={t(current ? s.changeDriver : s.assign)}>
      <form onSubmit={event => {
        event.preventDefault();
        save({ type: "assignParcels", parcelIds: ids,
          assignee: value === "carrier" ? { kind: "carrier" } : { kind: "driver", userId: value } });
      }}>
        <Stack>
          {ids.length > 0 && <ParcelIds ids={ids} />}
          {staying.length > 0 && current && (
            <GroupedList label={t(s.stays, { name: current.name })} groups={[{
              key: "stay", title: t(s.stays, { name: current.name }), count: staying.length,
              lines: staying.map(p => ({ ...dispatchLine(p, options), title: <Ltr>{p.id}</Ltr> })),
            }]} />
          )}
          {!ids.length ? <Text tone="muted">{t(s.allHeld)}</Text> : <>
            <Field label={t(s.chooseDriver)} hint={drivers.needs}>
              <Select value={value} required onChange={event => { reset(); setValue(event.target.value); }}
                options={[{ value: "", label: t(s.choose), disabled: true }, ...targets]} />
            </Field>
            {drivers.nobody && <Notice tone="warn" title={t(drivers.nobody)} />}
            {value === "carrier" && <Text tone="muted">{t(s.simulated)}</Text>}
            <Failure error={error} />
            <Button type="submit" disabled={!value}>{t(s.saveAssignment)}</Button>
          </>}
        </Stack>
      </form>
    </Dialog>
  );
}

export function HubScan({ ids, onClose, onSaved }: Close & { ids: string[] }) {
  const { t } = useLang();
  const { save, error, reset } = useSave(onSaved ?? onClose);
  const [text, setText] = useState(ids.join("\n"));
  const parcelIds = scanIds(text);
  return (
    <Dialog open title={t(s.arrived)} onClose={onClose} closeLabel={t(s.close)}>
      <form onSubmit={event => { event.preventDefault(); save({ type: "arriveAtHub", parcelIds }); }}>
        <Stack>
          <Field label={t(s.ids)} hint={t(s.idsHint)}>
            <TextArea dir="ltr" rows={5} value={text} required onChange={e => { reset(); setText(e.target.value); }} />
          </Field>
          <Failure error={error} />
          <Button type="submit" disabled={!parcelIds.length}>{t(s.checkIn)}</Button>
        </Stack>
      </form>
    </Dialog>
  );
}
