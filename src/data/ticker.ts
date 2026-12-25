"use client";

import { useEffect, useState } from "react";

export function watchRouteTimer(tick: () => void) {
  let timer: number | undefined;
  function watch() {
    window.clearInterval(timer);
    if (document.visibilityState === "visible") {
      timer = window.setInterval(tick, 1000);
    }
  }
  watch();
  document.addEventListener("visibilitychange", watch);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", watch);
  };
}

/** Seconds spent looking at this map. No commands, shared clock or storage. */
export function useRouteTicker(active: boolean) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (active) return watchRouteTimer(() => setSeconds(value => value + 1));
  }, [active]);
  return seconds;
}
