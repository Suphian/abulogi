"use client";

import type { ComponentProps } from "react";
import { servedTowns, type Area } from "@/domain";
import { errorText, useLang } from "@/i18n";
import { Field, Select, Stack, Text, TextInput } from "@/ui";
import { parseMapPin, type DraftFields } from "../draft";
import { words } from "../strings";
import { dropOffAt, dropOffStart, type Near } from "./dropOff";
import { PinField } from "./PinPicker";
import { placesWords } from "./strings";

/** A town is enough until the recipient and driver agree on the exact spot. */
export function DropOffPlace({ areas, near, fields, landmark, problem, onChange }: {
  areas: readonly Area[];
  /** The pickup. The map opens there before a town is chosen. */
  near?: Near;
  fields: DraftFields;
  landmark?: ComponentProps<typeof TextInput>;
  problem(field: keyof DraftFields): string | false | undefined;
  onChange(values: Partial<DraftFields>): void;
}) {
  const { t, say } = useLang();
  const pin = parseMapPin(fields.mapPin);
  const area = areas.find(item => item.id === fields.areaId && item.active);
  const locality = area?.localities.find(item => item.en === fields.locality);
  const unavailable = area?.paused || (fields.areaId && !locality);
  const issue = unavailable ? errorText.area_unavailable : pin && !locality ? words.outside : undefined;
  const towns = servedTowns(areas);
  const current = towns.find(item => item.area.id === fields.areaId && item.town.en === fields.locality);
  const placeName = locality ? t(locality) : fields.locality || undefined;
  const choice = (item: typeof towns[number]) => item.shared ? item.key : item.town.en;
  return (
    <Stack gap={2}>
      <PinField name="mapPin" label={t(placesWords.to)} value={pin} error={problem("mapPin") || (issue && t(issue))}
        inline={!landmark} location={pin || landmark ? placeName : undefined}
        note={!landmark && fields.landmark && <Text as="p" tone="muted" className="mt-1"><bdi>{say(fields.landmark)}</bdi></Text>}
        start={dropOffStart(areas, fields, near)} onChange={at => onChange({
          ...dropOffAt(areas, at), ...(!landmark && { landmark: "" }),
        })}>
        {!pin && !landmark && <Select name="locality" aria-label={t(words.deliveryTown)}
          value={current ? choice(current) : ""} options={[
            { value: "", label: t(words.deliveryTown) },
            ...towns.map(item => ({
              value: choice(item), group: t(item.area.name), disabled: !item.open,
              label: item.open ? t(item.town) : t(words.unavailableArea, { area: t(item.town) }),
            })),
          ]} onChange={event => {
            const town = towns.find(item => choice(item) === event.currentTarget.value);
            onChange({ areaId: town?.area.id ?? "", locality: town?.town.en ?? "", landmark: "", mapPin: "" });
          }} />}
      </PinField>
      {landmark ? <Field label={t(words.landmark)} error={problem("landmark")} optional={pin ? t(words.optional) : undefined}>
        <TextInput {...landmark} dir="auto" />
      </Field> : !pin && <Text size="small" tone="muted">{t(words.generalLocation)}</Text>}
    </Stack>
  );
}
