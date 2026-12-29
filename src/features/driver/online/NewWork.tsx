"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { words as shared } from "@/components/strings";
import { freshOffers, wasTaken, useActor, useAppState, useCurrentUser, useNow, useRun } from "@/data";
import { watchRouteTimer } from "@/data/ticker";
import type { DriverOffer } from "@/domain";
import { useLang } from "@/i18n";
import { Button, Card, Segments, Switch, Text } from "@/ui";
import { OfferCard } from "./OfferCard";
import { words } from "./strings";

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
  return useMemo(() => freshOffers(state, actor, now), [state, actor, now]);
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

export function OnlineSwitch({ onOnline }: { onOnline(): void }) {
  const { t } = useLang();
  const run = useRun();
  const online = !!useCurrentUser()?.online;
  return (
    <div className="w-36 shrink-0">
      <Switch label={t(online ? shared.online : shared.offline)} aria-label={t(shared.online)}
        checked={online} onChange={event => {
          const on = event.currentTarget.checked;
          if (run({ type: "setOnline", online: on }).ok && on) onOnline();
        }} />
    </div>
  );
}

/** Count distinct deliveries so a combined trip doesn't count its parcels twice. */
export function NewWork({ available, mine, tools, onOnline }: {
  available: boolean; mine: number; tools: ReactNode; onOnline(): void;
}) {
  const { t } = useLang();
  const router = useRouter();
  const run = useRun();
  const actor = useActor();
  const online = !!useCurrentUser()?.online;
  const offers = useOffers();
  const moving = useMoving(available ? offers.map(offer => offer.id).join() : "");
  const waiting = new Set(offers.flatMap(offer => offer.parcelIds)).size;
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
      {available && moving && <div className="fixed inset-0 z-50 touch-manipulation" />}
      <div className="flex items-center gap-2 px-4 pb-3">
        <div className="min-w-0 flex-1" aria-live="polite">
          <Segments full label={t(words.deliveries)} value={available ? "available" : "mine"}
            options={[
              { value: "mine", label: t(words.mine), count: mine },
              { value: "available", label: t(words.available), count: online ? waiting : undefined },
            ]}
            onChange={view => router.replace(view === "available" ? "/driver?view=available" : "/driver", { scroll: false })} />
        </div>
        {tools}
      </div>
      {available && (offers.length ? (
        <ul role="list" className="ui-offer-list">
          {offers.map(offer => (
            <li key={offer.id}>
              <OfferCard offer={offer} onAnswer={type => answer(offer, type)} />
            </li>
          ))}
        </ul>
      ) : (
        <Card className="grid gap-4 py-4">
          <Text size="lead" role="status">{t(online ? words.none : words.offline)}</Text>
          {!online && <Button size="large" full onClick={() => {
            if (run({ type: "setOnline", online: true }).ok) onOnline();
          }}>{t(words.goOnline)}</Button>}
        </Card>
      ))}
    </section>
  );
}
