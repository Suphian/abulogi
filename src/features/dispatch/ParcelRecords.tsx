"use client";

import { Money, MoneyTimeline, When } from "@/components";
import { updateText } from "@/components/ParcelTrack";
import { driversFor, usersFor, type Parcel } from "@/domain";
import { entryStage, ledgerKind, parcelEventType, paymentMethod } from "@/i18n";
import { Divider, Line, Ltr, Row, Section, SignatureView, Stack, Text, Timeline } from "@/ui";
import { Icon } from "@/ui/icons";
import { useDispatch } from "./shared";
import { s } from "./strings";

export function ParcelRecords({ parcel: p }: { parcel: Parcel }) {
  const { t, lang, state, actor } = useDispatch();
  const names = new Map([...usersFor(state, actor), ...driversFor(state, actor)].map(u => [u.id, t(u.name)]));
  names.set("buyer", t(s.buyer));
  names.set("carrier", t(state.settings.carrierName));
  return (
    <>
      {p.proof && <Section title={t(s.proof)}>
        <Row>{t(s.signed)} <bdi>{p.proof.signedBy}</bdi><When at={p.proof.at} /></Row>
        {p.proof.signaturePath && <SignatureView path={p.proof.signaturePath} label={t(s.signature)} />}
      </Section>}
      {p.returnedTo && <Row><Text strong>{t(parcelEventType.returned)}</Text>
        <bdi>{p.returnedTo.name}</bdi><When at={p.returnedTo.at} /></Row>}
      <Divider />
      <MoneyTimeline parcel={p} />
      {!!p.entries.length && (
        <Stack gap={0}>
          {p.entries.map(entry => (
            <Line key={entry.id} icon={<Icon name="receipt" />}
              title={<span className="flex flex-col">
                <span>{t(ledgerKind[entry.kind])} · <Ltr>{entry.number}</Ltr></span>
                <Text size="small" tone="muted">{t(paymentMethod[entry.method])} · {t(entryStage[entry.stage])}</Text>
              </span>}
              end={<Money agorot={entry.amountAgorot} />} />
          ))}
        </Stack>
      )}
      <Section title={t(s.history)}>
        <Timeline items={[...p.history].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).map(event => ({
          title: event.update ? updateText(event.update, lang) : t(parcelEventType[event.type]),
          time: <When at={event.at} />,
          detail: <Row gap={2}>
            {names.has(event.by) ? <bdi>{names.get(event.by)}</bdi> : <Ltr>{event.by}</Ltr>}
            {event.place && t(event.place)}
            {event.note && <bdi>{event.note}</bdi>}
            {event.amountAgorot != null && <Money agorot={event.amountAgorot} />}
          </Row>,
          done: true,
        }))} />
      </Section>
    </>
  );
}
