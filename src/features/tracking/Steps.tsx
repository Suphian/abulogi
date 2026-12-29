import { words as shared } from "@/components/strings";
import { useNow } from "@/data";
import { dayOf } from "@/domain";
import type { PublicTracking } from "@/domain/publicTracking";
import { formatDay, formatTime, useLang } from "@/i18n";
import { Track, type TrackItem } from "@/ui";
import { steps as names, words } from "./strings";

/** The steps so far under the day they happened, then the ones still to come. */
export function Steps({ steps }: Pick<PublicTracking, "steps">) {
  const { t, lang } = useLang();
  const today = dayOf(useNow());
  const current = steps.findLast(step => step.at);
  const days = new Map<string, TrackItem[]>();
  for (const step of steps) {
    const { status, at } = step;
    const day = !at ? t(shared.expected) : dayOf(new Date(at)) === today ? t(words.today) : formatDay(at, lang);
    const items = days.get(day) ?? [];
    items.push({
      key: status, title: t(names[status]), time: at && formatTime(at, lang),
      state: !at ? "next" : step === current ? "current" : "done",
      tone: status === "attempt_failed" ? "bad" : status === "delivered" && at ? "good" : undefined,
    });
    days.set(day, items);
  }
  return <Track label={t(shared.parcelTrack)} groups={Array.from(days, ([title, items]) => ({ key: title, title, items }))} />;
}
