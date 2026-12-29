import { placeWords } from "@/components/PickupPlace/strings";
import { useAppState } from "@/data";
import { mapStart } from "@/features/shop/places/choice";
import { PinField } from "@/features/shop/places/PinPicker";
import { words as shopWords } from "@/features/shop/strings";
import { useLang } from "@/i18n";
import { Field, Select, TextInput } from "@/ui";
import type { FirstPlace } from "./draft";
import { words } from "./strings";

/** The shop's first pickup location. A pin comes first. A landmark is only asked for without one. */
export function FirstPickup({ value = {}, error, onChange }: {
  value?: FirstPlace; error: (field: string) => string | false | undefined; onChange: (value: FirstPlace) => void;
}) {
  const { t } = useLang();
  const { areas } = useAppState();
  const towns = areas.filter(area => area.active).flatMap(area => area.localities);
  const town = towns.find(item => item.en === value.locality?.en);
  return (
    <>
      <PinField name="at" label={t(placeWords.place)} value={value.at} error={error("at")}
        start={mapStart(areas, value)} onChange={at => onChange({ ...value, at: at ?? undefined })} />
      <Field label={t(shopWords.locality)} error={error("locality")}>
        <Select name="locality" required value={town?.en ?? ""}
          onChange={event => onChange({ ...value, locality: towns.find(item => item.en === event.currentTarget.value) })}
          options={[{ value: "", label: t(words.choose), disabled: true },
            ...towns.map(item => ({ value: item.en, label: t(item) }))]} />
      </Field>
      {!value.at && (
        <Field label={t(shopWords.landmark)} error={error("landmark")}>
          <TextInput name="landmark" dir="auto" autoComplete="off" maxLength={120} required value={value.landmark ?? ""}
            onChange={event => onChange({ ...value, landmark: event.currentTarget.value })} />
        </Field>
      )}
    </>
  );
}
