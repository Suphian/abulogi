"use client";

import { useId } from "react";
import { Money } from "@/components";
import { useAppState, useNow } from "@/data";
import type { DriverOffer, IsoTime, Text2 } from "@/domain";
import { stopsOn } from "@/domain/online";
import { parcelSize, plural, useLang } from "@/i18n";
import { Button, Card, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { moment, parcels, stops, words } from "./strings";

/** A time that has passed is as urgent as no time at all. */
function PickupTime({ at }: { at?: IsoTime }) {
  const { t, lang } = useLang();
  const now = useNow();
  const scheduled = at && Date.parse(at) > now.getTime() ? at : undefined;
  return (
    <Text size="lead" strong className="inline-flex items-center gap-2">
      <Icon name={scheduled ? "calendar" : "clock"} />
      <span>{t(words.timing)}</span>
      {scheduled ? <time dateTime={scheduled}>{moment(scheduled, now, lang)}</time> : t(words.asap)}
    </Text>
  );
}

function Places({ label, icon, names }: { label: Text2; icon: "shop" | "pin"; names: string[] }) {
  const { t } = useLang();
  return (
    <>
      <dt>
        <Text size="lead" tone="muted" className="inline-flex items-center gap-2">
          <Icon name={icon} />
          {t(label)}
        </Text>
      </dt>
      <dd className="grid min-w-0 gap-1">
        {names.map((name, i) => <Text as="div" size="title" strong key={i}>{name}</Text>)}
      </dd>
    </>
  );
}

/** Everything a driver needs to say yes or no: the pay first, then the trip.
 * The customer stays hidden until they accept. */
export function OfferCard({ offer, onAnswer }: {
  offer: DriverOffer;
  onAnswer(type: "acceptOffer" | "passOffer"): void;
}) {
  const { t, lang } = useLang();
  const id = useId();
  const state = useAppState();
  const now = useNow();
  const { parcelIds: { length: count }, pickups, dropoffs, addedKm } = offer;
  const [before, after] = t(count > 1 ? words.earnTotal : words.earn).split("{amount}");
  const facts = [
    ...(count > 1 ? [plural(count, parcels, lang), plural(stopsOn(state, offer), stops, lang)] : []),
    ...offer.sizes.map(size => t(parcelSize[size])),
  ];
  return (
    <Card className="-mt-px grid gap-4 py-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-center lg:gap-8">
      <div id={id} className="grid min-w-0 gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <Text as="h2" size="display" strong>
            {before}<Money agorot={offer.payAgorot} />{after}
          </Text>
          <PickupTime at={offer.pickupAt} />
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-2">
          <Places icon="shop" label={words.from} names={pickups.map(p => t(p.name) + " · " + t(p.town))} />
          <Places icon="pin" label={words.to} names={dropoffs.map(d => t(d.town))} />
        </dl>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="grid gap-1">
            <Text tone="muted">{t(words.toPickup)}</Text>
            <Text strong>{offer.pickupKm == null ? t(words.missing) : t(words.distance, { km: offer.pickupKm })}</Text>
            {offer.simulatedLocation && <Text>{t(words.simulated)}</Text>}
          </div>
          <div className="grid gap-1">
            <Text tone="muted">{t(words.route)}</Text>
            <Text strong>{addedKm ? t(words.distance, { km: addedKm }) : t(words.sameTown)}</Text>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Text tone="muted">{t(words.delivery)}</Text>
          {offer.deliveryWindows?.length ? offer.deliveryWindows.map(w =>
            <Text strong key={w.day + w.from + w.to}>{moment(w.day, now, lang)} <bdi dir="ltr">{w.from}–{w.to}</bdi></Text>
          ) : <Text>{t(words.unset)}</Text>}
        </div>
        <Text as="p" size="lead" tone="muted">{facts.join(" · ")}</Text>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
        <Button size="large" icon={<Icon name="check" />} aria-describedby={id}
          onClick={() => onAnswer("acceptOffer")}>{count > 1 ? t(words.acceptAll, { count }) : t(words.accept)}</Button>
        <Button size="large" variant="secondary" aria-describedby={id}
          onClick={() => onAnswer("passOffer")}>{t(words.reject)}</Button>
      </div>
    </Card>
  );
}
