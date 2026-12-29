"use client";

import { useId, useState, type ChangeEvent, type FormEvent } from "react";
import { ContactFields, Disclosure } from "@/components";
import { useRun } from "@/data";
import { nearestTown, servedTowns, type AppState, type Customer, type Text2 } from "@/domain";
import { customerFor } from "@/domain/customers";
import { storedText } from "@/domain/demoText";
import { customersFor } from "@/domain/merchant";
import { pickupPlacesFor } from "@/domain/pickups";
import { errorText, useLang } from "@/i18n";
import { Button, Dialog, Field, PhoneInput, Stack, Text, TextInput } from "@/ui";
import { buyerFields, parseMapPin, westernDigits, type DraftFields } from "../draft";
import { mapStart, pinText } from "../places/choice";
import { PinField } from "../places/PinPicker";
import { useShop } from "../shop";
import { words } from "../strings";
import { customers } from "./strings";

/** Adds a customer, or edits the one it is given. */
export function CustomerDialog({ customer, contact, newParcel, onClose, onSaved }: {
  newParcel?: boolean;
  contact?: Pick<DraftFields, "name" | "phone" | "whatsapp" | "email">;
  customer?: Customer; onClose: () => void; onSaved: (saved: Customer, state: AppState) => void;
}) {
  const formId = useId();
  const { state, actor } = useShop();
  const { t, say } = useLang();
  const run = useRun();
  const [initial] = useState(() => ({ ...buyerFields(customer), ...contact }));
  const [fields, setFields] = useState(initial);
  const [error, setError] = useState<{ field: string; message: Text2 }>();

  const pin = parseMapPin(fields.mapPin);
  // An old address can have a locality without a pin. Keep it until the pin changes.
  const place = pin ? nearestTown(state.areas, pin) : servedTowns(state.areas)
    .find(({ area, town }) => area.id === fields.areaId && town.en === fields.locality);

  function input(key: "name" | "phone" | "whatsapp" | "email" | "landmark") {
    // A sample name or place follows the language until someone changes it.
    const original = key === "name" || key === "landmark" ? initial[key] : undefined;
    return {
      name: key, value: fields[key] === original ? say(original) : fields[key],
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        const value = storedText(westernDigits(event.currentTarget.value), original);
        setFields(previous => ({ ...previous, [key]: value }));
        setError(undefined);
      },
    };
  }

  const problem = (key: string) => error?.field === key && t(error.message);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { name, phone, whatsapp, email, landmark } = fields;
    const form = event.currentTarget;
    function show(field: string, message: Text2) {
      const control = form.elements.namedItem(field);
      if (control instanceof HTMLElement) {
        control.closest("details")?.setAttribute("open", "");
        control.focus();
      }
      setError({ field, message });
    }
    if (!name.trim()) return show("name", words.required);
    if (!phone.trim() && !whatsapp.trim() && !email.trim()) return show("phone", words.required);
    const result = run({ type: "saveCustomer", customer: {
      id: customer?.id, name, phone, whatsapp, email, landmark, mapPin: pin ?? undefined,
      areaId: place?.area.id, locality: place?.town,
    } }, { success: customers.saved });
    if (!result.ok) {
      // Without a field, the toast already says what went wrong.
      if (result.error.field) show(result.error.field, errorText[result.error.code]);
      return;
    }
    const saved = customersFor(result.value, actor).all.map(row => row.customer);
    // A customer with a newer shipment may be first in the list.
    const person = customer ? saved.find(person => person.id === customer.id)
      : customerFor(saved, { name, phone, whatsapp, email });
    if (person) onSaved(person, result.value);
  }

  return (
    <Dialog open title={t(customer ? customers.edit : customers.add)} closeLabel={t(words.close)} onClose={onClose}
      footer={<Button type="submit" form={formId} full>{t(customers.save)}</Button>}>
      <form id={formId} onSubmit={save} noValidate autoComplete="off">
        <Stack>
          <Field label={t(customers.name)} error={problem("name")}><TextInput {...input("name")} required dir="auto" /></Field>
          {/* Any one of the three is enough. */}
          <Stack gap={2}>
            <Field label={t(customers.phone)} error={problem("phone")}>
              <PhoneInput {...input("phone")} required={!fields.whatsapp && !fields.email} autoComplete="off" />
            </Field>
            <ContactFields whatsapp={{ ...input("whatsapp"), error: problem("whatsapp") }}
              email={{ ...input("email"), error: problem("email") }} />
          </Stack>
          <Disclosure title={t(customers.place)} open={!!initial.locality || !!initial.landmark || !!initial.mapPin}>
            <PinField name="mapPin" label={t(words.mapPin)} value={pin} error={problem("mapPin")}
              location={place ? t(place.town) : undefined}
              start={mapStart(state.areas, place ? { locality: place.town } : pickupPlacesFor(state, actor)[0])}
              onChange={at => {
                setFields(previous => ({ ...previous, mapPin: at ? pinText(at) : "", areaId: "", locality: "" }));
                setError(undefined);
              }} />
            {pin && !place && <Text tone="warn">{t(customers.outside)}</Text>}
            {(!newParcel || initial.landmark) &&
              <Field label={t(words.landmark)}><TextInput {...input("landmark")} dir="auto" /></Field>}
          </Disclosure>
        </Stack>
      </form>
    </Dialog>
  );
}
