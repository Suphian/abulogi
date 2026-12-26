"use client";

import type { ReactNode } from "react";
import { useActor, useAppState, useCurrentUser } from "@/data";
import { balanceOf, driversFor, nextStep, type Parcel } from "@/domain";
import { holderText, nextStepText, parcelEventType, useLang } from "@/i18n";
import { ListRow, Ltr, Row, Section, Stack, Text, Timeline } from "@/ui";
import { Money, When } from "./format";
import { parcelLine, useParcelOptions } from "./parcelLine";
import { MoneyStatusPill, ShopStatusPill } from "./status";
import { words } from "./strings";

type ParcelProps = { parcel: Parcel };

export function HolderText({ parcel, shop }: ParcelProps & { shop?: boolean }) {
  const { t } = useLang();
  const state = useAppState();
  const actor = useActor();
  const viewer = useCurrentUser();
  const { holder } = parcel;
  if (holder.kind === "driver" && !shop && !viewer?.roles.includes("merchant") && actor.kind === "user") {
    const driver = viewer?.id === holder.userId ? viewer
      : driversFor(state, actor).find(user => user.id === holder.userId);
    if (driver) return t(words.withDriver, { name: t(driver.name) });
  }
  return t(holderText[holder.kind]);
}

export function NextStepText({ parcel }: ParcelProps) {
  const { t } = useLang();
  return t(nextStepText[nextStep(parcel)]);
}

interface ParcelRowProps extends ParcelProps {
  href?: string;
  onClick?: () => void;
  selected?: boolean;
  shop?: boolean;
  trailing?: ReactNode;
}

export function ParcelRow({ parcel, shop, trailing, ...action }: ParcelRowProps) {
  const { say } = useLang();
  const options = useParcelOptions();
  const merchant = shop || options.shop;
  const line = parcelLine(parcel, { ...options, shop: merchant });
  return (
    <ListRow
      {...action}
      leading={line.icon}
      title={<Row gap={2}>{line.id}{line.title}</Row>}
      detail={
        <Stack gap={1}>
          <Row gap={2}>
            <bdi>{say(parcel.buyer.name)}</bdi>
            <span>{line.meta?.[0].value}</span>
            <Ltr>{parcel.invoiceNumber}</Ltr>
          </Row>
          <Row gap={2}>
            <span><HolderText parcel={parcel} shop={merchant} /></span>
            {merchant ? <ShopStatusPill parcel={parcel} /> : <span><NextStepText parcel={parcel} /></span>}
            {!merchant && line.tags}
          </Row>
        </Stack>
      }
      trailing={trailing ?? line.end}
    />
  );
}

export function BalanceLine({ parcel }: ParcelProps) {
  const { t } = useLang();
  const { paidAgorot, refundedAgorot, waivedAgorot, balanceAgorot } = balanceOf(parcel);
  return (
    <Row gap={3}>
      {paidAgorot > 0 && <span>{t(words.paid)} <Money agorot={paidAgorot} /></span>}
      {refundedAgorot > 0 && <span>{t(words.refunded)} <Money agorot={refundedAgorot} /></span>}
      {waivedAgorot > 0 && <span>{t(words.waived)} <Money agorot={waivedAgorot} /></span>}
      <Text strong>{t(words.balance)} <Money agorot={balanceAgorot} /></Text>
    </Row>
  );
}

/** The domain removes money events the current actor may not see. */
export function MoneyTimeline({ parcel, showTitle = true, showBalance = true }: ParcelProps & {
  showTitle?: boolean; showBalance?: boolean;
}) {
  const { t, say } = useLang();
  const items = parcel.history
    .filter(event => event.track === "money")
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .map(event => ({
      title: t(parcelEventType[event.type]),
      detail: event.amountAgorot != null || event.note ? (
        <Row gap={2}>
          {event.amountAgorot != null && <Money agorot={event.amountAgorot} />}
          {event.note && <bdi>{say(event.note)}</bdi>}
        </Row>
      ) : undefined,
      time: <When at={event.at} />,
      done: true,
    }));
  return (
    <Section title={showTitle ? t(words.moneyTrack) : undefined}>
      <div><MoneyStatusPill status={parcel.money} /></div>
      {showBalance && <BalanceLine parcel={parcel} />}
      {items.length > 0 && <Timeline items={items} />}
    </Section>
  );
}
