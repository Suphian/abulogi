"use client";

import { useState } from "react";
import { SimulatedNote, WhatsAppField } from "@/components";
import type { Role, User } from "@/domain";
import { contactFields } from "@/domain/phone";
import { errorText, role, useLang } from "@/i18n";
import { Checkbox, Field, PhoneInput, Select, Stack, Text, TextInput } from "@/ui";
import { Names, NumericInput, Save, useAction, useOffice } from "./common";
import { names, value } from "./helpers";
import { w } from "./strings";
import { VehicleFields, vehicleFrom } from "./vehicle/VehicleForm";

export function PhoneForm({ person, close }: { person: User; close: () => void }) {
  const { t } = useLang();
  const { submit, feedback, pending } = useAction();
  const { phone, whatsapp } = contactFields(person);
  return <><form onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    submit({ type: "changePhone", userId: person.id, phone: value(data, "phone"), whatsapp: value(data, "whatsapp"),
      verifiedWith: value(data, "verified") }, { verify: true, after: close });
  }}>
    <Stack>
      <Text strong>{t(person.name)}</Text>
      <Field label={t(w.phone)}><PhoneInput required name="phone" defaultValue={phone} /></Field>
      {/* Dispatch only messages drivers there. */}
      {(whatsapp || person.roles.includes("driver")) && <WhatsAppField defaultValue={whatsapp} />}
      <Field label={t(w.verifiedWith)}><TextInput required dir="auto" name="verified" /></Field>
      <Save secondary={pending} />
    </Stack>
  </form>{feedback}</>;
}

export function AccessForm({ person, close }: { person?: User; close: () => void }) {
  const { t, self, shops, users, state } = useOffice();
  const { submit, feedback, pending, setError } = useAction();
  const [roles, setRoles] = useState<Role[]>(person?.roles ?? []);
  const driver = roles.includes("driver");
  const merchant = roles.includes("merchant");
  const scoped = driver || roles.includes("dispatcher");
  const lastOwner = person?.status === "active" && person.roles.includes("owner") &&
    !users.some(u => u.id !== person.id && u.status === "active" && u.roles.includes("owner"));
  return <><form onSubmit={event => {
    event.preventDefault();
    if (!roles.length) return setError(w.chooseRole);
    const data = new FormData(event.currentTarget);
    const shopId = merchant ? value(data, "shop") : undefined;
    const areaIds = scoped ? data.getAll("area").map(String) : [];
    if (person) {
      submit({ type: "changeRoles", roles, userId: person.id, shopId, areaIds }, { verify: true, after: close });
    } else {
      submit({
        type: "inviteUser", roles, name: names(data), phone: value(data, "phone") || undefined,
        whatsapp: value(data, "whatsapp") || undefined,
        email: value(data, "email") || undefined, shopId, areaIds,
        maxStops: driver && value(data, "limit") ? Number(value(data, "limit")) : undefined,
        vehicle: driver ? vehicleFrom(data) : undefined,
      }, { after: close });
    }
  }}>
    <Stack>
      {person ? <Text strong>{t(person.name)}</Text> : <Names />}
      <Field label={t(w.roles)}><fieldset>
        <div className="grid grid-cols-2 gap-x-2">
          {(Object.keys(role) as Role[]).map(key => {
            const checked = roles.includes(key);
            if (key === "owner" && !self.roles.includes("owner") && !checked) return null;
            return <Checkbox key={key} checked={checked} label={t(role[key])} disabled={lastOwner && key === "owner"}
              onChange={() => { setRoles(checked ? roles.filter(r => r !== key) : [...roles, key]); setError(undefined); }} />;
          })}
        </div>
      </fieldset></Field>
      {lastOwner && <Text tone="muted">{t(errorText.last_owner)}</Text>}
      {!person && <Field label={t(w.phone)}><PhoneInput name="phone" required /></Field>}
      {!person && driver && <WhatsAppField />}
      {!person && <Field label={t(w.email)}><TextInput type="email" dir="ltr" name="email" required /></Field>}
      {merchant && <Field label={t(w.shop)}>
        <Select name="shop" required defaultValue={person?.shopId ?? ""} options={[
          { value: "", label: t(w.shop), disabled: true }, ...shops.map(shop => ({ value: shop.id, label: t(shop.name) })),
        ]} />
      </Field>}
      {scoped && <Field label={t(w.areas)} hint={t(w.unrestricted)}>
        <fieldset className="grid grid-cols-2 gap-x-2">
          {state.areas.map(area => <Checkbox key={area.id} name="area" value={area.id} label={t(area.name)}
            defaultChecked={person?.areaIds?.includes(area.id)} />)}
        </fieldset>
      </Field>}
      {driver && !person && <VehicleFields />}
      {driver && !person && <Field label={t(w.limit)}>
        <NumericInput name="limit" />
      </Field>}
      {!person && <SimulatedNote>{t(w.simulatedMessages)}</SimulatedNote>}
      <Save label={person ? w.save : w.sendInvite} secondary={pending} />
    </Stack>
  </form>{feedback}</>;
}
