"use client";

import type { ComponentProps } from "react";
import { TownSelect } from "@/components";
import { nearestTown, type Area, type Text2 } from "@/domain";
import { useLang } from "@/i18n";
import { Field, Stack, TextInput } from "@/ui";
import { parseMapPin, type DraftFields } from "../draft";
import { words } from "../strings";
import { dropOffAt, dropOffStart, type Near } from "./dropOff";
import { PinField } from "./PinPicker";
import { placesWords } from "./strings";

/** Where a parcel goes. A pin is the quick way and fills in the town, so nothing has to be typed.
 * The town and a landmark are the other way. */
export function DropOffPlace({ areas, near, fields, saved, landmark, problem, onChange }: {
  areas: readonly Area[];
  /** The pickup. The map opens there before a town is chosen. */
  near?: Near;
  fields: DraftFields;
  /** The town of a parcel being edited. */
  saved?: Text2;
  landmark: ComponentProps<typeof TextInput>;
  problem(field: keyof DraftFields): string | false | undefined;
  onChange(values: Partial<DraftFields>): void;
}) {
  const { t } = useLang();
  const pin = parseMapPin(fields.mapPin);
  const outside = pin && !fields.locality && !nearestTown(areas, pin);
  return (
    <Stack gap={3}>
      <PinField name="mapPin" label={t(placesWords.to)} value={pin} error={problem("mapPin")}
        start={dropOffStart(areas, fields, near)} onChange={at => onChange(dropOffAt(areas, at))} />
      <Field label={t(words.locality)} error={problem("locality")} hint={outside && t(words.outside)}>
        <TownSelect name="locality" required areas={areas} areaId={fields.areaId} locality={fields.locality}
          saved={saved} onChange={({ area, town }) => onChange({ areaId: area.id, locality: town.en })} />
      </Field>
      <Field label={t(words.landmark)} error={problem("landmark")} optional={pin ? t(words.optional) : undefined}>
        <TextInput {...landmark} dir="auto" />
      </Field>
    </Stack>
  );
}
