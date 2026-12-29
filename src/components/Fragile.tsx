"use client";

import { carryWords, useLang } from "@/i18n";
import { Pill, Text } from "@/ui";
import { Icon } from "@/ui/icons";

/** The same picture and word wherever staff or the shop see the parcel. */
export function FragileMark() {
  const { t } = useLang();
  return <Pill tone="neutral" icon={<Icon name="fragile" />}>{t(carryWords.fragile)}</Pill>;
}

/** Leads the second line of a row, where a pill does not fit. */
export function FragileNote() {
  const { t } = useLang();
  return <Text tone="ink" className="me-2"><Icon name="fragile" size={14} /> {t(carryWords.fragile)}</Text>;
}
