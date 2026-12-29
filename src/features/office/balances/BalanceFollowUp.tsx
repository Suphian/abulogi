import { useState } from "react";
import { ContactLinks } from "@/components";
import { dayOf, type Parcel } from "@/domain";
import { balanceFollowUpsFor, collectorsFor } from "@/domain/balanceFollowUps";
import { formatDay } from "@/i18n";
import { Button, DayInput, Field, Row, Select, Stack, Text } from "@/ui";
import { Save, useAction, useOffice } from "../common";
import { value } from "../helpers";
import { w } from "../strings";
import { followUp as f } from "./strings";

export function BalanceFollowUp({ parcel }: { parcel: Parcel }) {
  const { state, actor, self, now, t, lang, say } = useOffice();
  const { submit, feedback } = useAction();
  const [editing, setEditing] = useState(false);
  const item = balanceFollowUpsFor(state, actor, now).find(row => row.parcelId === parcel.id);
  if (!item) return null;
  const today = dayOf(now);
  const owners = collectorsFor(state, actor);
  return <Stack gap={2}>
    <Row gap={2} className="justify-between">
      <Text strong><bdi>{say(parcel.buyer.name)}</bdi></Text>
      <Row gap={2}><ContactLinks contact={parcel.buyer} /></Row>
    </Row>
    <Row gap={2}>
      <Text tone={item.stage === "overdue" ? "bad" : "muted"}>{t(f[item.stage])}</Text>
      {item.person ? <bdi>{t(item.person.name)}</bdi> : item.stage !== "unassigned" && <Text>{t(f.unassigned)}</Text>}
      {item.dueDay && <Text>{formatDay(item.dueDay, lang)}</Text>}
    </Row>
    {editing ? <form key={JSON.stringify([item.person?.id, item.dueDay])} onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      submit({ type: "assignBalance", parcelId: parcel.id, userId: value(data, "userId"),
        dueDay: value(data, "dueDay") }, { after: () => setEditing(false) });
    }}>
      <Stack gap={2}>
        <Field label={t(f.person)}>
          <Select required name="userId" defaultValue={item.person?.id ?? self.id}
            options={owners.map(user => ({ value: user.id, label: t(user.name) }))} />
        </Field>
        <Field label={t(f.dueDay)}>
          <DayInput required name="dueDay" min={today} defaultValue={item.dueDay && item.dueDay > today ? item.dueDay : today} />
        </Field>
        {feedback}
        <Save label={f.save} secondary />
        <Button variant="quiet" onClick={() => setEditing(false)}>{t(w.cancel)}</Button>
      </Stack>
    </form> : <Button variant="secondary" onClick={() => setEditing(true)}>{t(item.person ? f.edit : f.assign)}</Button>}
  </Stack>;
}
