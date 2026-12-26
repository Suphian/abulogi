"use client";

import { LanguageToggle, Money, ParcelTrack, PhoneLink, When, WindowText } from "@/components";
import { updateText } from "@/components/ParcelTrack";
import { useAppState } from "@/data";
import { buyerView, type BuyerView } from "@/domain";
import { parcelStatus, paymentType, plural, useLang } from "@/i18n";
import { Divider, EmptyState, Facts, Ltr, Row, Stack, Text } from "@/ui";
import { Alerts, Service } from "./Service";
import { Replies } from "./Replies";
import { next, stops, words } from "./strings";

export function BuyerScreen({ token }: { token: string }) {
  const view = buyerView(useAppState(), token);
  const { t, say } = useLang();

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-2 px-4 pb-6 pt-2">
      <Row className="justify-between">
        <Text tone="muted">{view && <Ltr>{view.parcelId}</Ltr>}</Text>
        <LanguageToggle />
      </Row>
      {view ? (
        <Stack gap={3} key={token}>
          <div className="ui-highlight">
            <Text as="h1" size="title" strong><bdi>{say(view.contents)}</bdi></Text>
            <span>{t(view.shopName)}</span>
          </div>
          <Alerts view={view} />
          <Details view={view} />
          <Replies view={view} />
          <Divider />
          <Tracking view={view} />
          <Service view={view} />
          <Divider />
          <Row className="justify-between">
            <Text tone="muted">{t(words.support)}</Text>
            <PhoneLink phone={view.supportPhone} />
          </Row>
        </Stack>
      ) : <EmptyState title={t(words.unavailable)} detail={t(words.check)} />}
    </main>
  );
}

function Details({ view }: { view: BuyerView }) {
  const { t, say } = useLang();
  return (
    <Stack gap={2}>
      <Facts items={[
        { key: "window", label: t(words.window), value: <WindowText window={view.window} /> },
        { key: "address", label: t(words.destination), value: (
          <Row gap={2}><span>{t(view.locality)}</span><bdi>{say(view.landmark)}</bdi></Row>
        ) },
        { key: "paid", label: t(words.paid), value: view.payment === "prepaid"
          ? t(paymentType.prepaid) : <Money agorot={view.paidAgorot} /> },
        ...(view.refundedAgorot ? [
          { key: "refund", label: t(words.refund), value: <Money agorot={view.refundedAgorot} /> },
        ] : []),
        { key: "due", label: t(view.canReply ? words.due : words.balance),
          value: <Text strong><Money agorot={view.balanceAgorot} /></Text> },
      ]} />
      <Text tone="muted" size="small">{t(words.fee)}</Text>
    </Stack>
  );
}

function Tracking({ view }: { view: BuyerView }) {
  const { t, lang } = useLang();
  const { latestUpdate, stopsAhead, status, track } = view;
  const moving = status === "out_for_delivery" || status === "picked_up";
  const update = moving && latestUpdate;
  const at = update ? update.at : track.findLast(step => step.at !== null)?.at;

  return (
    <Stack gap={2}>
      <Stack gap={1} aria-live="polite">
        <Text as="h2" size="display" strong>
          {update ? updateText(update.update, lang) : t(view.onHold ? words.paused : parcelStatus[status])}
        </Text>
        {update && view.onHold && <Text tone="warn">{t(words.paused)}</Text>}
        {stopsAhead !== null && !view.onHold && (
          <Text size="lead">{stopsAhead === 0 ? t(next) : plural(stopsAhead, stops, lang)}</Text>
        )}
        {at && <Text tone="muted" size="small">{t(words.updated)} <When at={at} /></Text>}
      </Stack>
      {track.length ? <ParcelTrack events={track} parcelStatus={status} />
        : <EmptyState title={t(words.noEvents)} />}
    </Stack>
  );
}
