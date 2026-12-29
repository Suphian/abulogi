"use client";

import { useId } from "react";
import { Money } from "@/components";
import { useAppState, useNow } from "@/data";
import type { DriverOffer, IsoTime, Text2 } from "@/domain";
import { stopsOn } from "@/domain/online";
import { parcelSize, plural, useLang } from "@/i18n";
import { Button, Card, Tag, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { moment, parcels, stops, words } from "./strings";

/** A time that has passed is as urgent as no time at all. */
function PickupTime({ at }: { at?: IsoTime }) {
  const { t, lang } = useLang();
  const now = useNow();
  if (!at || Date.parse(at) <= now.getTime()) return <Tag>{t(words.asap)}</Tag>;
  return <Tag><Icon name="calendar" size="small" /><span>{moment(at, now, lang)}</span></Tag>;
}

function Places({ label, names }: { label: Text2; names: string[] }) {
  const { t } = useLang();
  return (
    <>
      <dt><Text tone="muted">{t(label)}</Text></dt>
      <dd>{names.map((name, i) => <Text as="div" key={i}>{name}</Text>)}</dd>
    </>
  );
}

/** Everything a driver needs to say yes or no: the pay first, then the trip.
 * The customer stays hidden until they accept. */
export function OfferCard({ offer, main, onAnswer }: {
  offer: DriverOffer;
  main: boolean;
  onAnswer(type: "acceptOffer" | "passOffer"): void;
}) {
  const { t, lang } = useLang();
  const id = useId();
  const state = useAppState();
  const { parcelIds: { length: count }, pickups, dropoffs, addedKm } = offer;
  const [before, after] = t(count > 1 ? words.earnTotal : words.earn).split("{amount}");
  const facts = [
    ...(count > 1 ? [plural(count, parcels, lang), plural(stopsOn(state, offer), stops, lang)] : []),
    addedKm ? t(words.distance, { km: addedKm }) : t(words.sameTown),
    ...offer.sizes.map(size => t(parcelSize[size])),
  ];
  return (
    <Card className="-mt-px flex flex-wrap items-center gap-x-6 gap-y-3 py-3">
      <div className="grid min-w-0 grow-999 basis-56 gap-1" id={id}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Text as="h2" size="title" strong className="grow lg:grow-0">
            {before}<Money agorot={offer.payAgorot} />{after}
          </Text>
          <PickupTime at={offer.pickupAt} />
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
          <Places label={words.from} names={pickups.map(p => t(p.name) + " · " + t(p.town))} />
          <Places label={words.to} names={dropoffs.map(d => t(d.town))} />
        </dl>
        <Text as="p" size="small" tone="muted">{facts.join(" · ")}</Text>
      </div>
      <div className="flex grow basis-56 gap-2">
        <Button variant={main ? "primary" : "secondary"} className="flex-1" aria-describedby={id}
          onClick={() => onAnswer("acceptOffer")}>{count > 1 ? t(words.acceptAll, { count }) : t(words.accept)}</Button>
        <Button variant="quiet" className="flex-1" aria-describedby={id}
          onClick={() => onAnswer("passOffer")}>{t(words.reject)}</Button>
      </div>
    </Card>
  );
}
