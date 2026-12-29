"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ContactFields } from "@/components";
import { useRun } from "@/data";
import { isEditable, itemDue, type Parcel, type Text2 } from "@/domain";
import { storedText } from "@/domain/demoText";
import { chosenVehicles } from "@/domain/vehicles";
import { errorText, useLang } from "@/i18n";
import { Button, EmptyState, Field, Notice, PhoneInput, Stack, TextInput, Workspace } from "@/ui";
import { FragileSwitch } from "./carry/FragileSwitch";
import { VehicleLine } from "./carry/VehicleLine";
import { fieldsFor, parseMapPin, westernDigits } from "./draft";
import { ParcelForm } from "./ParcelForm";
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
  const [vehicles, setVehicles] = useState(() => chosenVehicles(parcel, false));
  const [fragile, setFragile] = useState(!!parcel.fragile);
  const { buyer } = parcel;
  const fields = fieldsFor(parcel);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const value = (key: string) => westernDigits(String(data.get(key) ?? "").trim());
    function show(message: Text2, field?: string) {
      const control = field && form.elements.namedItem(field);
      if (control instanceof HTMLElement) control.focus();
      setError({ field: control ? field : undefined, message });
    }
    const mapPin = parseMapPin(value("mapPin")) ?? undefined;
    if (value("mapPin") && !mapPin) return show(words.badPin, "mapPin");
    const updated = {
      ...buyer, name: storedText(value("name"), buyer.name), phone: value("phone") || undefined,
      whatsapp: value("whatsapp") || undefined, email: value("email") || undefined,
      landmark: storedText(value("landmark"), buyer.landmark), mapPin,
    };
    const { invoiceNumber, contents, size, payment, prepaidAgorot, feeAgorot, pickup, pickupAt, weightGrams } = parcel;
    const result = run({ type: "editParcel", parcelId: parcel.id, draft: {
      invoiceNumber, contents, size, payment, prepaidAgorot, feeAgorot, pickup, pickupAt, weightGrams,
      itemAgorot: itemDue(parcel), buyer: updated, vehicles, fragile,
    } }, { success: words.saved });
    if (!result.ok) return show(errorText[result.error.code], result.error.field);
    router.replace(shipmentPath(parcel.id));
  }
  function problem(key: string) {
    return error?.field === key && t(error.message);
  }
  function label(key: "name" | "phone" | "landmark" | "mapPin") {
    return { label: t(words[key]), error: problem(key) };
  }
  return (
    <form onSubmit={submit} noValidate autoComplete="off">
      <Stack gap={4}>
        <Field {...label("name")}><TextInput name="name" defaultValue={say(buyer.name)} required dir="auto" /></Field>
        <Stack gap={2}>
          <Field {...label("phone")}><PhoneInput name="phone" defaultValue={fields.phone} autoComplete="off" /></Field>
          <ContactFields whatsapp={{ defaultValue: fields.whatsapp, error: problem("whatsapp") }}
            email={{ defaultValue: fields.email, error: problem("email") }} />
        </Stack>
        <Field {...label("landmark")}><TextInput name="landmark" defaultValue={say(buyer.landmark)} required dir="auto" /></Field>
        <Field {...label("mapPin")} optional={t(words.optional)}>
          <TextInput name="mapPin" defaultValue={fields.mapPin} dir="ltr" placeholder={t(words.paste)} />
        </Field>
        <VehicleLine value={vehicles} size={parcel.size} heavy={false} onChange={setVehicles} />
        <FragileSwitch checked={fragile} onChange={setFragile} />
        {error && !error.field && <Notice title={t(error.message)} tone="bad" />}
        <Button type="submit" size="large" className="sm:self-end">{t(words.save)}</Button>
      </Stack>
    </form>
  );
}
