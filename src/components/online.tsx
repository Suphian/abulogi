"use client";

import type { Lang, User } from "@/domain";
import { useLang } from "@/i18n";
import { Tag, type SelectOption } from "@/ui";
import { words } from "./strings";

/** Whether a driver is open to new work, always in words. */
export const onlineWord = (driver: Pick<User, "online">) => driver.online ? words.online : words.offline;

export function OnlineTag({ driver }: { driver: Pick<User, "online"> }) {
  const { t } = useLang();
  return <Tag tone={driver.online ? "info" : "neutral"}>{t(onlineWord(driver))}</Tag>;
}

/** A driver picker under Online and Offline headings, in the same order inside each. Offline drivers can still be chosen. */
export function onlineFirst(options: readonly SelectOption[], drivers: readonly User[], lang: Lang): SelectOption[] {
  return [true, false].flatMap(online => options
    .filter(option => !!drivers.find(d => d.id === option.value)?.online === online)
    .map(option => ({ ...option, group: onlineWord({ online })[lang] })));
}
