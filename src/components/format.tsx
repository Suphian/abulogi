"use client";

import type { Agorot, DeliveryWindow, IsoTime } from "@/domain";
import { useNow } from "@/data";
import { formatDay, formatMoney, formatRelative, formatTime, formatWeight, formatWindow, useLang } from "@/i18n";
import { Ltr } from "@/ui";
import { words } from "./strings";

export function Money({ agorot }: { agorot: Agorot }) {
  const { lang } = useLang();
  return <Ltr>{formatMoney(agorot, lang)}</Ltr>;
}

export function Weight({ grams }: { grams?: number }) {
  const { lang, t } = useLang();
  return grams ? formatWeight(grams, lang) : t(words.notSet);
}

export function When({ at, relative = false }: { at: IsoTime | Date; relative?: boolean }) {
  const { lang, t } = useLang();
  const now = useNow();
  const absolute = [formatDay(at, lang), formatTime(at, lang)].join(t(words.listSeparator));
  return (
    <time dateTime={typeof at === "string" ? at : at.toISOString()} title={absolute}>
      {relative ? formatRelative(at, now, lang) : absolute}
    </time>
  );
}

export function WindowText({ window }: { window: DeliveryWindow | null }) {
  const { lang, t } = useLang();
  return window ? formatWindow(window, lang) : t(words.windowPending);
}
