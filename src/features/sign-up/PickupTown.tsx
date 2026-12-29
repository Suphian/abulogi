import { useAppState } from "@/data";
import { townPins } from "@/domain/places";
import { useLang } from "@/i18n";
import { Field, Select } from "@/ui";
import type { Pickup } from "./draft";
import { words } from "./strings";

/** Where parcels are picked up. For now one town, pinned to its centre.
 * The shared pickup location can take its place: it only has to give the same `Pickup`. */
export function PickupTown({ value, error, onChange }: {
  value?: Pickup; error?: string | false; onChange: (value: Pickup) => void;
}) {
  const { t } = useLang();
  const { areas } = useAppState();
  const towns: Pickup[] = areas.filter(area => area.active).flatMap(area =>
    area.localities.map(address => ({ address, at: townPins[address.en] ?? area.center })));
  return (
    <Field label={t(words.pickup)} error={error}>
      <Select name="pickup" required value={towns.some(town => town.address.en === value?.address.en) ? value?.address.en : ""}
        onChange={event => onChange(towns.find(town => town.address.en === event.currentTarget.value)!)}
        options={[{ value: "", label: t(words.choose), disabled: true },
          ...towns.map(({ address }) => ({ value: address.en, label: t(address) }))]} />
    </Field>
  );
}
