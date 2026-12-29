"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { words as shared } from "@/components/strings";
import { useActor, useAppState, useCurrentUser, useNow, useRun } from "@/data";
import { watchRouteTimer } from "@/data/ticker";
import { offersFor, type DriverOffer } from "@/domain";
import { offerTaken } from "@/domain/online";
import { plural, useLang } from "@/i18n";
import { Button, Card, Switch, Text } from "@/ui";
import { OfferCard } from "./OfferCard";
import { jobs, words } from "./strings";

/** Who sees which work can change with time alone, so look again every few
 * seconds. Only the cards draw again, not the map and the stops below them. */
function useOffers() {
  const state = useAppState();
  const actor = useActor();
  const minute = useNow();
  const online = !!useCurrentUser()?.online;
  const [now, setNow] = useState(minute);
  useEffect(() => {
    if (!online) return;
    const look = () => setNow(new Date());
    const first = window.setTimeout(look);
    let seconds = 0;
    const stop = watchRouteTimer(() => { if (++seconds % 5 === 0) look(); });
    return () => {
      window.clearTimeout(first);
      stop();
    };
  }, [online, state, minute]);
  return useMemo(() => offersFor(state, actor, now), [state, actor, now]);
}

/** True for a moment after the cards change. */
function useMoving(cards: string) {
  const [settled, setSettled] = useState(cards);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(cards), 400);
    return () => window.clearTimeout(timer);
  }, [cards]);
  return settled !== cards;
}

/** The driver's own switch, and the work they can take while it is on. */
export function NewWork({ busy, main, onOnline }: {
  /** A stop is waiting. Keep it in sight below the best card. */
  busy: boolean;
  /** Nothing else on the screen is waiting for a tap. */
  main: boolean;
  onOnline(): void;
}) {
  const { t, lang } = useLang();
  const run = useRun();
  const actor = useActor();
  const online = !!useCurrentUser()?.online;
  const offers = useOffers();
  const [all, setAll] = useState(false);
  const shown = busy && !all ? offers.slice(0, 1) : offers;
  const moving = useMoving(shown.map(offer => offer.id).join());
  // A shipment can be on a card of its own and part of a longer trip.
  const waiting = new Set(offers.flatMap(offer => offer.parcelIds)).size;
  const section = useRef<HTMLElement>(null);
  const note = useId();

  function answer({ parcelIds, terms }: DriverOffer, type: "acceptOffer" | "passOffer") {
    const result = run({ type, parcelIds, terms }, {
      success: type === "acceptOffer" ? words.added : undefined,
      failure: (latest, field) => field === "offer_changed" ? words.changed
        : offerTaken(latest, actor, parcelIds) ? words.taken : words.gone,
    });
    if (!result.ok && result.error.field === "offer_changed") setAll(true);
    section.current?.focus({ preventScroll: true });
  }

  return (
    <section ref={section} tabIndex={-1} aria-label={t(words.title)}>
      {/* When a card comes or goes, everything on the page can slide under the finger.
          This clear sheet catches the second half of a double tap. */}
      {moving && <div className="fixed inset-0 z-50 touch-manipulation" />}
      <Card className="flex items-center gap-3 py-2">
        {/* The words say how it is set. The name stays the same for a screen reader. */}
        <div className="w-40 shrink-0">
          <Switch label={t(online ? shared.online : shared.offline)} aria-label={t(shared.online)} aria-describedby={note}
            checked={online} onChange={event => {
              const on = event.currentTarget.checked;
              if (run({ type: "setOnline", online: on }).ok && on) onOnline();
            }} />
        </div>
        <Text size="small" tone="muted" role="status" id={note}>
          {waiting ? plural(waiting, jobs, lang) : t(online ? words.none : words.offline)}
        </Text>
      </Card>
      <ul role="list">
        {shown.map(offer => (
          <li key={offer.id}>
            <OfferCard offer={offer} main={main && offers.length === 1} onAnswer={type => answer(offer, type)} />
          </li>
        ))}
      </ul>
      {busy && offers.length > 1 && <Card className="-mt-px grid py-1">
        <Button variant="quiet" aria-expanded={all} onClick={() => setAll(!all)}>
          {t(all ? words.showLess : words.showAll)}
        </Button>
      </Card>}
    </section>
  );
}
