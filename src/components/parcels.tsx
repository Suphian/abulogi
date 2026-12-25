"use client";

import type { ReactNode } from "react";
import type { Parcel, ParcelEvent, Track } from "@/domain";
import { driverUpdateKind, parcelEventType, useLang } from "@/i18n";
import { Grid, ListRow, Ltr, Row, Section, Stack, Timeline } from "@/ui";
import { Money, When } from "./format";
import { HoldPill, MoneyStatusPill, ParcelStatusPill, ShopStatusPill } from "./status";
import { words } from "./strings";

interface ParcelRowProps {
  parcel: Parcel;
  href?: string;
  onClick?: () => void;
  selected?: boolean;
  shop?: boolean;
  trailing?: ReactNode;
}

export function ParcelRow({ parcel, shop, trailing, ...action }: ParcelRowProps) {
  const { t } = useLang();
  return (
    <ListRow
      {...action}
      title={<Row gap={2}><Ltr>{parcel.id}</Ltr><bdi>{parcel.buyer.name}</bdi></Row>}
      detail={
        <Stack gap={2}>
          <Row gap={2}>
            <span>{t(parcel.buyer.locality)}</span>
            <Ltr>{parcel.invoiceNumber}</Ltr>
          </Row>
          {shop ? <ShopStatusPill parcel={parcel} /> : (
            <Row gap={2}>
              <ParcelStatusPill status={parcel.status} />
              <HoldPill hold={parcel.hold} />
            </Row>
          )}
        </Stack>
      }
      trailing={trailing}
    />
  );
}

function EventDetail({ event }: { event: ParcelEvent }) {
  const { t } = useLang();
  return (
    <Row gap={2}>
      {event.place && <span>{t(event.place)}</span>}
      {event.update?.minutesLate && <span>{t(words.minutesLate, { count: event.update.minutesLate })}</span>}
      {event.amountAgorot != null && <Money agorot={event.amountAgorot} />}
      {event.note && <bdi>{event.note}</bdi>}
    </Row>
  );
}

function History({ parcel, track }: { parcel: Parcel; track: Track }) {
  const { t } = useLang();
  const events = parcel.history
    .filter(event => event.track === track)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const items = events.map(event => ({
    title: t(event.update ? driverUpdateKind[event.update.kind] : parcelEventType[event.type]),
    detail: event.place || event.note || event.amountAgorot != null || event.update?.minutesLate
      ? <EventDetail event={event} /> : undefined,
    time: <When at={event.at} />,
    done: true,
  }));
  const delivery = track === "parcel";
  return (
    <Section title={t(delivery ? words.parcelTrack : words.moneyTrack)}>
      {delivery ? (
        <Row gap={2}>
          <ParcelStatusPill status={parcel.status} />
          <HoldPill hold={parcel.hold} />
        </Row>
      ) : <div><MoneyStatusPill status={parcel.money} /></div>}
      {items.length > 0 && <Timeline items={items} />}
    </Section>
  );
}

/** Pass the permission-filtered parcel from parcelFor or parcelsFor. */
export function TwoTimelines({ parcel }: { parcel: Parcel }) {
  return (
    <Grid min={320} gap={6}>
      <History parcel={parcel} track="parcel" />
      <History parcel={parcel} track="money" />
    </Grid>
  );
}
