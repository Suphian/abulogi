"use client";

import type { ComponentProps } from "react";
import { servedTowns, type Area, type ServedTown, type Text2 } from "@/domain";
import { useLang } from "@/i18n";
import { Select, type SelectOption } from "@/ui";
import { words } from "./strings";

type TownSelectProps = Omit<ComponentProps<typeof Select>, "options" | "value" | "onChange"> & {
  areas: readonly Area[];
  areaId: string;
  /** The town's English name, the way drafts store it. */
  locality: string;
  /** Where the saved parcel goes, in case staff have removed that town since. */
  saved?: Text2;
  /** The area comes with the town. */
  onChange: (town: ServedTown) => void;
};

/** One field for the place. Put it in a Field, anywhere a town is needed. */
export function TownSelect({ areas, areaId, locality, saved, onChange, ...props }: TownSelectProps) {
  const { t } = useLang();
  const towns = servedTowns(areas);
  const chosen = towns.find(item => item.area.id === areaId && item.town.en === locality);
  const removed = !chosen && saved?.en === locality ? saved : undefined;
  const closed = (town: Text2) => t(words.townUnavailable, { town: t(town) });
  const options: SelectOption[] = [
    { value: "", label: t(words.select), disabled: true },
    // Without an option of its own, the browser would show the first town in the list instead.
    ...(removed ? [{ value: "removed", label: closed(removed), disabled: true }] : []),
    ...towns.map(({ key, area, town, open, shared }) => ({
      value: key, disabled: !open, group: t(words.townArea, { area: t(area.name) }),
      label: !open ? closed(town) : shared ? [t(town), t(area.name)].join(" · ") : t(town),
    })),
  ];
  return (
    <Select {...props} options={options} value={chosen?.key ?? (removed ? "removed" : "")}
      onChange={event => {
        const town = towns.find(item => item.key === event.currentTarget.value);
        if (town) onChange(town);
      }} />
  );
}
