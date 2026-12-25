"use client";

import { MapLink, Money, PersonLinks, RunMap, WindowText } from "@/components";
import { useActor, useAppState } from "@/data";
import { shopsFor } from "@/domain";
import { useLang } from "@/i18n";
import { Divider, Facts, Ltr, Row, Stack, Text } from "@/ui";
import type { DriverDay } from "./driver";
import { Move, StopAction } from "./Move";
import { nextVisit, outstanding } from "./route";
import { words } from "./strings";
import { Updates } from "./Updates";

export function NextStop({ day, map, secondary }: { day: DriverDay; map: boolean; secondary: boolean }) {
  const { run, sections } = day;
  const { t } = useLang();
  const state = useAppState();
  const actor = useActor();
  const visit = nextVisit(run, sections);
  if (!visit) return null;
  const { parcels, kind } = visit;
  const parcel = parcels[0];
  const { buyer, window } = parcel;
  const shop = shopsFor(state, actor).find(s => s.id === parcel.shopId);
  const pickup = kind === "shop" && sections.pickups[0];
  const hub = kind === "hub" || kind === "depart";
  const toShop = kind === "shop" || parcel.status === "returning";
  const place = hub ? state.settings.hub : toShop && shop ? shop : { name: buyer.locality, at: buyer.mapPin };
  const phone = hub ? null : toShop ? shop?.phone : buyer.phone;
  const title = pickup ? t(pickup.total === 1 ? words.pickupOne : pickup.total === 2 ? words.pickupTwo
    : words.pickupTitle, { count: pickup.total, shop: t(pickup.shop.name) }) : t(place.name);
  const facts = [
    { key: "parcel", label: t(parcels.length > 1 ? words.parcels : words.parcel),
      value: parcels.length > 1 ? parcels.length : <Row gap={2}>
        <bdi>{parcel.contents}</bdi><Text size="small" tone="muted"><Ltr>{parcel.id}</Ltr></Text>
      </Row> },
    ...(hub ? [{ key: "step", label: t(words.next), value: t(kind === "hub" ? words.toHub : words.fromHub) }]
      : toShop && shop ? [{ key: "address", label: t(words.address), value: t(shop.address) }]
      : [
        { key: "collect", label: t(words.collect), value: outstanding(parcel)
          ? <Text strong><Money agorot={outstanding(parcel)} /></Text> : t(words.paid) },
        { key: "landmark", label: t(words.landmark), value: <bdi>{buyer.landmark}</bdi> },
      ]),
  ];
  return (
    <div className={map ? "grid lg:grid-cols-2" : "mx-auto max-w-2xl"}>
      {map && (
        <div className="[--ui-map-height:min(51vw,24svh)] lg:[--ui-map-height:18rem]">
          <RunMap runs={[run]} selected={day.driverId} />
        </div>
      )}
      <div className="min-w-0">
        <Stack gap={3} className="px-4 pt-2 pb-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <Text as="h2" size="title" strong>{title}</Text>
              <Text size="small" tone="muted">
                {pickup ? t(words.progress, { n: pickup.collected, total: pickup.total })
                  : hub ? t(words.next) : window?.day === run.day ? t(words.nextBy, { time: window.to })
                  : <WindowText window={window} />}
              </Text>
              {!toShop && !hub && <Text as="div"><bdi>{buyer.name}</bdi></Text>}
            </div>
            {phone && <PersonLinks phone={phone} />}
          </div>
          <Facts items={facts} />
        </Stack>
        <Divider />
        <Stack gap={2} className="px-4 py-2">
          <Row gap={1} className="justify-between">
            <MapLink pin={place.at} place={toShop && shop ? t(shop.address)
              : hub ? t(place.name) : t(buyer.locality) + " " + buyer.landmark}>{t(words.maps)}</MapLink>
            <Updates parcels={run.deliveries} route />
          </Row>
          {kind === "stop" ? <StopAction parcel={parcel} secondary={secondary} /> :
            <Move action={kind === "shop" ? "markPickedUp" : kind === "hub" ? "arriveAtHub" : "startDelivery"}
              parcels={parcels} secondary={secondary} />}
        </Stack>
      </div>
    </div>
  );
}
