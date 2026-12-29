"use client";

import { useState } from "react";
import { Disclosure, FragileMark, MapLink, Money, PhoneLink, When, WindowText } from "@/components";
import { PackagePhoto } from "@/components/PackagePhoto";
import { RunMap } from "@/components/RunMap";
import { PlaceLook, placeMap } from "@/components/PickupPlace";
import { useActor, useAppState } from "@/data";
import { pickupOf, shopsFor } from "@/domain";
import { formatBox, useLang } from "@/i18n";
import { Field, Ltr, Row, Select, Stack, Text } from "@/ui";
import { ContactActions, recipientChat } from "../contact/ContactActions";
import { DeliveryLocation } from "../contact/DeliveryLocation";
import { DeliveryLink } from "./DeliveryLink";
import type { DriverDay } from "./driver";
import { Failure } from "./Failure";
import { Move, StopAction } from "./Move";
import { nextStopWords as next } from "./nextStopWords";
import { nextVisit, outstanding } from "./route";
import { words } from "./strings";
import { Updates } from "./Updates";

export function NextStop({ day, map, secondary, selecting }: {
  day: DriverDay; map: boolean; secondary?: boolean; selecting: boolean;
}) {
  const { run, sections } = day;
  const { t, say, lang } = useLang();
  const state = useAppState();
  const actor = useActor();
  const [follow, setFollow] = useState(false);
  const [photoId, setPhotoId] = useState("");
  const visit = nextVisit(sections);
  if (!visit) return null;
  const { parcels, kind } = visit;
  const parcel = parcels[0];
  const forPhoto = parcels.find(p => p.id === photoId) ?? parcel;
  const { buyer, window } = parcel;
  const shop = shopsFor(state, actor).find(s => s.id === parcel.shopId);
  const pickup = kind === "shop" && sections.pickups[0];
  const toShop = kind === "shop" || parcel.status === "returning";
  const stop = toShop ? pickupOf(state, parcel) : null;
  const phone = toShop ? shop?.phone : undefined;
  const chat = toShop ? undefined : recipientChat(state, actor, parcel.id);
  const task = pickup ? next.pickup : toShop ? next.return : next.delivery;
  const name = stop ? t(shop?.name ?? stop.name) : say(buyer.name);
  const address = stop
    ? [t(stop.name) !== name && t(stop.name), stop.locality && t(stop.locality), say(stop.landmark)]
    : [t(buyer.locality), say(buyer.landmark)];
  // A delivery deadline belongs to the customer, never to the return trip.
  const timing = pickup ? parcel.pickupAt && <When at={parcel.pickupAt} /> : toShop ? null
    : window?.day === run.day ? t(next.by, { time: window.to }) : <WindowText window={window} />;
  const fragile = parcels.filter(p => p.fragile);
  const due = outstanding(parcel);
  const tools = !secondary && !selecting && <>
    {!toShop && <Failure key={"failure-" + parcel.id} parcel={parcel} />}
    {stop && <PlaceLook place={stop} />}
    {parcels.length > 1 && <Field label={t(words.photoParcel)}>
      <Select value={forPhoto.id} onChange={event => setPhotoId(event.currentTarget.value)}
        options={parcels.map(p => ({ value: p.id, label: `\u2066${p.id}\u2069 · ${formatBox(p, lang)}` }))} />
    </Field>}
    <PackagePhoto key={forPhoto.id} parcel={forPhoto} driver />
    <Updates parcels={run.deliveries} route />
  </>;
  return (
    <div className={map ? "ui-next-task grid lg:grid-cols-2" : "ui-next-task"}>
      {map && <div className="order-last lg:order-first [--ui-map-height:min(51vw,22svh)] lg:[--ui-map-height:18rem]">
        <RunMap runs={[run]} selected={follow ? day.driverId : null} onSelect={() => setFollow(!follow)} />
      </div>}
      <div className="min-w-0">
        <Stack gap={3} className="px-4 py-3">
          <Row gap={2} className="justify-between" aria-live="polite" aria-atomic="true">
            <Text as="h2" size="title" strong>{t(task)}</Text>
            {timing && <Text>{timing}</Text>}
          </Row>
          <Stack gap={1}>
            <Text size="lead" strong><bdi>{name}</bdi></Text>
            <Text size="lead"><bdi>{address.filter(Boolean).join(" · ")}</bdi></Text>
          </Stack>
          <ContactActions key={"contact-" + parcel.id} chat={chat} className="flex flex-wrap gap-2 *:grow">
            {phone && <PhoneLink phone={phone}>{t(words.call)}</PhoneLink>}
            {stop ? <MapLink directions {...placeMap(stop, { t, say })}>{t(words.navigate)}</MapLink>
              : <DeliveryLink buyer={buyer} />}
          </ContactActions>
          {chat?.location && <DeliveryLocation chat={chat} />}
          {(parcels.length === 1 || fragile.length > 0 || (pickup && pickup.collected > 0)) && <Row gap={2}>
            {pickup && pickup.collected > 0 &&
              <Text strong>{t(words.progress, { n: pickup.collected, total: pickup.total })}</Text>}
            {parcels.length === 1 && <Text>
              <Ltr>{parcel.id}</Ltr> · {formatBox(parcel, lang)}
            </Text>}
            {fragile.length > 0 && <FragileMark />}
            {parcels.length > 1 && fragile.map(p => <Ltr key={p.id}>{p.id}</Ltr>)}
          </Row>}
          {!toShop && <Row gap={2} className="justify-between">
            <Text strong size="title">{due
              ? <>{t(words.collect)} <Money agorot={due} /></> : t(words.paid)}</Text>
            <Text>{t(words.earn)} <Money agorot={day.earnings.byParcel.get(parcel.id) ?? 0} /></Text>
          </Row>}
          {!selecting && (pickup
            ? <Move action="markPickedUp" parcels={parcels} secondary={secondary} />
            : <StopAction key={parcel.id} parcel={parcel} secondary={secondary} />)}
          {tools && <Disclosure key={"tools-" + parcel.id} title={t(words.moreActions)}>{tools}</Disclosure>}
        </Stack>
      </div>
    </div>
  );
}
