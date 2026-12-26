"use client";

import { useState } from "react";
import { Money } from "@/components";
import { parseShekels, type Area } from "@/domain";
import { errorText } from "@/i18n";
import {
  Button, Checkbox, Chips, EmptyState, Field, GroupedList, IconButton, Ltr, MoneyInput,
  Stack, StateIcon, Text, TimeInput,
} from "@/ui";
import { Icon } from "@/ui/icons";
import { change, Disclosure, Missing, Names, NumericInput, Office, Save, useAction, useOffice } from "./common";
import { amountInput, names, value } from "./helpers";
import { OfficeWorkspace as Workspace } from "./OfficeWorkspace";
import { SettingsForm } from "./SettingsForm";
import { w } from "./strings";

export function RatesScreen() {
  return <Office roles={["admin", "owner"]}><Rates /></Office>;
}

function Rates() {
  const { t, state, params, allowed, panel } = useOffice();
  const id = params.get("area");
  const area = state.areas.find(a => a.id === id);
  const view = params.get("view") ?? "areas";
  const close = () => change({ area: null }, true);
  const side = id !== null && allowed("saveArea") ? panel(id, area ? t(area.name) : t(id === "new" ? w.addArea : w.area),
    area || id === "new" ? <AreaForm area={area} close={close} /> : <Missing />, close) : undefined;
  const bar = <Chips label={t(w.rates)} value={view} onChange={view => change({ view, area: null })}
    options={(["areas", "prices", "service"] as const).map(value => ({ value, label: t(w[value]) }))} />;
  if (view !== "areas") return <Workspace title={t(w.rates)} width="reading" bar={bar}>
    {allowed("saveSettings") && (view === "prices" || view === "service") ? <SettingsForm key={view} view={view} /> : <Missing />}
  </Workspace>;
  const areaLine = (a: Area) => ({
    key: a.id, title: t(a.name), note: a.localities.map(town => t(town)).filter(name => name !== t(a.name)).join(t(w.separator)),
    icon: <StateIcon shape={a.paused ? "stopped" : a.active ? "done" : "closed"} label={t(a.paused ? w.paused : a.active ? w.active : w.inactive)} />,
    meta: [
      { key: "cost", value: <>{t(w.cost)} <Money agorot={a.costAgorot} /></>, width: 115 },
      { key: "capacity", value: <>{t(w.daily)} {a.dailyCapacity}</>, width: 150 },
    ],
    endNote: <Ltr>{a.cutoff}</Ltr>, end: <Money agorot={a.feeAgorot} />,
    selected: id === a.id, onSelect: () => change({ area: a.id }),
  });
  const groups = (["paused", "active", "inactive"] as const).flatMap(key => {
    const lines = state.areas.filter(a => (a.paused ? "paused" : a.active ? "active" : "inactive") === key).map(areaLine);
    return lines.length ? [{
      key, title: t(w[key]), count: lines.length, lines,
      startsClosed: key === "inactive" && !lines.some(line => line.selected) && lines.length < state.areas.length,
    }] : [];
  });
  return <Workspace title={t(w.rates)} side={side} bar={bar}
    actions={!side && allowed("saveArea") && <Button icon={<Icon name="add" />} onClick={() => change({ area: "new" })}>{t(w.addArea)}</Button>}>
    <GroupedList label={t(w.areas)} groups={groups}
      empty={<EmptyState title={t(w.noAreas)} />} />
  </Workspace>;
}

function AreaForm({ area, close }: { area?: Area; close: () => void }) {
  const { t } = useOffice();
  const { submit, feedback, setError } = useAction();
  const [towns, setTowns] = useState(() => area?.localities.map((_, i) => i) ?? [0]);
  return <form onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const costAgorot = parseShekels(value(data, "cost"));
    const feeAgorot = parseShekels(value(data, "fee"));
    if (costAgorot === null || feeAgorot === null) return setError(errorText.bad_amount);
    submit({ type: "saveArea", area: {
      id: area?.id, name: names(data), center: { lat: Number(value(data, "lat")), lng: Number(value(data, "lng")) },
      localities: towns.map(i => names(data, "town" + i)), cutoff: value(data, "cutoff"),
      dailyCapacity: Number(value(data, "capacity")), active: data.has("active"), costAgorot, feeAgorot,
    } }, { after: close });
  }}>
    <Stack>
      {area?.paused && <Text tone="warn">{t(w.paused)} <bdi>{area.paused.reason}</bdi></Text>}
      <Names value={area?.name} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t(w.fee)}><MoneyInput name="fee" required defaultValue={area && amountInput(area.feeAgorot)} /></Field>
        <Field label={t(w.cost)}><MoneyInput name="cost" required defaultValue={area && amountInput(area.costAgorot)} /></Field>
        <Field label={t(w.daily)}><NumericInput name="capacity" required defaultValue={area?.dailyCapacity} /></Field>
        <Field label={t(w.cutoff)}><TimeInput name="cutoff" required defaultValue={area?.cutoff} /></Field>
        <Field label={t(w.lat)}><NumericInput name="lat" decimal required defaultValue={area?.center.lat} /></Field>
        <Field label={t(w.lng)}><NumericInput name="lng" decimal required defaultValue={area?.center.lng} /></Field>
      </div>
      <Checkbox name="active" defaultChecked={area?.active ?? true} label={t(w.active)} />
      <Disclosure title={t(w.towns)} open={!area}>
        {towns.map(i => <div className="flex items-end gap-1" key={i}>
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
            <Names field={"town" + i} value={area?.localities[i]} />
          </div>
          {towns.length > 1 && <IconButton label={t(w.removeTown)} icon={<Icon name="close" />} onClick={() => setTowns(towns.filter(n => n !== i))} />}
        </div>)}
        <Button variant="secondary" icon={<Icon name="add" />} onClick={() => setTowns([...towns, Math.max(area?.localities.length ?? 0, ...towns) + 1])}>{t(w.addTown)}</Button>
      </Disclosure>
      {feedback}
      <Save />
    </Stack>
  </form>;
}
