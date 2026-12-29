"use client";

import { carryWords, useLang } from "@/i18n";
import { Switch } from "@/ui";
import { Icon } from "@/ui/icons";

export function FragileSwitch({ checked, onChange }: { checked: boolean; onChange(fragile: boolean): void }) {
  const { t } = useLang();
  return <Switch label={t(carryWords.fragile)} icon={<Icon name="fragile" />} checked={checked}
    onChange={event => onChange(event.currentTarget.checked)} />;
}
