"use client";

import { SimulatedNote } from "@/components";
import { useLang } from "@/i18n";
import { Stack, Switch } from "@/ui";
import { Icon } from "@/ui/icons";
import { words } from "./strings";

/** The form keeps the choice with the rest of the half-typed parcel. */
export function SendTracking({ checked, onChange }: { checked: boolean; onChange(on: boolean): void }) {
  const { t } = useLang();
  return (
    <Stack gap={1}>
      <Switch label={t(words.sendTracking)} icon={<Icon name="send" />} checked={checked}
        onChange={event => onChange(event.currentTarget.checked)} />
      <SimulatedNote />
    </Stack>
  );
}
