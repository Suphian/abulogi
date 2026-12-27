"use client";

import { LanguageToggle, Money, ParcelTrack, When, WindowText } from "@/components";
import { updateText } from "@/components/ParcelTrack";
import { useAppState } from "@/data";
import { buyerView, type BuyerView } from "@/domain";
import { parcelStatus, paymentType, plural, useLang } from "@/i18n";
import { Button, Divider, EmptyState, Facts, Ltr, Row, Stack, Text } from "@/ui";
import { Icon } from "@/ui/icons";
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
          <CurrentStatus view={view} />
          <div className="grid grid-cols-2 gap-2">
            <Button href="#tracking" variant="secondary" icon={<Icon name="parcelSearch" />}>{t(words.track)}</Button>
            <Button href="#support" variant="secondary" icon={<Icon name="message" />}>{t(words.contact)}</Button>
          </div>
          <Alerts view={view} />
          <Details view={view} />
          <Replies view={view} />
          <Divider />
          <Stack gap={2} id="tracking" tabIndex={-1}>
            <Text as="h2" size="lead" strong>{t(words.history)}</Text>
            {view.track.length ? <ParcelTrack events={view.track} parcelStatus={view.status} />
              : <EmptyState title={t(words.noEvents)} />}
          </Stack>
          <Service view={view} />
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

function CurrentStatus({ view }: { view: BuyerView }) {
  const { t, lang } = useLang();
  const { latestUpdate, stopsAhead, status, track } = view;
  const moving = status === "out_for_delivery" || status === "picked_up";
  const at = track.findLast(step => step.at !== null)?.at;
  const update = moving && !view.onHold && latestUpdate?.at === at && latestUpdate;

  return (
    <Stack gap={1} aria-live="polite">
      <Text as="h2" size="display" strong>{t(view.onHold ? words.paused : parcelStatus[status])}</Text>
      {update && <Text size="lead">{updateText(update.update, lang)}</Text>}
      {stopsAhead !== null && !view.onHold && (
        <Text size="lead">{stopsAhead === 0 ? t(next) : plural(stopsAhead, stops, lang)}</Text>
      )}
      {at && <Text tone="muted" size="small">{t(words.updated)} <When at={at} /></Text>}
    </Stack>
  );
}
