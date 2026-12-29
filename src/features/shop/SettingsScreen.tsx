"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { WhatsAppField } from "@/components";
import { screens, words as common } from "@/components/strings";
import { useRun } from "@/data";
import type { Command, ParcelSize, PaymentType, Text2, VehicleKind } from "@/domain";
import { storedText } from "@/domain/demoText";
import { contactFields, mobile, whatsappFor } from "@/domain/phone";
import { shopSettingsFor } from "@/domain/shopSettings";
import { Verification } from "@/features/office/common";
import { w } from "@/features/office/strings";
import { words as signIn } from "@/features/sign-in/strings";
import { errorText, parcelSize, useLang } from "@/i18n";
import {
  Button, EmptyState, Field, Grid, Notice, PhoneInput, RadioCards, Row, Segments, Select, Stack, Text, TextInput,
  Workspace,
} from "@/ui";
import { Icon } from "@/ui/icons";
import { FragileSwitch } from "./carry/FragileSwitch";
import { VehicleLine } from "./carry/VehicleLine";
import { fieldsFor } from "./draft";
import { PickupPlaces } from "./places/PickupPlaces";
import { placesWords } from "./places/strings";
import { useShop } from "./shop";
import { settings, words } from "./strings";

type Saved = NonNullable<ReturnType<typeof shopSettingsFor>>;
type Values = {
  contactName: string; phone: string; whatsapp: string; town: string; size: ParcelSize; vehicles: VehicleKind[];
  fragile: boolean; payment: PaymentType;
};

const townKey = (town: { areaId: string; locality: Text2 }) => town.areaId + "/" + town.locality.en;

function Group({ title, children }: { title: Text2; children: ReactNode }) {
  const { t } = useLang();
  return <Stack><Text as="h2" strong size="lead">{t(title)}</Text>{children}</Stack>;
}

export function SettingsScreen() {
  const { t, theme, setTheme } = useLang();
  const { state, actor } = useShop();
  const saved = shopSettingsFor(state, actor);
  return <Workspace width="reading" title={t(screens.shopSettings)}>
    {!saved ? <EmptyState title={t(errorText.not_allowed)} /> : (
      <Stack gap={8}>
        <SettingsForm saved={saved} />
        {/* This list saves on its own, so it stays outside the form above. */}
        <Group title={placesWords.title}><PickupPlaces /></Group>
        <Group title={settings.look}>
          <div>
            <Segments label={t(settings.look)} value={theme} onChange={setTheme}
              options={(["light", "dark", "system"] as const).map(value => ({ value, label: t(common[value]) }))} />
          </div>
        </Group>
      </Stack>
    )}
  </Workspace>;
}

function SettingsForm({ saved }: { saved: Saved }) {
  const { state } = useShop();
  const { t, say } = useLang();
  const run = useRun();
  const form = useRef<HTMLFormElement>(null);
  // Only what someone touched here. The rest follows the saved shop, even if staff change it in another tab.
  const [touched, setTouched] = useState<Partial<Values>>({});
  const [problem, setProblem] = useState<{ field?: string; message: Text2 }>();
  const [done, setDone] = useState(false);
  const [checking, setChecking] = useState<Command>();
  const { contactName, defaults } = saved;
  const { size, payment } = { ...fieldsFor(), ...defaults };
  const values: Values = {
    contactName: say(contactName), ...contactFields(saved), size, payment, town: defaults.town ? townKey(defaults.town) : "",
    vehicles: defaults.vehicles ?? [], fragile: !!defaults.fragile,
    ...touched,
  };
  const towns = state.areas.filter(area => area.active).flatMap(area => area.localities.map(locality => {
    const town = { areaId: area.id, locality };
    const label = locality.en === area.name.en ? t(locality) : t(locality) + " · " + t(area.name);
    return { town, value: townKey(town), disabled: !!area.paused,
      label: area.paused ? t(words.unavailableArea, { area: label }) : label };
  }));

  function change(next: Partial<Values>) {
    setTouched(previous => ({ ...previous, ...next }));
    setProblem(undefined);
    setDone(false);
  }

  function field(name: keyof Values, label: Text2) {
    return { label: t(label), error: problem?.field === name && t(problem.message) };
  }

  function show(name: string | undefined, message: Text2) {
    const control = name && form.current?.elements.namedItem(name);
    if (control instanceof HTMLElement) {
      control.focus();
      control.scrollIntoView({ block: "center" });
    }
    setProblem({ field: control ? name : undefined, message });
  }

  function commit(command: Command) {
    setChecking(undefined);
    const result = run(command, { success: words.saved });
    if (!result.ok) {
      const { code, field } = result.error;
      return show(field, code === "missing_field" ? words.required : errorText[code]);
    }
    setTouched({});
    setDone(true);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem(undefined);
    setDone(false);
    const command: Command = {
      type: "saveShopSettings", contactName: storedText(values.contactName, contactName),
      phone: values.phone, whatsapp: values.whatsapp,
      defaults: {
        // A choice nobody touched stays unset, so it keeps following the app's own default.
        size: touched.size ?? defaults.size, payment: touched.payment ?? defaults.payment,
        vehicles: values.vehicles, fragile: values.fragile,
        town: towns.find(item => item.value === values.town)?.town,
      },
    };
    // Payout notices go to the phone and staff write to the WhatsApp number, so a new one needs a code, as it
    // does for staff. Never ask for a code when the save would be refused anyway.
    const phone = mobile(values.phone), whatsapp = whatsappFor(values);
    const changed = phone !== mobile(saved.phone) || whatsapp !== whatsappFor(saved);
    if (values.contactName.trim() && phone && whatsapp && changed) setChecking(command);
    else commit(command);
  }

  return <>
    <form ref={form} onSubmit={save} noValidate>
      <Stack gap={8}>
        <Grid gap={3} className="items-start">
          <Field {...field("contactName", w.contact)}>
            <TextInput name="contactName" autoComplete="name" dir="auto" required value={values.contactName}
              onChange={event => change({ contactName: event.currentTarget.value })} />
          </Field>
          <Stack gap={2}>
            <Field {...field("phone", w.phone)}>
              <PhoneInput name="phone" required value={values.phone}
                onChange={event => change({ phone: event.currentTarget.value })} />
            </Field>
            <WhatsAppField value={values.whatsapp} error={field("whatsapp", common.whatsappName).error}
              onChange={event => change({ whatsapp: event.currentTarget.value })} />
          </Stack>
        </Grid>
        <Group title={settings.parcels}>
          <Grid gap={3} className="items-start">
            <Field {...field("town", words.locality)}>
              <Select name="town" value={values.town} onChange={event => change({ town: event.currentTarget.value })}
                options={[{ value: "", label: t(settings.eachTime) }, ...towns]} />
            </Field>
            <Field {...field("size", words.size)}>
              <Select name="size" value={values.size}
                onChange={event => change({ size: event.currentTarget.value as ParcelSize })}
                options={(["small", "medium", "large"] as const).map(value => ({ value, label: t(parcelSize[value]) }))} />
            </Field>
          </Grid>
          <Grid gap={3}>
            <VehicleLine value={values.vehicles} size={values.size} heavy={false}
              onChange={vehicles => change({ vehicles })} />
            <FragileSwitch checked={values.fragile} onChange={fragile => change({ fragile })} />
          </Grid>
          <Field {...field("payment", words.payment)}>
            <RadioCards name="payment" value={values.payment} onChange={payment => change({ payment })}
              options={[
                { value: "on_delivery", title: t(words.on_delivery) },
                { value: "prepaid", title: t(words.prepaid) },
              ]} />
          </Field>
        </Group>
        {problem && !problem.field && <Notice title={t(problem.message)} tone="bad" />}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
          {done && <Row gap={2}><Icon name="confirmed" play /><Text tone="good">{t(words.saved)}</Text></Row>}
          <Button type="submit" size="large" variant={checking ? "secondary" : "primary"}>{t(words.save)}</Button>
        </div>
      </Stack>
    </form>
    {checking && <Verification title={signIn.sampleCode} label={signIn.code}
      onClose={() => setChecking(undefined)} onVerify={() => commit(checking)} />}
  </>;
}
