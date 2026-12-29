"use client";

import { useId, useState, type ChangeEvent, type FormEvent } from "react";
import { ContactFields, Disclosure } from "@/components";
import { useRun } from "@/data";
import type { AppState, Customer, Text2 } from "@/domain";
import type { ContactDetails } from "@/domain/customers";
import { storedText } from "@/domain/demoText";
import { customersFor } from "@/domain/merchant";
import { pickupPlacesFor } from "@/domain/pickups";
import { errorText, useLang } from "@/i18n";
import { Button, Dialog, Field, PhoneInput, Select, Stack, TextInput } from "@/ui";
import { buyerFields, parseMapPin, westernDigits } from "../draft";
import { mapStart, pinText } from "../places/choice";
import { PinField } from "../places/PinPicker";
import { useShop } from "../shop";
import { words } from "../strings";
import { customers } from "./strings";

type Town = Required<Pick<ContactDetails, "areaId" | "locality">>;
const townKey = ({ areaId, locality }: Town) => areaId + "/" + locality.en;

/** Adds a customer, or edits the one it is given. */
export function CustomerDialog({ customer, onClose, onSaved }: {
  customer?: Customer; onClose: () => void; onSaved: (saved: Customer, state: AppState) => void;
}) {
  const formId = useId();
  const { state, actor } = useShop();
  const { t, say } = useLang();
  const run = useRun();
  const towns: Town[] = state.areas.filter(area => area.active)
    .flatMap(area => area.localities.map(locality => ({ areaId: area.id, locality })));
  const { areaId, locality } = customer ?? {};
  const usual = areaId && locality && { areaId, locality };
  // Their own town stays, even if parcels no longer go there.
  if (usual && !towns.some(town => townKey(town) === townKey(usual))) towns.unshift(usual);

  const [initial] = useState(() => ({ ...buyerFields(customer), town: usual ? townKey(usual) : "" }));
  const [fields, setFields] = useState(initial);
  const [error, setError] = useState<{ field: string; message: Text2 }>();

  const town = towns.find(town => townKey(town) === fields.town);

  function input(key: "name" | "phone" | "whatsapp" | "email" | "town" | "landmark") {
    // A sample name or place follows the language until someone changes it.
    const original = key === "name" || key === "landmark" ? initial[key] : undefined;
    return {
      name: key, value: fields[key] === original ? say(original) : fields[key],
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const value = storedText(westernDigits(event.currentTarget.value), original);
        setFields(previous => ({ ...previous, [key]: value }));
        setError(undefined);
      },
    };
  }

  const problem = (key: string) => error?.field === key && t(error.message);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { name, phone, whatsapp, email, landmark, mapPin } = fields;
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
      id: customer?.id, name, phone, whatsapp, email, landmark, mapPin: parseMapPin(mapPin) ?? undefined, ...town,
    } }, { success: customers.saved });
    if (!result.ok) {
      // Without a field, the toast already says what went wrong.
      if (result.error.field) show(result.error.field, errorText[result.error.code]);
      return;
    }
    const saved = customersFor(result.value, actor).all.map(row => row.customer);
    onSaved(saved.find(person => person.id === customer?.id) ?? saved[0], result.value);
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
          <Disclosure title={t(customers.place)} open={!!usual || !!initial.landmark || !!initial.mapPin}>
            <Field label={t(customers.town)}>
              <Select {...input("town")} options={[{ value: "", label: t(words.choose) },
                ...towns.map(town => ({ value: townKey(town), label: t(town.locality) }))]} />
            </Field>
            <Field label={t(words.landmark)}><TextInput {...input("landmark")} dir="auto" /></Field>
            <PinField name="mapPin" label={t(words.mapPin)} value={parseMapPin(fields.mapPin)} error={problem("mapPin")}
              start={mapStart(state.areas, town ?? pickupPlacesFor(state, actor)[0])}
              onChange={at => setFields(previous => ({ ...previous, mapPin: at ? pinText(at) : "" }))} />
          </Disclosure>
        </Stack>
      </form>
    </Dialog>
  );
}
