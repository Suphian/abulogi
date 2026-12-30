import { useMemo, useSyncExternalStore } from "react";
import { storedItem } from "./storage";

function preference(userId: string) {
  const key = "abulogi.shopAlerts." + userId;
  const item = storedItem(() => window.localStorage, key, (v): v is boolean => typeof v === "boolean");
  function read() {
    if (!window.isSecureContext || !window.Notification || !navigator.serviceWorker ||
        !window.ServiceWorkerRegistration?.prototype.showNotification) return "unsupported";
    if (Notification.permission === "denied") return "blocked";
    return Notification.permission === "granted" && item.read() ? "on" : "off";
  }
  function save(enabled: boolean) {
    if (!item.save(enabled, undefined, true)) throw new Error();
    window.dispatchEvent(new Event(key));
  }
  return {
    read,
    subscribe(update: () => void) {
      const events = [key, "focus", "storage", "pageshow"];
      for (const event of events) window.addEventListener(event, update);
      return () => { for (const event of events) window.removeEventListener(event, update); };
    },
    async change(enabled: boolean) {
      if (!enabled) return save(false);
      if (Notification.permission !== "granted" && await Notification.requestPermission() !== "granted") {
        save(false);
        return;
      }
      await navigator.serviceWorker.register("/shop-alerts.js");
      await navigator.serviceWorker.ready;
      save(true);
    },
  };
}

export function useShopAlerts(userId: string) {
  const pref = useMemo(() => preference(userId), [userId]);
  const status = useSyncExternalStore(pref.subscribe, pref.read, () => "off" as const);
  return { status, change: pref.change };
}

export async function notifyShop(userId: string, title: string, body: string, signal: AbortSignal) {
  const pref = preference(userId);
  if (pref.read() !== "on") return;
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration?.active || signal.aborted || pref.read() !== "on") return;
  await registration.showNotification(title, {
    body, icon: "/apple-touch-icon.png", data: { source: window.location.href },
  });
}
