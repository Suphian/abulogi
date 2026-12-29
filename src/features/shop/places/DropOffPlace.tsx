"use client";

import type { ComponentProps } from "react";
import type { Area } from "@/domain";
import { errorText, useLang } from "@/i18n";
import { Field, Stack, TextInput } from "@/ui";
import { parseMapPin, type DraftFields } from "../draft";
import { words } from "../strings";
import { dropOffAt, dropOffStart, type Near } from "./dropOff";
import { PinField } from "./PinPicker";
import { placesWords } from "./strings";

/** A new destination comes from the pin. Existing addresses can still use their landmark. */
export function DropOffPlace({ areas, near, fields, landmark, problem, onChange }: {
  areas: readonly Area[];
  /** The pickup. The map opens there before a town is chosen. */
  near?: Near;
  fields: DraftFields;
  landmark: ComponentProps<typeof TextInput>;
  problem(field: keyof DraftFields): string | false | undefined;
  onChange(values: Partial<DraftFields>): void;
}) {
  const { t } = useLang();
  const pin = parseMapPin(fields.mapPin);
  const area = areas.find(item => item.id === fields.areaId && item.active);
  const locality = area?.localities.find(item => item.en === fields.locality);
  const unavailable = area?.paused || (fields.areaId && !locality);
  const issue = unavailable ? errorText.area_unavailable : pin && !locality ? words.outside : undefined;
  return (
    <Stack gap={3}>
      <PinField name="mapPin" label={t(placesWords.to)} value={pin} error={problem("mapPin") || (issue && t(issue))}
        location={locality ? t(locality) : fields.locality || undefined}
        start={dropOffStart(areas, fields, near)} onChange={at => onChange(dropOffAt(areas, at))} />
      <Field label={t(words.landmark)} error={problem("landmark")} optional={pin ? t(words.optional) : undefined}>
        <TextInput {...landmark} dir="auto" />
      </Field>
    </Stack>
  );
}
