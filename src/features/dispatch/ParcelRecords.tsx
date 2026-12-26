"use client";

import { Money, MoneyTimeline, When } from "@/components";
import { updateText } from "@/components/ParcelTrack";
import { driversFor, usersFor, type Parcel, type ParcelEvent } from "@/domain";
import { entryStage, ledgerKind, parcelEventType, paymentMethod, role } from "@/i18n";
import { Divider, Line, Ltr, Row, Section, SignatureView, Stack, Text, Timeline } from "@/ui";
import { Icon } from "@/ui/icons";
import { useDispatch } from "./shared";
import { s } from "./strings";

export function ParcelRecords({ parcel: p }: { parcel: Parcel }) {
  const { t, lang, state, actor, say } = useDispatch();
  const names = new Map([...usersFor(state, actor), ...driversFor(state, actor)].map(u => [u.id, t(u.name)]));
  names.set("buyer", t(s.buyer));
  names.set("carrier", t(state.settings.carrierName));
  // Dispatch may see the event without access to the staff account.
  const fallback = (by: string) => by.startsWith("u-shop-") ? t(s.shop)
    : by === "u-finance" ? t(role.finance) : by === "u-approver" ? t(role.payout_approver) : by;
  function note({ type, note }: ParcelEvent) {
    if (!note) return null;
    // logContact stores the recipient key before the caller's own words.
    if (type === "contacted") {
      const [who, ...rest] = note.split(" ");
      if (who === "shop" || who === "buyer") return <>{t(s[who])} · <bdi>{say(rest.join(" "))}</bdi></>;
    }
    return <bdi>{say(note)}</bdi>;
  }
  return (
    <>
      {p.proof && <Section title={t(s.proof)}>
        <Row>{t(s.signed)} <bdi>{say(p.proof.signedBy)}</bdi><When at={p.proof.at} /></Row>
        {p.proof.signaturePath && <SignatureView path={p.proof.signaturePath} label={t(s.signature)} />}
      </Section>}
      {p.returnedTo && <Row><Text strong>{t(parcelEventType.returned)}</Text>
        <bdi>{say(p.returnedTo.name)}</bdi><When at={p.returnedTo.at} /></Row>}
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
            <bdi>{names.get(event.by) ?? fallback(event.by)}</bdi>
            {event.place && t(event.place)}
            {note(event)}
            {event.amountAgorot != null && <Money agorot={event.amountAgorot} />}
          </Row>,
          done: true,
        }))} />
      </Section>
    </>
  );
}
