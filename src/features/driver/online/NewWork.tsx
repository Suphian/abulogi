"use client";

import { useEffect, useRef, useState } from "react";
import { useOffers } from "@/data/offerAlerts";
import { wasTaken, useActor, useNow, useRun } from "@/data";
import { emptyFilters, matchesOffer, sortOffers, type OfferSort } from "@/domain/offerFilters";
import { Filters } from "./Filters";
import type { DriverOffer } from "@/domain";
import { useLang } from "@/i18n";
import { Card, Text } from "@/ui";
import { OfferCard } from "./OfferCard";
import { words } from "./strings";

/** True for a moment after the cards change. */
function useMoving(cards: string) {
  const [settled, setSettled] = useState(cards);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(cards), 400);
    return () => window.clearTimeout(timer);
  }, [cards]);
  return settled !== cards;
}

export function NewWork({ onLocation }: { onLocation?: () => void }) {
  const { t } = useLang();
  const run = useRun();
  const actor = useActor();
  const all = useOffers();
  const now = useNow();
  const [filters, setFilters] = useState(emptyFilters);
  const [order, setOrder] = useState<OfferSort>("recommended");
  const offers = sortOffers(all.filter(offer => matchesOffer(offer, filters, now)), order, now);
  const moving = useMoving(offers.map(offer => offer.id).join());
  const section = useRef<HTMLElement>(null);

  function answer({ parcelIds, terms }: DriverOffer, type: "acceptOffer" | "passOffer") {
    run({ type, parcelIds, terms }, {
      success: type === "acceptOffer" ? words.added : undefined,
      failure: (_, field) => field === "offer_changed" ? words.changed
        : wasTaken(actor, parcelIds) ? words.taken : words.gone,
    });
    section.current?.focus({ preventScroll: true });
  }

  return (
    <section ref={section} tabIndex={-1} aria-label={t(words.title)}>
      {/* A disappearing offer must never turn a double tap into another acceptance. */}
      <Filters offers={all} count={offers.length} value={filters} change={setFilters}
        order={order} setOrder={setOrder} onLocation={onLocation} />
      {moving && <div className="fixed inset-0 z-50 touch-manipulation" />}
      {offers.length ? (
        <ul role="list" className="ui-offer-list">
          {offers.map(offer => (
            <li key={offer.id}>
              <OfferCard offer={offer} onAnswer={type => answer(offer, type)} />
            </li>
          ))}
        </ul>
      ) : (
        <Card className="grid gap-4 py-4">
          <Text size="lead" role="status">{t(all.length ? words.noMatch : words.none)}</Text>
        </Card>
      )}
    </section>
  );
}
