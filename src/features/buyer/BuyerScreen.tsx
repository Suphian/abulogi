"use client";

import type { ReactNode } from "react";
import { LanguageToggle, Money, PackageLocation, ParcelTrack, When } from "@/components";
import { updateText } from "@/components/ParcelTrack";
import { words as shared } from "@/components/strings";
import { useActor, useAppState, useNow } from "@/data";
import { buyerView, dayOf, type BuyerView } from "@/domain";
import { driverChatsFor } from "@/domain/driverChat";
import { expectedArrival, whereabouts } from "@/domain/whereabouts";
import { formatDay, parcelSize, parcelStatus, useLang } from "@/i18n";
import { EmptyState, Facts, Ltr, Row, Stack, Text } from "@/ui";
import { showTrackingNumber } from "@/domain/trackingNumber";
import { OneBrowserNote } from "@/features/tracking/OneBrowserNote";
import { Brand } from "@/ui/identity";
import "@/ui/tracking-summary.css";
import { DriverCard } from "../contact/DriverCard";
import { Alerts, Service } from "./Service";
import { Replies } from "./Replies";
import { words } from "./strings";

export function BuyerScreen({ token }: { token: string }) {
  const state = useAppState();
  const now = useNow();
  const view = buyerView(state, token);
  const where = view && whereabouts(state, view.parcelId, "live", now);
  const { t } = useLang();

  return (
    <main className="ui-tracking-page mx-auto flex max-w-xl flex-col gap-4 px-3 pb-6 pt-3">
      <header className="ui-highlight ui-tracking-summary">
        <Row className="justify-between">
          <Brand label={t(words.brand)} />
          <LanguageToggle />
        </Row>
        {view && <CurrentStatus view={view} />}
      </header>
      {view && where ? (
        <Stack gap={4} key={token}>
          <PackageLocation where={where} />
          <DriverCard />
          <Replies view={view} />
          <Summary view={view} />
          <Stack gap={2}>
            <History view={view} />
            <Alerts view={view} />
            <Service view={view} />
          </Stack>
        </Stack>
      ) : <EmptyState title={t(words.unavailable)} detail={t(words.check)} action={<OneBrowserNote />} />}
    </main>
  );
}

function CurrentStatus({ view }: { view: BuyerView }) {
  const { t, lang } = useLang();
  const now = useNow();
  const state = useAppState();
  const chat = driverChatsFor(state, useActor()).find(c => c.kind === "driver");
  const arrival = expectedArrival(state, view.parcelId, now);
  const { status, onHold, latestUpdate, track } = view;
  const moving = status === "out_for_delivery" || status === "picked_up";
  const last = track.findLast(step => step.at !== null);
  const update = moving && !onHold && latestUpdate?.at === last?.at ? latestUpdate?.update : undefined;

  // A driver who says they are late knows better than the plan.
  const delayed = update?.kind === "running_late";
  // The driver's card says it first, until the recipient has read it there.
  const unread = chat?.unread ? chat.messages.findLast(m => !m.mine)?.update : undefined;

  let time: ReactNode = null;
  if (delayed) {
    time = updateText(update, lang);
  } else if (arrival?.late) {
    time = t(words.late);
  } else if (arrival) {
    const today = dayOf(now), tomorrow = dayOf(new Date(+now + 86_400_000));
    const day = arrival.day === today ? t(words.today) : arrival.day === tomorrow ? t(words.tomorrow) : formatDay(arrival.day, lang);
    time = t(words.arrives, { day, time: arrival.by });
  } else if (status === "delivered" || status === "returned" || status === "cancelled") {
    const end = track.findLast(step => step.type === status);
    time = end?.at && <When at={end.at} />;
  }

  return (
    <Stack gap={1} aria-live="polite">
      <span><Ltr>{showTrackingNumber(view.trackingNumber)}</Ltr></span>
      <Text as="h1" strong>{t(onHold ? words.paused : parcelStatus[status])}</Text>
      {time && <Text size="lead" strong>{time}</Text>}
      {update && !delayed && update.kind !== unread?.kind && <span>{updateText(update, lang)}</span>}
    </Stack>
  );
}

function Summary({ view }: { view: BuyerView }) {
  const { t, say } = useLang();
  return (
    <Stack gap={3}>
      <Facts items={[
        { key: "shop", label: t(shared.shop), value: <bdi>{t(view.shopName)}</bdi> },
        { key: "size", label: t(words.size), value: t(parcelSize[view.size]) },
        // SLOT, weight: <Weight grams={view.weightGrams} /> goes here, once shops can enter it.
        { key: "address", label: t(words.destination), value: (
          <Row gap={2}><span>{t(view.locality)}</span><bdi>{say(view.landmark)}</bdi></Row>
        ) },
      ]} />
      <Price view={view} />
    </Stack>
  );
}

function Price({ view }: { view: BuyerView }) {
  const { t } = useLang();
  const { status, payment, paidAgorot, balanceAgorot, refundedAgorot } = view;
  // Nobody pays at the door for a package that is not coming.
  const coming = !["returning", "returned", "cancelled"].includes(status) && view.reply.state !== "refused";
  const rows = [
    ...(coming ? [
      { key: "item", label: t(words.item), value: payment === "prepaid" ? t(words.itemPaid) : <Money agorot={view.itemAgorot} /> },
      { key: "delivery", label: t(words.delivery), value: <Money agorot={view.feeAgorot} /> },
      { key: "total", label: t(words.total), value: <>
        <Text strong><Money agorot={view.amountDueAgorot} /></Text>{!paidAgorot && !!balanceAgorot && <> {t(words.atDoor)}</>}
      </> },
    ] : []),
    ...(paidAgorot ? [{ key: "paid", label: t(words.paid), value: <Money agorot={paidAgorot} /> }] : []),
    ...(paidAgorot && balanceAgorot ? [
      { key: "balance", label: t(words.balance), value: <Text strong><Money agorot={balanceAgorot} /></Text> },
    ] : []),
    ...(refundedAgorot ? [{ key: "refund", label: t(words.refund), value: <Money agorot={refundedAgorot} /> }] : []),
  ];
  return rows.length ? <Facts items={rows} /> : null;
}

function History({ view }: { view: BuyerView }) {
  const { t } = useLang();
  return (
    <details className="ui-alerts">
      <summary>{t(words.history)}</summary>
      {view.track.length ? <ParcelTrack events={view.track} parcelStatus={view.status} />
        : <EmptyState title={t(words.noEvents)} />}
    </details>
  );
}
