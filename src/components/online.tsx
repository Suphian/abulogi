"use client";

import type { Lang, User } from "@/domain";
import { useLang } from "@/i18n";
import { Tag, type SelectOption } from "@/ui";
import { words } from "./strings";

/** Account status does not depend on the driver’s alert preference. */
export const onlineWord = (driver: Pick<User, "status">) => driver.status === "active" ? words.online : words.offline;

export function OnlineTag({ driver }: { driver: Pick<User, "status"> }) {
  const { t } = useLang();
  return <Tag tone={driver.status === "active" ? "info" : "neutral"}>{t(onlineWord(driver))}</Tag>;
}

/** Group active accounts first. */
export function onlineFirst(options: readonly SelectOption[], drivers: readonly User[], lang: Lang): SelectOption[] {
  return [true, false].flatMap(online => options
    .filter(option => (drivers.find(d => d.id === option.value)?.status === "active") === online)
    .map(option => ({ ...option, group: (online ? words.online : words.offline)[lang] })));
}
