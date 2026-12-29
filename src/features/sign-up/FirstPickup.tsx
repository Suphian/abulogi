import { placeWords } from "@/components/PickupPlace/strings";
import { useAppState } from "@/data";
import { mapStart, pickupAddress } from "@/features/shop/places/choice";
import { PinField } from "@/features/shop/places/PinPicker";
import { useLang } from "@/i18n";
import type { FirstPlace } from "./draft";

/** Only the pin is needed. An old draft's locality can still guide the map. */
export function FirstPickup({ value = {}, error, onChange }: {
  value?: FirstPlace; error: (field: string) => string | false | undefined; onChange: (value: FirstPlace) => void;
}) {
  const { t } = useLang();
  const { areas } = useAppState();
  const address = pickupAddress(areas, value.at);
  return (
    <PinField name="at" label={t(placeWords.place)} value={value.at}
      error={value.at && address.error ? t(address.error) : error("at")}
      location={address.locality && t(address.locality)}
      start={mapStart(areas, value)} onChange={at => onChange({ at: at ?? undefined })} />
  );
}
