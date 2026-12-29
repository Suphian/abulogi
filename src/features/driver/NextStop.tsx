"use client";

import { useState } from "react";
import { Disclosure, FragileMark, MapLink, Money, PhoneLink, RunMap, WindowText } from "@/components";
import { PackagePhoto } from "@/components/PackagePhoto";
import { placeFacts, placeLabel, PlaceLook, placeMap } from "@/components/PickupPlace";
import { useActor, useAppState } from "@/data";
import { pickupOf, shopsFor } from "@/domain";
import { formatBox, useLang } from "@/i18n";
import { Divider, Facts, Field, Ltr, Row, Select, Stack, Text } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { ContactActions, recipientChat } from "../contact/ContactActions";
import type { DriverDay } from "./driver";
import { Failure } from "./Failure";
import { Move, StopAction } from "./Move";
import { nextVisit, outstanding } from "./route";
import { words } from "./strings";
import { Updates } from "./Updates";

export function NextStop({ day, map, secondary, selecting }: {
  day: DriverDay; map: boolean; secondary: boolean; selecting: boolean;
}) {
  const { run, sections } = day;
  const { t, say, lang } = useLang();
  const desktop = useDesktop();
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
  const title = pickup ? t(pickup.total === 1 ? words.pickupOne : pickup.total === 2 ? words.pickupTwo
    : words.pickupTitle, { count: pickup.total, shop: t(pickup.shop.name) }) : t(toShop && shop ? shop.name : buyer.locality);
  const contents = [
    { key: "parcel", label: t(parcels.length > 1 ? words.parcels : words.parcel),
      value: parcels.length > 1 ? parcels.length : <Row gap={2}>
        <span>{formatBox(parcel, lang)}</span><Text size="small" tone="muted"><Ltr>{parcel.id}</Ltr></Text>
      </Row> },
  ];
  const fragile = parcels.filter(p => p.fragile);
  const due = outstanding(parcel);
  const details = stop
    ? placeFacts(stop, { t, say }, placeLabel(parcel))
    : [
      { key: "collect", label: t(words.collect), value: due
        ? <Text strong><Money agorot={due} /></Text> : t(words.paid) },
      { key: "earn", label: t(words.earn), value: <Money agorot={day.earnings.byParcel.get(parcel.id) ?? 0} /> },
      ...(buyer.landmark ? [{ key: "landmark", label: t(words.landmark), value: <bdi>{say(buyer.landmark)}</bdi> }] : []),
    ];
  const photos = !secondary && !selecting && <>
    {stop && <PlaceLook place={stop} />}
    {parcels.length > 1 && <Field label={t(words.photoParcel)}>
      <Select value={forPhoto.id} onChange={event => setPhotoId(event.currentTarget.value)}
        options={parcels.map(p => ({ value: p.id, label: `\u2066${p.id}\u2069 · ${formatBox(p, lang)}` }))} />
    </Field>}
    <PackagePhoto key={forPhoto.id} parcel={forPhoto} driver />
  </>;
  const updates = <Updates parcels={run.deliveries} route />;
  return (
    <div className={map ? "grid lg:grid-cols-2" : "mx-auto max-w-2xl"}>
      <div hidden={!map} className="order-last lg:order-first [--ui-map-height:min(51vw,22svh)] lg:[--ui-map-height:18rem]">
        <RunMap runs={[run]} selected={follow ? day.driverId : null} onSelect={() => setFollow(!follow)} />
      </div>
      <div className="min-w-0">
        <Stack gap={2} className="px-4 pt-2 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-0 flex-1 basis-0">
              <Row gap={2}>
                <Text as="h2" size="title" strong>{title}</Text>
                {!toShop && <Text><bdi>{say(buyer.name)}</bdi></Text>}
              </Row>
              <Text size="small" tone="muted">
                {pickup ? t(words.progress, { n: pickup.collected, total: pickup.total })
                  : window?.day === run.day ? t(words.nextBy, { time: window.to })
                  : <WindowText window={window} />}
              </Text>
            </div>
            <ContactActions key={parcel.id} chat={chat} compact className="flex shrink-0 gap-2">
              {phone && <PhoneLink phone={phone}><span className="sr-only">{t(words.call)}</span></PhoneLink>}
              <MapLink directions {...stop ? placeMap(stop, { t, say }) : { pin: buyer.mapPin,
                place: t(buyer.locality) + " " + say(buyer.landmark) }}>
                <span className={phone || chat ? "sr-only" : undefined}>{t(words.navigate)}</span>
              </MapLink>
            </ContactActions>
          </div>
          {fragile.length > 0 && <Row gap={2}>
            <FragileMark />{(pickup ? pickup.total : parcels.length) > 1 && fragile.map(p => <Ltr key={p.id}>{p.id}</Ltr>)}
          </Row>}
          <Facts items={pickup ? details : [...contents, ...details]} />
          {desktop && photos}
        </Stack>
        {desktop && <Divider />}
        <Stack gap={2} className="px-4 pb-2 lg:pt-2">
          {desktop && updates}
          {selecting ? null : kind === "stop" ? <>
            <StopAction parcel={parcel} secondary={secondary} />
            {!secondary && <Failure key={parcel.id} parcel={parcel} />}
          </> :
            <Move action="markPickedUp"
              parcels={parcels} secondary={secondary} />}
          {!desktop && !secondary && !selecting && (
            <Disclosure key={parcel.id} title={t(words.moreActions)}>
              {photos}
              {updates}
            </Disclosure>
          )}
        </Stack>
      </div>
    </div>
  );
}
