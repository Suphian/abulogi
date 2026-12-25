import { afterEach, expect, it, vi } from "vitest";
import { watchRouteTimer } from "./ticker";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("counts visible seconds only and stops on unmount", () => {
  vi.useFakeTimers();
  const tab = Object.assign(new EventTarget(), { visibilityState: "visible" });
  vi.stubGlobal("document", tab);
  vi.stubGlobal("window", { setInterval, clearInterval });
  const tick = vi.fn();
  const stop = watchRouteTimer(tick);
  vi.advanceTimersByTime(2100);
  expect(tick).toHaveBeenCalledTimes(2);
  tab.visibilityState = "hidden";
  tab.dispatchEvent(new Event("visibilitychange"));
  vi.advanceTimersByTime(30_000);
  expect(tick).toHaveBeenCalledTimes(2);
  tab.visibilityState = "visible";
  tab.dispatchEvent(new Event("visibilitychange"));
  vi.advanceTimersByTime(1000);
  expect(tick).toHaveBeenCalledTimes(3);
  stop();
  tab.dispatchEvent(new Event("visibilitychange"));
  expect(vi.getTimerCount()).toBe(0);
});
