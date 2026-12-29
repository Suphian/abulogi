"use client";

import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { ContactFields } from "@/components";
import { useRun } from "@/data";
import { isEditable, isHeavy, itemDue, type Parcel, type Text2 } from "@/domain";
import { storedText } from "@/domain/demoText";
import { contactFields } from "@/domain/phone";
import { pickupOf } from "@/domain/pickups";
import { chosenVehicles } from "@/domain/vehicles";
import { errorText, useLang } from "@/i18n";
import { Button, EmptyState, Field, Grid, Notice, PhoneInput, Stack, TextInput, Workspace } from "@/ui";
import { matchesAcceptedStop } from "./address/acceptedPin";
import { address } from "./address/strings";
import { FragileSwitch } from "./carry/FragileSwitch";
import { VehicleLine } from "./carry/VehicleLine";
import { CustomerUpdate } from "./customers/CustomerUpdate";
import { westernDigits } from "./draft";
import { ParcelForm } from "./ParcelForm";
import { mapStart } from "./places/choice";
import { PickupField } from "./places/PickupMenu";
import { PinField } from "./places/PinPicker";
import { placesWords } from "./places/strings";
import { shipmentPath, useShop } from "./shop";
import { words } from "./strings";

export function EditParcelScreen({ id }: { id: string }) {
  const { t } = useLang();
  const parcel = useShop().find(id);
  return (
    <Workspace title={t(words.editParcel)} width="reading"
      back={{ label: t(words.back), href: parcel ? shipmentPath(id) : "/shop/shipments" }}>
      {!parcel ? <EmptyState title={t(words.missing)} /> :
        !isEditable(parcel) ? <EmptyState title={t(words.locked)} /> :
          parcel.status === "confirmed" ? <ContactForm key={id} parcel={parcel} /> : <ParcelForm key={id} parcel={parcel} />}
    </Workspace>
  );
}

function ContactForm({ parcel }: { parcel: Parcel }) {
  const { t, say } = useLang();
  const router = useRouter();
  const run = useRun();
  const [error, setError] = useState<{ field?: string; message: Text2 }>();
  const [vehicles, setVehicles] = useState(() => chosenVehicles(parcel, isHeavy(parcel)));
  const [fragile, setFragile] = useState(!!parcel.fragile);
  const { state } = useShop();
  const [buyer, setBuyer] = useState(() => ({ ...parcel.buyer, ...contactFields(parcel.buyer) }));
  const [updateCustomer, setUpdateCustomer] = useState("");
  const sameStop = matchesAcceptedStop(state.areas, parcel.buyer, buyer.mapPin);

  function input(key: "name" | "phone" | "whatsapp" | "email" | "landmark") {
    const original = key === "name" || key === "landmark" ? parcel.buyer[key] : undefined;
    const value = buyer[key] ?? "";
    return {
      name: key, value: value === original ? say(value) : value,
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        const text = storedText(westernDigits(event.currentTarget.value), original);
        setBuyer(previous => ({ ...previous, [key]: text }));
        setError(undefined);
      },
    };
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    function focus(field?: string) {
      const control = field && form.elements.namedItem(field);
      if (control instanceof HTMLElement) control.focus();
      return control ? field : undefined;
    }
    if (!sameStop) {
      focus("mapPin");
      return;
    }
    const { invoiceNumber, size, payment, prepaidAgorot, feeAgorot, pickupAt, weightGrams } = parcel;
    const result = run({ type: "editParcel", parcelId: parcel.id, updateCustomer, draft: {
      invoiceNumber, size, payment, prepaidAgorot, feeAgorot, pickupAt, weightGrams,
      itemAgorot: itemDue(parcel), buyer, vehicles, fragile,
    } }, { success: words.saved });
    if (!result.ok) return setError({ field: focus(result.error.field), message: errorText[result.error.code] });
    router.replace(shipmentPath(parcel.id));
  }
  function problem(key: string) {
    return error?.field === key && t(error.message);
  }
  function label(key: "name" | "phone" | "landmark") {
    return { label: t(words[key]), error: problem(key) };
  }
  return (
    <form onSubmit={submit} noValidate autoComplete="off">
      <Stack gap={4}>
        <Grid gap={3} className="items-start">
          <PickupField place={pickupOf(state, parcel)} />
          <PinField name="mapPin" label={t(placesWords.to)} value={buyer.mapPin}
            location={sameStop ? t(parcel.buyer.locality) : undefined}
            error={sameStop ? problem("mapPin") : t(address.keepPin, { place: t(parcel.buyer.locality) })}
            start={mapStart(state.areas, buyer)}
            onChange={at => {
              setBuyer(previous => ({ ...previous, mapPin: at ?? undefined, general: at ? undefined : parcel.buyer.general }));
              setError(undefined);
            }} />
        </Grid>
        <Field {...label("name")}><TextInput {...input("name")} required dir="auto" /></Field>
        <Stack gap={2}>
          <Field {...label("phone")}><PhoneInput {...input("phone")} autoComplete="off" /></Field>
          <ContactFields whatsapp={{ ...input("whatsapp"), error: problem("whatsapp") }}
            email={{ ...input("email"), error: problem("email") }} />
        </Stack>
        {(!buyer.general || parcel.buyer.landmark) &&
          <Field {...label("landmark")} optional={buyer.mapPin || buyer.general ? t(words.optional) : undefined}>
            <TextInput {...input("landmark")} required={!buyer.mapPin && !buyer.general} dir="auto" />
          </Field>}
        <CustomerUpdate buyer={buyer} chosen="" parcel={parcel} value={updateCustomer} onChange={setUpdateCustomer} />
        <VehicleLine value={vehicles} size={parcel.size} heavy={isHeavy(parcel)} onChange={setVehicles} />
        <FragileSwitch checked={fragile} onChange={setFragile} />
        {error && !error.field && <Notice title={t(error.message)} tone="bad" />}
        <Button type="submit" size="large" className="sm:self-end">{t(words.save)}</Button>
      </Stack>
    </form>
  );
}
