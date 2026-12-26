"use client";

import { useNow } from "@/data";
import { dayOf, type DriverUpdate, type Lang, type ParcelStatus, type Text2, type TrackEvent } from "@/domain";
import { driverUpdateKind, formatDay, formatTime, parcelEventType, translate, useLang } from "@/i18n";
import { Track, type TrackGroup, type TrackItem } from "@/ui";
import { Money } from "./format";
import { paymentWords, screens, words } from "./strings";

export function updateText(update: DriverUpdate, lang: Lang) {
  if (update.kind === "checkpoint") return words.checkpoint[lang];
  if (update.kind === "running_late" && update.minutesLate) {
    return translate(words.dueLate, lang, { count: update.minutesLate });
  }
  return driverUpdateKind[update.kind][lang];
}

function eventTitle(event: TrackEvent, lang: Lang) {
  if (event.type === "paid_to_shop") return paymentWords.paid_to_shop[lang];
  if ("amountAgorot" in event) return <>{paymentWords[event.type][lang]} <Money agorot={event.amountAgorot} /></>;
  if (event.update) return updateText(event.update, lang);
  const place = event.place?.[lang];
  if (place) {
    const hub = /\bhub$/i.test(place) && !/^the /i.test(place);
    const text: Partial<Record<TrackEvent["type"], Text2>> = {
      picked_up: words.pickupFrom,
      arrived_hub: words.arrivedAt,
      out_for_delivery: hub ? words.leftHub : words.leftPlace,
      return_started: hub ? words.leftHub : words.leftPlace,
      delivered: words.deliveredIn,
      returned: words.returnedTo,
    };
    const phrase = text[event.type];
    if (phrase) return translate(phrase, lang, { place });
  }
  return parcelEventType[event.type][lang];
}

// Direct delivery can skip the hub. Only predict steps common to both paths.
const delivery = [words.expectDeparture, words.expectDelivery];
const expected: Record<ParcelStatus, Text2[]> = {
  submitted: [words.expectConfirm, words.expectPickup, ...delivery],
  confirmed: [words.expectPickup, ...delivery],
  picked_up: delivery,
  out_for_delivery: [words.expectDelivery],
  attempt_failed: [words.expectReview, words.expectDelivery],
  returning: [words.expectReturn],
  cancelled: [], returned: [], delivered: [],
};

/** Oldest first keeps the current stop directly above the dotted steps ahead. */
export function trackGroups(events: readonly TrackEvent[], status: ParcelStatus, lang: Lang, now: Date): TrackGroup[] {
  const today = dayOf(now);
  const yesterday = new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10);
  const ordered = events.filter(e => e.at !== null).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const days = new Map<string, TrackItem[]>();
  ordered.forEach((event, i) => {
    const day = dayOf(new Date(event.at));
    const items = days.get(day) ?? [];
    const warning = event.update && ["checkpoint", "road_closed", "running_late"].includes(event.update.kind);
    items.push({
      key: event.id, title: eventTitle(event, lang), time: formatTime(event.at, lang),
      state: i === ordered.length - 1 ? "current" : "done",
      tone: event.type === "attempt_failed" ? "bad" : warning || event.type === "part_paid" ? "warn"
        : ["delivered", "paid", "paid_to_shop"].includes(event.type) ? "good" : undefined,
    });
    days.set(day, items);
  });
  const groups: TrackGroup[] = Array.from(days, ([key, items]) => ({
    key, items, title: key === today ? screens.route[lang] : key === yesterday ? words.yesterday[lang] : formatDay(key, lang),
  }));
  const next: TrackItem[] = expected[status].map(text => ({
    key: "next-" + text.en, title: text[lang], time: null, state: "next",
  }));
  const due = events.find(e => e.type === "payment_due");
  if (due) next.push({ key: due.id, title: eventTitle(due, lang), time: null, state: "next" });
  if (next.length) groups.push({ key: "next", title: words.expected[lang], items: next });
  return groups;
}

export function ParcelTrack({ events, parcelStatus }: {
  events: readonly TrackEvent[]; parcelStatus: ParcelStatus;
}) {
  const { lang, t } = useLang();
  const now = useNow();
  return <Track label={t(words.parcelTrack)} groups={trackGroups(events, parcelStatus, lang, now)} />;
}
