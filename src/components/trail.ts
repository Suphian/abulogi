"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useLang } from "@/i18n";
import type { BackLink } from "@/ui";
import { pageAt, samePage } from "./navigation";
import { screens, words } from "./strings";

/** An address this tab showed earlier, and who was signed in. */
export type Stop = { url: string; user: string };

let viewer = "";
const watchers = new Set<() => void>();
const here = () => window.location.pathname + window.location.search;

// Every step in the tab's history carries the steps before it, so a back arrow is
// still right after a refresh, Back or Forward. Next drops what it does not know
// when it opens a page, so add it on the way in.
if (typeof window !== "undefined") {
  const { history } = window;
  const push = history.pushState.bind(history);
  const replace = history.replaceState.bind(history);
  const moved = () => queueMicrotask(() => watchers.forEach(update => update()));
  history.pushState = (data, unused, url) => {
    const trail = [...(history.state?.trail ?? []), { url: here(), user: viewer }].slice(-20);
    // Laptops scroll the list in a box. The browser only puts the window back.
    replace({ ...history.state, top: document.querySelector(".ui-work-scroll")?.scrollTop }, "");
    // When this file reloads in development, the newest copy's trail wins.
    push({ trail, ...data }, unused, url);
    moved();
  };
  history.replaceState = (data, unused, url) => {
    replace({ ...data, trail: history.state?.trail }, unused, url);
    moved();
  };
}

function watch(update: () => void) {
  watchers.add(update);
  return () => { watchers.delete(update); };
}

/**
 * The page before this one, and how many steps back it is. A page skips its own
 * filters and panels. A panel does not: it closes to the list it was opened from.
 */
export function cameFrom(trail: Stop[], url: string, user: string, panel = false) {
  const index = trail.findLastIndex(stop => panel ? stop.url !== url : !samePage(stop.url, url));
  const stop = trail[index];
  if (!stop || stop.user !== user || samePage(stop.url, url)) return;
  return { url: stop.url, steps: trail.length - index };
}

/** Answers where a back arrow leads: to where this person came from, or to the page above. */
export function useTrail(user: string) {
  const { t } = useLang();
  const state = useSyncExternalStore(watch, () => window.history.state, () => null);
  useEffect(() => {
    viewer = user;
    return () => { viewer = ""; };
  }, [user]);

  return (above?: string): BackLink | undefined => {
    const from = cameFrom(state?.trail ?? [], here(), user, !above);
    const href = from?.url ?? above;
    if (!href) return;
    const page = pageAt(href);
    return {
      href, label: page ? t(words.backTo, { page: t(screens[page]) }) : t(words.back),
      go: from && (() => window.history.go(-from.steps)),
    };
  };
}
