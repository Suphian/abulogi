"use client";

import { useState } from "react";
import { placeLine } from "@/components/PickupPlace";
import { placeWords } from "@/components/PickupPlace/strings";
import type { PickupPlace } from "@/domain";
import { pickupPlacesFor } from "@/domain/pickups";
import { useLang } from "@/i18n";
import { Button, Field, Menu, Row, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { useShop } from "../shop";
import { mapStart, pinnedOnce, pinText } from "./choice";
import { PinDialog, PinField } from "./PinPicker";
import { PlaceDialog } from "./PlaceDialog";
import { pinWords, placesWords as w } from "./strings";

type Props = {
  place: PickupPlace;
  /** A saved location's id, or a pin as text. pickupChoice reads both. */
  onChange(value: string): void;
};

/** A spot for this parcel, the shop's saved locations, or a new one. */
export function PickupMenu({ place, saved, onChange }: Props & {
  /** Only the saved locations. Either a pin button stands beside it, or the choice is for many
   * parcels at once. A pin is one parcel's own stop, so many would send the driver to many stops. */
  saved?: boolean;
}) {
  const { state, actor } = useShop();
  const { t } = useLang();
  const [dialog, setDialog] = useState<"once" | "keep" | "add">();
  const places = pickupPlacesFor(state, actor);
  const pin = pinnedOnce(place, places);
  const name = placeLine(place, t);
  const close = () => setDialog(undefined);
  return (
    <>
      <Menu label={[t(placeWords.from), name].join(" ")} items={[
        ...(saved ? [] : [{ key: "once", title: t(pinWords.pin), icon: <Icon name="pin" />, onChoose: () => setDialog("once") }]),
        ...places.map(item => ({
          key: item.id, title: t(item.name), note: item.locality && t(item.locality), checked: item.id === place.id,
          onChoose: () => { if (item.id !== place.id) onChange(item.id); },
        })),
        ...(pin && !saved ? [{ key: "keep", title: t(w.keep), icon: <Icon name="add" />, onChoose: () => setDialog("keep") }] : []),
        { key: "add", title: t(w.add), icon: <Icon name="add" />, onChoose: () => setDialog("add") },
      ]} trigger={<>{saved && <Icon name="check" />}<bdi>{name}</bdi><Icon name="expand" /></>} />
      {dialog === "once" && <PinDialog title={t(placeWords.from)} value={pin} onClose={close}
        start={mapStart(state.areas, place)} onChange={at => onChange(pinText(at))} />}
      {(dialog === "add" || dialog === "keep") &&
        <PlaceDialog at={dialog === "keep" ? pin : undefined} onSaved={onChange} onClose={close} />}
    </>
  );
}

/** Where a new parcel is collected. Pinning comes first, because the shop may be sending it from anywhere.
 * Without onChange, a driver has already agreed to the place. */
export function PickupField({ place, error, onChange }: Pick<Props, "place"> & Partial<Props> & { error?: string | false }) {
  const { state, actor } = useShop();
  const { t } = useLang();
  const [saving, setSaving] = useState(false);
  const places = pickupPlacesFor(state, actor);
  const pin = pinnedOnce(place, places);
  if (!onChange) return (
    <Field label={t(placeWords.from)}>
      <fieldset className="min-w-0"><Text as="p"><bdi>{placeLine(place, t)}</bdi></Text></fieldset>
    </Field>
  );
  return (
    <PinField name="pickup" label={t(placeWords.from)} value={pin} error={error} start={mapStart(state.areas, place)}
      onChange={at => onChange(at ? pinText(at) : places[0].id)}>
      {pin ? <Button variant="quiet" icon={<Icon name="add" />} onClick={() => setSaving(true)}>{t(w.keep)}</Button>
        : <PickupMenu saved place={place} onChange={onChange} />}
      {saving && <PlaceDialog at={pin} onSaved={onChange} onClose={() => setSaving(false)} />}
    </PinField>
  );
}

/** One line, for many parcels from one saved location. */
export function PickupLine({ place, onChange }: Props) {
  const { t } = useLang();
  return (
    <Row gap={1} className="justify-between">
      <Text>{t(placeWords.from)}</Text>
      <div className="-me-2 min-w-0"><PickupMenu saved place={place} onChange={onChange} /></div>
    </Row>
  );
}
