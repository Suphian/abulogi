import { useState, type FormEvent } from "react";
import { SimulatedNote } from "@/components";
import { useAppState } from "@/data";
import type { NewAccount, Text2 } from "@/domain";
import { vehicleKinds } from "@/domain/vehicles";
import { carryWords, errorText, role, useLang, vehicleKind } from "@/i18n";
import { Button, Checkbox, Field, ListRow, Ltr, Notice, PhoneInput, RadioCards, Stack, Text, TextInput } from "@/ui";
import { ChoiceList } from "@/ui/choice-list";
import { Icon } from "@/ui/icons";
import { words as signInWords } from "@/features/sign-in/strings";
import type { Draft } from "./draft";
import { PickupTown } from "./PickupTown";
import { words } from "./strings";

export type Problem = { field?: string; message: Text2 };
type StepProps = {
  draft: Draft;
  onChange: (values: Partial<Draft>) => void;
  /** Returns what went wrong, if anything did. */
  onDone: () => Problem | undefined;
};

// One problem at a time, beside its own field, with the cursor moved there.
function useStep({ onChange, onDone }: Pick<StepProps, "onChange" | "onDone">) {
  const { t } = useLang();
  const [problem, setProblem] = useState<Problem>();
  return {
    error: (field: string) => problem?.field === field && t(problem.message),
    notice: problem && !problem.field && <Notice tone="bad" title={t(problem.message)} />,
    change(values: Partial<Draft>) {
      setProblem(undefined);
      onChange(values);
    },
    submit: (check?: () => Problem | undefined) => (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const { elements } = event.currentTarget;
      const empty = Array.from(elements).find(control =>
        (control instanceof HTMLInputElement || control instanceof HTMLSelectElement) && control.required && !control.value.trim());
      const next = empty ? { field: empty.getAttribute("name")!, message: words.required } : check?.() ?? onDone();
      const found = next?.field ? elements.namedItem(next.field) : null;
      const control = found instanceof RadioNodeList ? found[0] : found;
      if (control instanceof HTMLElement) control.focus();
      setProblem(next && { ...next, field: control ? next.field : undefined });
    },
  };
}

export function WhoStep({ draft, onChoose }: { draft: Draft; onChoose: (kind: NewAccount["kind"]) => void }) {
  const { t } = useLang();
  return (
    <Stack>
      <ChoiceList>
        {(["merchant", "driver"] as const).map(kind => (
          <ListRow key={kind} title={t(role[kind])} detail={t(words[kind])}
            leading={<Icon name={kind === "merchant" ? "shop" : "truck"} />} trailing={<Icon name="forward" />}
            selected={draft.kind === kind || undefined} onClick={() => onChoose(kind)} />
        ))}
      </ChoiceList>
      <SimulatedNote>{t(words.browserOnly)}</SimulatedNote>
    </Stack>
  );
}

export function PhoneStep({ draft, email, confirmed, ...step }: StepProps & { email?: string; confirmed: boolean }) {
  const { t } = useLang();
  const { change, error, submit } = useStep(step);
  return (
    <form noValidate onSubmit={submit()}>
      <Stack>
        {email && <Text tone="muted"><Ltr>{email}</Ltr></Text>}
        <Field label={t(words.phone)} error={error("phone")}>
          <PhoneInput name="phone" required value={draft.phone ?? ""}
            onChange={event => change({ phone: event.currentTarget.value })} />
        </Field>
        <Button type="submit" full>{t(confirmed ? words.next : signInWords.getCode)}</Button>
      </Stack>
    </form>
  );
}

function NameField({ value = "", error, onChange }: { value?: string; error?: string | false; onChange: (name: string) => void }) {
  const { t } = useLang();
  return (
    <Field label={t(words.yourName)} error={error}>
      <TextInput name="name" dir="auto" autoComplete="name" maxLength={60} required value={value}
        onChange={event => onChange(event.currentTarget.value)} />
    </Field>
  );
}

export function ShopStep({ draft, ...step }: StepProps) {
  const { t } = useLang();
  const { change, error, notice, submit } = useStep(step);
  return (
    <form noValidate onSubmit={submit()}>
      <Stack>
        {notice}
        <Field label={t(words.shopName)} error={error("shopName")}>
          <TextInput name="shopName" dir="auto" autoComplete="organization" maxLength={60} required value={draft.shopName ?? ""}
            onChange={event => change({ shopName: event.currentTarget.value })} />
        </Field>
        <NameField value={draft.name} error={error("name")} onChange={name => change({ name })} />
        <PickupTown value={draft.pickup} error={error("pickup")} onChange={pickup => change({ pickup })} />
        <Button type="submit" full>{t(words.title)}</Button>
      </Stack>
    </form>
  );
}

export function VehicleStep({ draft, ...step }: StepProps) {
  const { t } = useLang();
  const { change, error, submit } = useStep(step);
  return (
    <form noValidate onSubmit={submit(() =>
      vehicleKinds.some(kind => kind === draft.vehicle) ? undefined : { field: "vehicle", message: words.chooseVehicle })}>
      <Stack>
        <NameField value={draft.name} error={error("name")} onChange={name => change({ name })} />
        <Field label={t(carryWords.vehicle)} error={error("vehicle")}>
          <RadioCards name="vehicle" className="grid-cols-2" defaultValue={draft.vehicle} onChange={vehicle => change({ vehicle })}
            options={vehicleKinds.map(kind => ({ value: kind, title: t(vehicleKind[kind]) }))} />
        </Field>
        <Button type="submit" full>{t(words.next)}</Button>
      </Stack>
    </form>
  );
}

export function AreasStep({ draft, ...step }: StepProps) {
  const { t } = useLang();
  const { areas } = useAppState();
  const { change, error, notice, submit } = useStep(step);
  const chosen = draft.areaIds ?? [];
  return (
    <form noValidate onSubmit={submit()}>
      <Stack>
        {notice}
        <Field label={<span className="sr-only">{t(words.areas)}</span>} error={error("areaIds")}>
          <fieldset className="grid grid-cols-2 gap-x-2">
            {areas.filter(area => area.active).map(({ id, name }) => (
              <Checkbox key={id} name="areaIds" label={t(name)} checked={chosen.includes(id)}
                onChange={event => change({ areaIds: event.currentTarget.checked ? [...chosen, id] : chosen.filter(item => item !== id) })} />
            ))}
          </fieldset>
        </Field>
        <Button type="submit" full>{t(words.send)}</Button>
      </Stack>
    </form>
  );
}

export function problemFor(code: keyof typeof errorText, field?: string): Problem {
  return { field, message: field === "areaIds" ? words.chooseArea : errorText[code] };
}
