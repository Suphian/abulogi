import { useEffect, useMemo, useState } from "react";
import { shopNoticesFor, type ShopNotice } from "@/domain/shopNotices";
import { useActor, useAppState, useCurrentUser, useNow } from "./hooks";
import { storedItem } from "./storage";

/** Remember displayed notices across navigation, reloads and tabs. */
export function useShopNotices(userId: string, show: (message: ShopNotice, signal: AbortSignal) => void) {
  const state = useAppState();
  const actor = useActor();
  const now = useNow();
  const shopId = useCurrentUser()?.shopId;
  const seen = useMemo(() => storedItem(() => window.localStorage, "abulogi.shopNotices." + userId,
    (value): value is string[] => Array.isArray(value) && value.every(id => typeof id === "string")), [userId]);
  const [visible] = useState(() => new Map<string, AbortController>());

  useEffect(() => () => {
    for (const controller of visible.values()) controller.abort();
    visible.clear();
  }, [userId, shopId, visible]);

  useEffect(() => {
    if (!shopId) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const notices = shopNoticesFor(state, actor, now);
      const ids = new Set(notices.map(message => message.id));
      for (const [id, controller] of visible) {
        if (!ids.has(id)) {
          controller.abort();
          visible.delete(id);
        }
      }
      const previous = seen.read();
      // Don't replay historical updates from the demo on first sign-in.
      if (!previous) return seen.write([...ids]);
      // A route can temporarily stop fitting. The same reminder is still the same notice.
      const known = new Set(previous);
      const fresh = notices.filter(message => !known.has(message.id));
      if (!fresh.length) return;
      seen.write([...previous, ...fresh.map(message => message.id)]);
      for (const message of fresh) {
        const controller = new AbortController();
        visible.set(message.id, controller);
        show(message, controller.signal);
      }
    });
    return () => { cancelled = true; };
  }, [actor, now, seen, shopId, show, state, visible]);
}
