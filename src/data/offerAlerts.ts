import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { freshOffers, useActor, useAppState, useCurrentUser, useNow } from "./hooks";
import { storedItem } from "./storage";
import { watchRouteTimer } from "./ticker";

// Notification preferences belong to this browser and driver, never to dispatch.
export function useOfferAlerts() {
  const id = useCurrentUser()?.id;
  const preference = useMemo(() => {
    const key = "abulogi.offerAlerts." + id;
    const item = storedItem(() => window.localStorage, key, (v): v is boolean => typeof v === "boolean");
    return {
      read: () => item.read() ?? false,
      subscribe(update: () => void) {
        window.addEventListener("storage", update);
        window.addEventListener(key, update);
        return () => {
          window.removeEventListener("storage", update);
          window.removeEventListener(key, update);
        };
      },
      write(enabled: boolean) {
        item.write(enabled);
        window.dispatchEvent(new Event(key));
      },
    };
  }, [id]);
  return [useSyncExternalStore(preference.subscribe, preference.read, () => false), preference.write] as const;
}

export function useOffers(enabled = true) {
  const state = useAppState();
  const actor = useActor();
  const minute = useNow();
  const [now, setNow] = useState(minute);
  useEffect(() => {
    if (!enabled) return;
    const look = () => setNow(new Date());
    const timer = window.setTimeout(look);
    let seconds = 0;
    const stop = watchRouteTimer(() => { if (++seconds % 5 === 0) look(); });
    return () => { window.clearTimeout(timer); stop(); };
  }, [enabled, state, minute]);
  return useMemo(() => enabled ? freshOffers(state, actor, now) : [], [enabled, state, actor, now]);
}

export function useOfferNotices(show: (signal: AbortSignal) => void) {
  const [enabled] = useOfferAlerts();
  const offers = useOffers(enabled);
  const seen = useRef<Set<string> | null>(null);
  const alert = useRef<AbortController | null>(null);
  useEffect(() => () => alert.current?.abort(), []);
  useEffect(() => {
    const ids = new Set(offers.flatMap(offer => offer.parcelIds));
    const previous = seen.current;
    seen.current = enabled ? ids : null;
    if (!ids.size) alert.current?.abort();
    // No replay on sign-in or unmuting. Bundled and single offers share IDs.
    if (!previous || ![...ids].some(id => !previous.has(id))) return;
    alert.current?.abort();
    alert.current = new AbortController();
    show(alert.current.signal);
  }, [enabled, offers, show]);
}
