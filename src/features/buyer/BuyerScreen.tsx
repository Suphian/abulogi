"use client";

import { Disclosure, LanguageToggle, Money, ParcelTrack, PriceSummary, When, WindowText } from "@/components";
import { updateText } from "@/components/ParcelTrack";
import { useAppState } from "@/data";
import { buyerView, type BuyerView } from "@/domain";
import { showTrackingNumber } from "@/domain/trackingNumber";
import { OneBrowserNote } from "@/features/tracking/OneBrowserNote";
import { formatBox, parcelStatus, plural, useLang } from "@/i18n";
import { Button, Divider, EmptyState, Facts, Ltr, Row, Stack, Text } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { Brand } from "@/ui/identity";
import "@/ui/tracking-summary.css";
import { Alerts, Service } from "./Service";
import { Replies } from "./Replies";
import { next, stops, words } from "./strings";

export function BuyerScreen({ token }: { token: string }) {
  const view = buyerView(useAppState(), token);
  const { t, say, lang } = useLang();
  const desktop = useDesktop();

  return (
    <main className="ui-tracking-page mx-auto flex max-w-xl flex-col gap-3 px-3 pb-6 pt-3">
      <header className="ui-highlight ui-tracking-summary">
        <Row className="justify-between">
          <Brand label={t(words.brand)} />
          <LanguageToggle />
        </Row>
        {view && <CurrentStatus view={view} />}
      </header>
      {view ? (
        <Stack gap={3} key={token}>
          <Row className="px-1">
            {desktop && <Icon name="parcel" size="large" />}
            <Stack className="flex-1" gap={0}>
              <Text as="h1" size="lead" strong><bdi>{t(view.shopName)}</bdi></Text>
              <Text tone="muted">{formatBox(view, lang)}</Text>
            </Stack>
            <Text tone="muted"><Ltr className="whitespace-nowrap">{showTrackingNumber(view.trackingNumber)}</Ltr></Text>
          </Row>
          {desktop && <div className="ui-tracking-actions grid grid-cols-2 gap-2">
            <Button href="#tracking" variant="secondary" icon={<Icon name="parcelSearch" />}>{t(words.track)}</Button>
            <Button href="#support" variant="secondary" icon={<Icon name="message" />}>{t(words.contact)}</Button>
          </div>}
          <Stack gap={2}>
            <Facts items={[
              { key: "address", label: t(words.destination), value: (
                <Row gap={2}><span>{t(view.locality)}</span><bdi>{say(view.landmark)}</bdi></Row>
              ) },
            ]} />
            {desktop && <Payment view={view} />}
          </Stack>
          {desktop && <Alerts view={view} />}
          <Replies view={view} />
          <Divider />
          <History view={view} desktop={desktop} />
          {!desktop && <>
            <Disclosure title={t(words.paymentDetails)}>
              <Payment view={view} />
            </Disclosure>
            <Alerts view={view} />
          </>}
          <Service view={view} />
        </Stack>
      ) : <EmptyState title={t(words.unavailable)} detail={t(words.check)} action={<OneBrowserNote />} />}
    </main>
  );
}

function CurrentStatus({ view }: { view: BuyerView }) {
  const { t, lang } = useLang();
  const { status, onHold, stopsAhead, track } = view;
  const moving = status === "out_for_delivery" || status === "picked_up";
  const update = moving && !onHold && track.findLast(step => step.at !== null)?.update;
  const delivered = track.findLast(step => step.type === "delivered");
  const original = onHold || status === "attempt_failed" || view.reply.state === "reschedule_requested"
    || status === "returning" || status === "returned" || status === "cancelled";

  return (
    <Stack gap={3} aria-live="polite" aria-atomic="true">
      <Stack gap={1}>
        <Text as="p" className="ui-tracking-status" size="display" strong>
          {t(onHold ? words.paused : parcelStatus[status])}
        </Text>
        {stopsAhead !== null && !onHold && (
          <Text size="lead" strong>{stopsAhead === 0 ? t(next) : plural(stopsAhead, stops, lang)}</Text>
        )}
        {update && <Text>{updateText(update, lang)}</Text>}
      </Stack>
      <dl className="ui-tracking-facts">
        <div>
          <dt>{t(!delivered && original && view.window ? words.original : words.window)}</dt>
          <dd>{delivered?.at ? <When at={delivered.at} /> : <WindowText window={view.window} />}</dd>
        </div>
        <div>
          <dt>{t(delivered || !view.balanceAgorot ? words.balance : words.due)}</dt>
          <dd><Money agorot={view.balanceAgorot} /></dd>
        </div>
      </dl>
    </Stack>
  );
}

function Payment({ view }: { view: BuyerView }) {
  const { t } = useLang();
  return (
    <>
      <PriceSummary buyer={view} />
      {!!view.paidAgorot && <Facts items={[
        { key: "paid", label: t(words.paid), value: <Money agorot={view.paidAgorot} /> },
        ...(view.refundedAgorot ? [
          { key: "refund", label: t(words.refund), value: <Money agorot={view.refundedAgorot} /> },
        ] : []),
      ]} />}
    </>
  );
}

function History({ view, desktop }: { view: BuyerView; desktop: boolean }) {
  const { t } = useLang();
  const at = view.track.findLast(step => step.at !== null)?.at;
  return (
    <Stack gap={2} id="tracking" tabIndex={-1}>
      <Row className="justify-between" gap={1}>
        <Text as="h2" size="lead" strong>{t(words.history)}</Text>
        {desktop ? at && <Text tone="muted" size="small">{t(words.updated)} <When at={at} /></Text>
          : <Button href="#support" variant="quiet">{t(words.contact)}</Button>}
      </Row>
      {view.track.length ? <ParcelTrack events={view.track} parcelStatus={view.status} />
        : <EmptyState title={t(words.noEvents)} />}
    </Stack>
  );
}
