"use client";

import { useState } from "react";
import type { User, Vehicle, VehicleKind } from "@/domain";
import { hasPlate, vehicleKinds } from "@/domain/vehicles";
import { carryWords, useLang, vehicleKind } from "@/i18n";
import { Field, Ltr, Select, Stack, Text, TextInput } from "@/ui";
import { Save, useAction } from "../common";
import { value } from "../helpers";
import { words } from "./strings";

export function VehicleText({ vehicle }: { vehicle?: Vehicle }) {
  const { t } = useLang();
  if (!vehicle) return t(words.notSet);
  const { kind, name, plate } = vehicle;
  return <>{t(vehicleKind[kind])}{name && <> · <bdi>{name}</bdi></>}{plate && <> · <Ltr>{plate}</Ltr></>}</>;
}

/** What a form with VehicleFields holds. Nothing chosen means no vehicle on file. */
export function vehicleFrom(data: FormData): Vehicle | undefined {
  const kind = value(data, "vehicle") as VehicleKind | "";
  return kind ? { kind, name: value(data, "make") || undefined, plate: value(data, "plate") || undefined } : undefined;
}

export function VehicleFields({ vehicle }: { vehicle?: Vehicle }) {
  const { t } = useLang();
  const [kind, setKind] = useState<VehicleKind | "">(vehicle?.kind ?? "");
  return (
    <>
      <Field label={t(carryWords.vehicle)}>
        <Select name="vehicle" value={kind} onChange={event => setKind(event.currentTarget.value as VehicleKind | "")}
          options={[{ value: "", label: t(words.notSet) },
            ...vehicleKinds.map(value => ({ value, label: t(vehicleKind[value]) }))]} />
      </Field>
      {kind && hasPlate(kind) && (
        <>
          <Field label={t(words.name)} optional={t(words.optional)}>
            <TextInput name="make" dir="auto" autoComplete="off" defaultValue={vehicle?.name} />
          </Field>
          <Field label={t(words.plate)} optional={t(words.optional)}>
            <TextInput name="plate" dir="ltr" autoComplete="off" defaultValue={vehicle?.plate} />
          </Field>
        </>
      )}
    </>
  );
}

export function VehicleForm({ person, close }: { person: User; close: () => void }) {
  const { t } = useLang();
  const { submit, feedback } = useAction();
  return <><form onSubmit={event => {
    event.preventDefault();
    submit({ type: "setVehicle", userId: person.id, vehicle: vehicleFrom(new FormData(event.currentTarget)) }, { after: close });
  }}>
    <Stack>
      <Text strong>{t(person.name)}</Text>
      <VehicleFields vehicle={person.vehicle} />
      <Save />
    </Stack>
  </form>{feedback}</>;
}
