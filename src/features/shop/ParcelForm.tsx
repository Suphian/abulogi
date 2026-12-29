"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ContactFields, Disclosure, PriceSummary } from "@/components";
import { useNow, useRun } from "@/data";
import { parcelsFor, suggestFee, type Parcel, type ParcelSize, type Text2 } from "@/domain";
import { storedText } from "@/domain/demoText";
import { nextInvoiceFor } from "@/domain/merchant";
import { lastDropOffFor } from "@/domain/merchantHistory";
import { mobile } from "@/domain/rules";
import { parcelDefaultsFor } from "@/domain/shopSettings";
import { errorText, parcelSize, useLang } from "@/i18n";
import {
  Button, Divider, EmptyState, Field, Grid, Ltr, MoneyInput, Notice, PhoneInput,
  RadioCards, Row, Select, Stack, Text, TextInput, useToast,
} from "@/ui";
import { Icon } from "@/ui/icons";
import { address } from "./address/strings";
import { FragileSwitch } from "./carry/FragileSwitch";
import { VehicleLine } from "./carry/VehicleLine";
import { fieldsFor, parseMapPin, toDraft, westernDigits, type DraftFields } from "./draft";
import { fillUsual } from "./prefill";
import { shipmentPath, useShop } from "./shop";
import { words } from "./strings";

type Problem = { field?: string; message: Text2 };
type WorkingFields = DraftFields & { addressPhone?: string };

function loadDraft(key: string, parcel?: Parcel) {
  const fields = fieldsFor(parcel);
  try {
    const raw = sessionStorage.getItem(key);
    const saved = raw && JSON.parse(raw);
    // Keep older drafts usable when optional fields are added.
    if (saved?.fields && typeof saved.fields === "object") {
      saved.fields.whatsapp ??= fields.whatsapp;
      saved.fields.email ??= fields.email;
      saved.fields.pickupName ??= fields.pickupName;
      saved.fields.pickupPin ??= fields.pickupPin;
      saved.fields.pickupAt ??= fields.pickupAt;
      saved.fields.weightGrams ??= fields.weightGrams;
      saved.fields.feeAgorot ??= fields.feeAgorot;
      saved.fields.prepaidAgorot ??= fields.prepaidAgorot;
      saved.fields.vehicles ??= fields.vehicles;
      saved.fields.fragile ??= fields.fragile;
    }
    if (saved && typeof saved.submitKey === "string" &&
      Object.keys(fields).every(field => typeof saved.fields?.[field] === "string") &&
      ["small", "medium", "large"].includes(saved.fields.size) &&
      ["prepaid", "on_delivery"].includes(saved.fields.payment)) {
      return { fields: saved.fields as DraftFields, submitKey: saved.submitKey as string };
    }
  } catch {
    // Storage can be blocked on a phone. The form still works in memory.
  }
  return { fields, submitKey: crypto.getRandomValues(new Uint32Array(4)).join("-") };
}

export function ParcelForm({ parcel }: { parcel?: Parcel }) {
  const { state, actor, allowed, user, shopId } = useShop();
  const { t, say } = useLang();
  const router = useRouter();
  const run = useRun();
  const storageKey = `abulogi.draft.${shopId}.${user?.id}.${parcel?.id ?? "new"}`;
  const [initial] = useState(() => fillUsual(loadDraft(storageKey, parcel), parcelDefaultsFor(state, actor), parcel));
  const [fields, setFields] = useState<WorkingFields>(initial.fields);
  const [customFee, setCustomFee] = useState(!!initial.fields.feeAgorot);
  const [error, setError] = useState<Problem>();
  const toast = useToast();
  const warned = useRef(false);
  const [locating, setLocating] = useState(false);
  const [destination, setDestination] = useState<string>();
  // AbuLogi numbers the parcel unless the shop types its own, now or in a restored draft.
  const [ownNumber, setOwnNumber] = useState(!parcel && !!initial.fields.invoiceNumber.trim());
  const [savedNumber, setSavedNumber] = useState(parcel?.invoiceNumber);
  const sent = useRef(false);
  const area = state.areas.find(item => item.id === fields.areaId);
  const now = useNow();
  const details = toDraft(fields, area, parcel);
  const suggestion = customFee ? null : suggestFee(state, actor, details, now);
  const fee = suggestion ? String(suggestion.feeAgorot / 100) : fields.feeAgorot;
  const draft = suggestion ? { ...details, feeAgorot: suggestion.feeAgorot } : details;
  const areas = state.areas.filter(item => item.active);
  const sizes: ParcelSize[] = ["small", "medium", "large"];
  const invoiceNumber = savedNumber ?? nextInvoiceFor(state, actor) ?? "";
  const last = !parcel && lastDropOffFor(state, actor, fields.phone);

  useEffect(() => {
    if (!destination) return;
    // Let a second tap land on the inert form, never on an action on the next screen.
    if (!window.matchMedia("(pointer: coarse)").matches) return router.replace(destination);
    const timer = window.setTimeout(() => router.replace(destination), 320);
    return () => window.clearTimeout(timer);
  }, [destination, router]);

  useEffect(() => {
    if (sent.current || fields === initial.fields) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ fields, submitKey: initial.submitKey }));
    } catch {
      if (!warned.current) toast(t(words.notSaved), "warn");
      warned.current = true;
    }
  }, [storageKey, fields, initial, t, toast]);

  if (!allowed(parcel ? "editParcel" : "createParcel")) return <EmptyState title={t(errorText.not_allowed)} />;
  if (!areas.some(item => !item.paused && item.localities.length)) return <EmptyState title={t(words.noAreas)} />;

  function change(values: Partial<WorkingFields>) {
    if (values.feeAgorot !== undefined) setCustomFee(true);
    setFields(previous => {
      // A copied destination belongs to one number, even after restoring a saved draft.
      if (previous.addressPhone && values.phone !== undefined && mobile(values.phone) !== previous.addressPhone) {
        return { ...previous, ...values, addressPhone: undefined, areaId: "", locality: "", landmark: "", mapPin: "" };
      }
      return { ...previous, ...values };
    });
    setError(undefined);
  }

  function input(key: keyof DraftFields) {
    // Keep raw draft values in session storage, even across language switches.
    const original = key === "landmark" && last && fields.addressPhone === last.phone ? last.landmark :
      key === "contents" || key === "name" || key === "landmark" ? initial.fields[key] : undefined;
    const value = fields[key] === original ? say(original) : fields[key];
    return {
      name: key, value, required: !["mapPin", "whatsapp", "email"].includes(key),
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        change({ [key]: storedText(westernDigits(event.currentTarget.value), original) }),
    };
  }

  function problem(key: keyof DraftFields) {
    return error?.field === key && t(error.message);
  }

  function label(key: keyof DraftFields & keyof typeof words) {
    return { label: t(words[key]), error: problem(key) };
  }

  function locate() {
    function failed() {
      setLocating(false);
      setError({ field: "mapPin", message: words.noLocation });
    }
    if (!navigator.geolocation) return failed();
    setLocating(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setLocating(false);
      change({ mapPin: `${coords.latitude}, ${coords.longitude}` });
    }, failed, { timeout: 12000, enableHighAccuracy: true });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sent.current || locating) return;
    const form = event.currentTarget;
    function show(problem: Problem) {
      const control = problem.field && form.elements.namedItem(problem.field);
      if (control instanceof HTMLElement) {
        const section = control.closest("details");
        if (section) section.open = true;
        control.focus();
        control.scrollIntoView({ block: "center" });
      }
      setError(control ? problem : { message: problem.message });
    }

    for (const control of form.elements) {
      if ((control instanceof HTMLInputElement || control instanceof HTMLSelectElement) &&
        control.required && !control.disabled && !control.value.trim()) {
        return show({ field: control.name, message: words.required });
      }
    }
    if (fields.mapPin.trim() && !parseMapPin(fields.mapPin)) {
      return show({ field: "mapPin", message: words.badPin });
    }
    if (fields.pickupPin.trim() && !fields.pickupName.trim()) return show({ field: "pickupName", message: words.required });
    if (fields.pickupPin.trim() && !parseMapPin(fields.pickupPin)) return show({ field: "pickupPin", message: words.badPin });
    const result = run(parcel
      ? { type: "editParcel", parcelId: parcel.id, draft }
      : { type: "createParcel", submitKey: initial.submitKey, draft },
    { success: parcel && words.saved });
    if (!result.ok) {
      const { field, code } = result.error;
      return show({ field, message: field === "weightGrams" ? words.badWeight : errorText[code] });
    }
    const saved = parcel ?? parcelsFor(result.value, actor).find(
      item => item.shopId === shopId && item.submitKey === initial.submitKey,
    );
    if (!saved) return show({ message: words.missing });
    sent.current = true;
    setDestination(shipmentPath(saved.id));
    // Another tab may have taken the number on screen, so confirm the one that was used.
    setSavedNumber(saved.invoiceNumber);
    if (!parcel) toast(t(words.created, { number: `\u2066${saved.invoiceNumber}\u2069` }), "good");
    try { sessionStorage.removeItem(storageKey); } catch { /* Nothing was stored. */ }
  }

  return (
    <form onSubmit={submit} noValidate autoComplete="off" inert={!!destination}>
      <Stack gap={4}>
        <Grid gap={3} className="items-start">
          <Field {...label("name")}><TextInput {...input("name")} dir="auto" /></Field>
          {/* Any one of the three is enough. */}
          <Stack gap={2}>
            <Field {...label("phone")}>
              <PhoneInput {...input("phone")} required={!fields.whatsapp && !fields.email} autoComplete="off" />
            </Field>
            <ContactFields whatsapp={{ ...input("whatsapp"), error: problem("whatsapp") }}
              email={{ ...input("email"), error: problem("email") }} />
          </Stack>
        </Grid>
        {last && <Row gap={2} className="justify-between" aria-live="polite">
          {fields.addressPhone === last.phone ? <Text tone="muted">{t(address.applied)}</Text> : <>
            <Stack gap={1} className="min-w-0">
              <Text tone="muted">{t(address.last)}{t(address.separator)}<bdi>{say(last.name)}</bdi></Text>
              <Text>{t(last.locality)}{t(address.separator)}<bdi>{say(last.landmark)}</bdi></Text>
            </Stack>
            <Button variant="secondary" disabled={locating} onClick={() => change({
              addressPhone: last.phone, areaId: last.areaId, locality: last.locality.en,
              landmark: last.landmark, mapPin: last.mapPin ? [last.mapPin.lat, last.mapPin.lng].join(", ") : "",
            })}>{t(address.reuse)}</Button>
          </>}
        </Row>}
        <Grid gap={3}>
          <Field {...label("areaId")}>
            <Select {...input("areaId")} onChange={e => change({ areaId: e.currentTarget.value, locality: "" })}
              options={[{ value: "", label: t(words.choose), disabled: true }, ...areas.map(item => {
                const disabled = !!item.paused || !item.localities.length;
                const name = t(item.name);
                return { value: item.id, label: disabled ? t(words.unavailableArea, { area: name }) : name, disabled };
              })]} />
          </Field>
          <Field {...label("locality")}>
            <Select {...input("locality")} disabled={!area}
              options={[{ value: "", label: t(words.choose), disabled: true },
                ...(area?.localities ?? []).map(item => ({ value: item.en, label: t(item) }))]} />
          </Field>
        </Grid>
        <Field {...label("landmark")}><TextInput {...input("landmark")} dir="auto" /></Field>
        <div className="flex flex-wrap items-end gap-x-2">
          <Field {...label("mapPin")} optional={t(words.optional)} className="min-w-0 grow basis-56">
            <TextInput {...input("mapPin")} dir={fields.mapPin ? "ltr" : undefined}
              placeholder={t(words.paste)} readOnly={locating} />
          </Field>
          <Button variant="quiet" icon={<Icon name="locate" />} busy={locating} onClick={locate}>
            {t(words.locate)}
          </Button>
        </div>
        <Divider />
        <Grid gap={3} min={190}>
          <Field {...label("contents")}><TextInput {...input("contents")} dir="auto" /></Field>
          <Field {...label("size")}>
            <Select {...input("size")} options={sizes.map(value => ({ value, label: t(parcelSize[value]) }))} />
          </Field>
        </Grid>
        <Grid gap={3}>
          <VehicleLine value={draft.vehicles ?? []} size={fields.size} heavy={false}
            onChange={kinds => change({ vehicles: kinds.join(",") })} />
          <FragileSwitch checked={!!draft.fragile} onChange={on => change({ fragile: on ? "yes" : "" })} />
        </Grid>
        <Disclosure title={t(words.pickupOptions)}>
          <Grid gap={3}>
            <Field {...label("pickupName")}>
              <TextInput {...input("pickupName")} required={false} dir="auto" placeholder={t(words.fromShop)} />
            </Field>
            <Field {...label("pickupPin")} optional={t(words.optional)}>
              <TextInput {...input("pickupPin")} required={false} dir="ltr" placeholder={t(words.paste)} />
            </Field>
          </Grid>
          <Grid gap={3}>
            <Field {...label("pickupAt")} hint={t(words.pickupNow)}>
              <TextInput {...input("pickupAt")} required={false} type="datetime-local" dir="ltr" />
            </Field>
            <Field {...label("weightGrams")} optional={t(words.optional)}>
              <TextInput {...input("weightGrams")} required={false} inputMode="numeric" dir="ltr" />
            </Field>
          </Grid>
        </Disclosure>
        <Grid gap={3} className="items-start">
          <Field {...label("payment")}>
            <RadioCards name="payment" value={fields.payment} onChange={payment => change({ payment })}
              options={[
                { value: "on_delivery", title: t(words.on_delivery) },
                { value: "prepaid", title: t(words.prepaid) },
              ]} />
          </Field>
          {fields.payment === "on_delivery" ? (
            <Field {...label("itemAgorot")}><MoneyInput {...input("itemAgorot")} /></Field>
          ) : (
            <Field {...label("prepaidAgorot")} optional={t(words.optional)} hint={t(words.prepaidHint)}>
              <MoneyInput {...input("prepaidAgorot")} required={false} />
            </Field>
          )}
        </Grid>
        <Field {...label("feeAgorot")}>
          <MoneyInput {...input("feeAgorot")} value={fee} required={customFee || !!suggestion} />
        </Field>
        <Divider />
        <Stack gap={ownNumber ? 4 : 2}>
          <Row gap={2} role="group" aria-label={t(words.invoiceNumber)} className={ownNumber ? "items-end" : undefined}>
            {ownNumber ? (
              <Field {...label("invoiceNumber")} className="grow basis-56">
                <TextInput {...input("invoiceNumber")} dir="ltr" required={false} placeholder={invoiceNumber}
                  autoFocus={!fields.invoiceNumber} />
              </Field>
            ) : <>
              <Text tone="muted" className="grow">{t(words.invoiceNumber)}</Text>
              <Ltr>{invoiceNumber}</Ltr>
            </>}
            {!parcel && (
              <Button variant="quiet" className="-me-2" onClick={() => {
                if (ownNumber) change({ invoiceNumber: "" });
                setOwnNumber(!ownNumber);
              }}>{t(ownNumber ? words.keepNumber : words.changeNumber)}</Button>
            )}
          </Row>
          <PriceSummary itemAgorot={draft.itemAgorot} feeAgorot={draft.feeAgorot}
            prepaid={fields.payment === "prepaid"}
            settings={parcel ? { ...state.settings, serviceFeeBps: parcel.serviceFeeBps } : state.settings} />
        </Stack>
        {error && !error.field && <Notice title={t(error.message)} tone="bad" />}
        <Button type="submit" busy={!!destination} disabled={locating} size="large" className="sm:self-end">
          {t(parcel ? words.save : words.create)}
        </Button>
      </Stack>
    </form>
  );
}
