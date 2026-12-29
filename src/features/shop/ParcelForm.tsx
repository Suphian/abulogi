"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ContactFields, Disclosure, PriceSummary } from "@/components";
import { useNow, useRun } from "@/data";
import { isHeavy, parcelsFor, servedTowns, suggestFee, type Customer, type Parcel, type ParcelSize, type Text2 } from "@/domain";
import { storedText } from "@/domain/demoText";
import { nextInvoiceFor } from "@/domain/merchant";
import { lastDropOffFor } from "@/domain/merchantHistory";
import { canChangePickup, pickupOf, pickupPlacesFor } from "@/domain/pickups";
import { mobile } from "@/domain/rules";
import { parcelDefaultsFor } from "@/domain/shopSettings";
import { SendTracking } from "@/features/tracking/SendTracking";
import { errorText, kilogram, parcelSize, parcelSizeLimit, useLang } from "@/i18n";
import {
  Button, Divider, EmptyState, Field, Grid, Ltr, MoneyInput, Notice,
  RadioCards, Row, Select, Stack, Text, TextInput, useToast, WeightInput,
} from "@/ui";
import { useDesktop } from "@/ui/frame";
import { address } from "./address/strings";
import { FragileSwitch } from "./carry/FragileSwitch";
import { VehicleLine } from "./carry/VehicleLine";
import { CustomerInput } from "./customers/CustomerInput";
import { CustomerUpdate } from "./customers/CustomerUpdate";
import { fieldsFor, parseMapPin, toDraft, westernDigits, type DraftFields } from "./draft";
import { chosenPlace, pickupChoice } from "./places/choice";
import { dropOffAt, holdsDropOff, resolvedDropOff } from "./places/dropOff";
import { DropOffPlace } from "./places/DropOffPlace";
import { PickupField } from "./places/PickupMenu";
import { chosenFields, customerFields, fillUsual, pinnedPlace } from "./prefill";
import { shipmentPath, useShop } from "./shop";
import { words } from "./strings";

type Problem = { field?: string; message: Text2 };
type WorkingFields = DraftFields & { addressPhone?: string; previousTotal?: string };

const choices = "grid-cols-[repeat(auto-fit,minmax(min(100%,140px),1fr))]";

function loadDraft(key: string, parcel?: Parcel, heavy?: boolean) {
  const fields = fieldsFor(parcel, heavy);
  try {
    const raw = sessionStorage.getItem(key);
    const saved = raw && JSON.parse(raw);
    // Keep older drafts usable when optional fields are added.
    if (saved?.fields && typeof saved.fields === "object") {
      saved.fields.whatsapp ??= fields.whatsapp;
      saved.fields.email ??= fields.email;
      saved.fields.pickupAt ??= fields.pickupAt;
      // A draft from before a fee change can restore the other edits only.
      if (parcel && saved.expectedFeeAgorot !== parcel.feeAgorot) saved.fields.feeAgorot = fields.feeAgorot;
      saved.fields.pickupMode ??= saved.fields.pickupAt ? "scheduled" : "asap";
      delete saved.fields.contents;
      // The old total included delivery. Keep it as a reference, so nobody adds the fee twice.
      if (typeof saved.fields.amountDueAgorot === "string" && saved.fields.itemAgorot === undefined) {
        saved.fields.previousTotal = westernDigits(saved.fields.amountDueAgorot.trim());
        saved.fields.itemAgorot = "";
        delete saved.fields.amountDueAgorot;
      }
      saved.fields.feeAgorot ??= fields.feeAgorot;
      saved.fields.prepaidAgorot ??= fields.prepaidAgorot;
      saved.fields.vehicles ??= fields.vehicles;
      saved.fields.fragile ??= fields.fragile;
      saved.fields.tracking ??= fields.tracking;
      saved.fields.customerId ??= fields.customerId;
      saved.fields.updateCustomer ??= fields.updateCustomer;
      saved.fields.pickup ??= fields.pickup;
      const grams = Number(saved.fields.weightGrams);
      saved.fields.weight ??= grams > 0 ? String(grams / 1000) : fields.weight;
      delete saved.fields.weightGrams;
      // A half-typed map link has no field to finish it in any more.
      if (!parseMapPin(String(saved.fields.mapPin))) saved.fields.mapPin = "";
    }
    if (saved && typeof saved.submitKey === "string" &&
      Object.keys(fields).every(field => typeof saved.fields?.[field] === "string") &&
      ["small", "medium", "large"].includes(saved.fields.size) &&
      ["asap", "scheduled"].includes(saved.fields.pickupMode) &&
      ["prepaid", "on_delivery"].includes(saved.fields.payment)) {
      return { fields: saved.fields as DraftFields, submitKey: saved.submitKey as string };
    }
  } catch {
    // Storage can be blocked on a phone. The form still works in memory.
  }
  return { fields, submitKey: crypto.getRandomValues(new Uint32Array(4)).join("-") };
}

export function ParcelForm({ parcel, customer }: { parcel?: Parcel; customer?: Customer }) {
  const { state, actor, allowed, user, shopId } = useShop();
  const { t, say } = useLang();
  const desktop = useDesktop();
  const router = useRouter();
  const run = useRun();
  // A parcel started from a customer has its own draft, so another half-typed one is left alone.
  const draftId = parcel?.id ?? (customer ? `new.${customer.id}.${customer.updatedAt}` : "new");
  const storageKey = `abulogi.draft.${shopId}.${user?.id}.${draftId}`;
  const usual = parcelDefaultsFor(state, actor);
  const [expectedFeeAgorot] = useState(parcel?.feeAgorot);
  const [initial] = useState(() => fillUsual(
    loadDraft(storageKey, parcel, !!parcel && isHeavy(parcel)), usual, parcel,
    customer && customerFields(customer, state.areas)));
  const [stored, setFields] = useState<WorkingFields>(initial.fields);
  const fields = resolvedDropOff(state.areas, stored);
  const [customFee, setCustomFee] = useState(!!initial.fields.feeAgorot);
  const [source, setSource] = useState<WorkingFields>(initial.fields);
  const [error, setError] = useState<Problem>();
  const toast = useToast();
  const warned = useRef(false);
  const [destination, setDestination] = useState<string>();
  // AbuLogi numbers the parcel unless the shop types its own, now or in a restored draft.
  const [ownNumber, setOwnNumber] = useState(!parcel && !!initial.fields.invoiceNumber.trim());
  const [savedNumber, setSavedNumber] = useState(parcel?.invoiceNumber);
  const sent = useRef(false);
  const area = state.areas.find(item => item.id === fields.areaId);
  const pinned = !!parseMapPin(fields.mapPin);
  const now = useNow();
  const places = pickupPlacesFor(state, actor);
  // A driver who accepted agreed to the place, so it is only shown.
  const open = !parcel || canChangePickup(parcel);
  const chosen = open ? chosenPlace(fields.pickup, places) : undefined;
  const pickup = chosen ?? (parcel ? pickupOf(state, parcel) : places[0]);
  const details = { ...toDraft(fields, area, parcel), pickup: chosen && pickupChoice(fields.pickup) };
  const suggestion = customFee || !fields.locality ? null : suggestFee(state, actor,
    fields.weight ? details : { ...details, weightGrams: undefined }, now);
  const fee = suggestion ? String(suggestion.feeAgorot / 100) : fields.feeAgorot;
  const draft = suggestion ? { ...details, feeAgorot: suggestion.feeAgorot } : details;
  const sizes: ParcelSize[] = ["small", "medium", "large"];
  const heavy = isHeavy(draft);
  const invoiceNumber = savedNumber ?? nextInvoiceFor(state, actor) ?? "";
  const last = !parcel && lastDropOffFor(state, actor, fields.phone);
  const copied = last && fields.addressPhone === last.phone;
  // A chosen customer usually brings this same address.
  const known = last && holdsDropOff(fields, last);
  /** Whoever filled in the address until now. */
  const earlier = copied ? last : state.customers?.find(item => item.id === fields.customerId) ?? parcel?.buyer;

  useEffect(() => {
    if (!destination) return;
    // Let a second tap land on the inert form, never on an action on the next screen.
    if (!window.matchMedia("(pointer: coarse)").matches) return router.replace(destination);
    const timer = window.setTimeout(() => router.replace(destination), 320);
    return () => window.clearTimeout(timer);
  }, [destination, router]);

  useEffect(() => {
    if (sent.current || stored === initial.fields) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ fields: stored, submitKey: initial.submitKey, expectedFeeAgorot }));
    } catch {
      if (!warned.current) toast(t(words.notSaved), "warn");
      warned.current = true;
    }
  }, [storageKey, stored, initial, expectedFeeAgorot, t, toast]);

  if (!allowed(parcel ? "editParcel" : "createParcel")) return <EmptyState title={t(errorText.not_allowed)} />;
  if (!servedTowns(state.areas).some(town => town.open)) return <EmptyState title={t(words.noAreas)} />;

  function change(values: Partial<WorkingFields>) {
    if (values.feeAgorot !== undefined) setCustomFee(true);
    setFields(previous => {
      // A copied destination belongs to one number, even after restoring a saved draft.
      if (previous.addressPhone && values.phone !== undefined && mobile(values.phone) !== previous.addressPhone) {
        return { ...previous, addressPhone: undefined, areaId: "", locality: "", landmark: "", mapPin: "",
          ...pinnedPlace(previous, earlier), ...values };
      }
      return { ...previous, ...values };
    });
    setError(undefined);
  }

  function choose(person: Customer) {
    const theirs = chosenFields(person, fields, state.areas, earlier);
    setSource(previous => ({ ...previous, ...theirs }));
    change({ ...theirs, addressPhone: undefined });
  }

  function input(key: keyof DraftFields) {
    // Keep raw draft values in session storage, even across language switches.
    const original = key === "landmark" && copied ? last.landmark :
      key === "name" || key === "landmark" ? source[key] : undefined;
    const value = fields[key] === original ? say(original) : fields[key];
    return {
      name: key, value, required: !["whatsapp", "email"].includes(key) && !(key === "landmark" && pinned),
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

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sent.current) return;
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
      if (control instanceof HTMLButtonElement && control.name === "mapPin") {
        if (!fields.areaId) return show({ field: "mapPin", message: pinned ? words.outside : words.pinDelivery });
        if (!area?.active || area.paused || !details.buyer.locality.en) {
          return show({ field: "mapPin", message: errorText.area_unavailable });
        }
      }
      if ((control instanceof HTMLInputElement || control instanceof HTMLSelectElement) &&
        control.required && !control.disabled && !control.value.trim()) {
        return show({ field: control.name, message: words.required });
      }
    }
    const choice = { customerId: fields.customerId, updateCustomer: fields.updateCustomer };
    const result = run(parcel
      ? { type: "editParcel", parcelId: parcel.id, draft, expectedFeeAgorot, ...choice }
      : { type: "createParcel", submitKey: initial.submitKey, draft, ...choice, sendTracking: fields.tracking === "yes" },
    { success: parcel && words.saved });
    if (!result.ok) {
      const { field, code } = result.error;
      return show({ field: field === "areaId" || field === "locality" ? "mapPin" : field, message: errorText[code] });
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

  const handling = (
    <Grid gap={3}>
      <VehicleLine value={draft.vehicles ?? []} size={fields.size} heavy={heavy}
        onChange={kinds => change({ vehicles: kinds.join(",") })} />
      <FragileSwitch checked={!!draft.fragile} onChange={on => change({ fragile: on ? "yes" : "" })} />
    </Grid>
  );

  return (
    <form onSubmit={submit} noValidate autoComplete="off" inert={!!destination}>
      <Stack gap={4}>
        <Grid gap={3} className="items-start">
          <Stack gap={3}>
            <PickupField place={pickup} error={problem("pickup")} onChange={open ? pickup => change({ pickup }) : undefined} />
            <Field {...label("pickupMode")}>
              <RadioCards name="pickupMode" value={fields.pickupMode} className={choices}
                onChange={pickupMode => change({ pickupMode })}
                options={[
                  { value: "asap", title: t(words.asap) },
                  { value: "scheduled", title: t(words.scheduled) },
                ]} />
            </Field>
            {fields.pickupMode === "scheduled" && (
              <Field {...label("pickupAt")}>
                <TextInput {...input("pickupAt")} type="datetime-local" dir="ltr" />
              </Field>
            )}
          </Stack>
          <DropOffPlace areas={state.areas} near={pickup} fields={fields}
            landmark={input("landmark")} problem={problem} onChange={change} />
        </Grid>
        <Divider />
        <Grid gap={3} className="items-start">
          <Field {...label("name")}><CustomerInput {...input("name")} by="name" dir="auto" onChoose={choose} /></Field>
          {/* Any one of the three is enough. */}
          <Stack gap={2}>
            <Field {...label("phone")}>
              <CustomerInput {...input("phone")} by="phone" required={!fields.whatsapp && !fields.email} onChoose={choose} />
            </Field>
            <ContactFields whatsapp={{ ...input("whatsapp"), error: problem("whatsapp") }}
              email={{ ...input("email"), error: problem("email") }} />
          </Stack>
        </Grid>
        {last && (copied || !known) && <Row gap={2} className="justify-between" aria-live="polite">
          {copied ? <Text tone="muted">{t(address.applied)}</Text> : <>
            <Stack gap={1} className="min-w-0">
              <Text tone="muted">{t(address.last)}{t(address.separator)}<bdi>{say(last.name)}</bdi></Text>
              <Text>{t(last.locality)}{last.landmark && <>{t(address.separator)}<bdi>{say(last.landmark)}</bdi></>}</Text>
            </Stack>
            <Button variant="secondary" onClick={() => change({
              addressPhone: last.phone, landmark: last.landmark,
              ...(last.mapPin ? dropOffAt(state.areas, last.mapPin) :
                pinnedPlace(fields, earlier) ?? { areaId: last.areaId, locality: last.locality.en, mapPin: "" }),
            })}>{t(address.reuse)}</Button>
          </>}
        </Row>}
        <CustomerUpdate buyer={draft.buyer} chosen={fields.customerId} parcel={parcel}
          value={fields.updateCustomer} onChange={updateCustomer => change({ updateCustomer })} />
        <Divider />
        <div className="grid grid-cols-[minmax(0,2fr)_minmax(108px,1fr)] gap-3">
          <Field {...label("size")}>
            <Select {...input("size")} options={sizes.map(value => ({
              value, label: [t(parcelSize[value]), t(parcelSizeLimit[value])].join(" · "),
            }))} />
          </Field>
          <Field {...label("weight")}>
            <WeightInput {...input("weight")} unit={t(kilogram)} />
          </Field>
        </div>
        {desktop ? handling : (
          <Disclosure title={t(words.handling)} open={!!(initial.fields.vehicles || initial.fields.fragile)}>
            {handling}
          </Disclosure>
        )}
        <Field {...label("payment")}>
          <RadioCards name="payment" value={fields.payment} className={choices} onChange={payment => change({ payment })}
            options={[
              { value: "on_delivery", title: t(words.on_delivery) },
              { value: "prepaid", title: t(words.prepaid) },
            ]} />
        </Field>
        <Grid gap={3} min={140} className="items-start">
          {fields.payment === "on_delivery" ? (
            <Field {...label("itemAgorot")} hint={!fields.itemAgorot && fields.previousTotal &&
              t(words.previousTotal, { total: fields.previousTotal })}>
              <MoneyInput {...input("itemAgorot")} />
            </Field>
          ) : (
            <Field {...label("prepaidAgorot")} optional={t(words.optional)} hint={t(words.prepaidHint)}>
              <MoneyInput {...input("prepaidAgorot")} required={false} />
            </Field>
          )}
          <Field {...label("feeAgorot")}>
            <MoneyInput {...input("feeAgorot")} value={fee} required={customFee || !!suggestion} />
          </Field>
        </Grid>
        {!parcel && <SendTracking checked={fields.tracking === "yes"}
          onChange={on => change({ tracking: on ? "yes" : "" })} />}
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
        <Button type="submit" busy={!!destination} size="large" className="sm:self-end">
          {t(parcel ? words.save : words.create)}
        </Button>
      </Stack>
    </form>
  );
}
