"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Money } from "@/components";
import { useRun } from "@/data";
import { feeFor, parcelsFor, type Parcel, type ParcelSize, type Text2 } from "@/domain";
import { storedText } from "@/domain/demoText";
import { inventoryFor, nextInvoiceFor } from "@/domain/merchant";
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
import { carryDraft } from "./carry/fields";
import { FragileSwitch } from "./carry/FragileSwitch";
import { VehicleLine } from "./carry/VehicleLine";
import { amountFor, fieldsFor, parseMapPin, toDraft, westernDigits, type DraftFields } from "./draft";
import { fillUsual } from "./prefill";
import { shipmentPath, useShop } from "./shop";
import { business, words } from "./strings";

type Problem = { field?: string; message: Text2 };
type WorkingFields = DraftFields & { addressPhone?: string };

function loadDraft(key: string, parcel?: Parcel) {
  const fields = fieldsFor(parcel);
  try {
    const raw = sessionStorage.getItem(key);
    const saved = raw && JSON.parse(raw);
    // Keep older drafts usable when optional fields are added.
    if (saved?.fields && typeof saved.fields === "object") {
      saved.fields.prepaidAgorot ??= fields.prepaidAgorot;
      saved.fields.stockSku ??= fields.stockSku;
      saved.fields.stockQuantity ??= fields.stockQuantity;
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
  const areas = state.areas.filter(item => item.active);
  const sizes: ParcelSize[] = ["small", "medium", "large"];
  const stock = inventoryFor(state, actor, parcel?.id);
  const selectedProduct = stock.find(i => i.sku === fields.stockSku);
  const invoiceNumber = savedNumber ?? nextInvoiceFor(state, actor) ?? "";
  const last = !parcel && lastDropOffFor(state, actor, fields.phone);

  useEffect(() => {
    if (!destination) return;
    // Let a second tap land on the inert form, never on an action on the next screen.
    if (!window.matchMedia("(pointer: coarse)").matches) return router.replace(destination);
    const timer = window.setTimeout(() => router.replace(destination), 320);
    return () => window.clearTimeout(timer);
  }, [destination, router]);
  const carry = carryDraft(fields);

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
      name: key, value, required: key !== "mapPin",
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        change({ [key]: storedText(westernDigits(event.currentTarget.value), original) }),
    };
  }

  function label(key: keyof DraftFields) {
    return { label: t(words[key]), error: error?.field === key && t(error.message) };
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
    const draft = toDraft(fields, area);
    const result = run(parcel
      ? { type: "editParcel", parcelId: parcel.id, draft }
      : { type: "createParcel", submitKey: initial.submitKey, draft },
    { success: parcel && words.saved });
    if (!result.ok) return show({ field: result.error.field, message: errorText[result.error.code] });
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
        <Grid gap={3}>
          <Field {...label("name")}><TextInput {...input("name")} dir="auto" /></Field>
          <Field {...label("phone")}><PhoneInput {...input("phone")} autoComplete="off" /></Field>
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
        {(stock.length > 0 || fields.stockSku) && (
          <Grid gap={3} min={190} className="items-start">
            <Field {...label("stockSku")} optional={t(words.optional)} hint={fields.stockSku && t(business.reserve)}>
              <Select name="stockSku" value={fields.stockSku}
                onChange={event => {
                  const sku = event.currentTarget.value;
                  const name = stock.find(i => i.sku === sku)?.name;
                  change({ stockSku: sku, stockQuantity: "1",
                    contents: name && (!fields.contents || fields.contents === selectedProduct?.name) ? name : fields.contents });
                }}
                options={[{ value: "", label: t(words.unlinked) },
                  ...(fields.stockSku && !selectedProduct ? [{ value: fields.stockSku, disabled: true,
                    label: t(words.unavailableProduct, { sku: fields.stockSku }) }] : []),
                  ...stock.map(i => ({ value: i.sku, disabled: i.quantity === 0,
                    label: [i.name, i.sku, t(business.unit, { n: i.quantity })].join(" · ") }))]} />
            </Field>
            {fields.stockSku && <Field {...label("stockQuantity")}>
              <TextInput {...input("stockQuantity")} type="number" inputMode="numeric" min={1} step={1} />
            </Field>}
          </Grid>
        )}
        <Grid gap={3} min={190}>
          <Field {...label("contents")}><TextInput {...input("contents")} dir="auto" /></Field>
          <Field {...label("size")}>
            <Select {...input("size")} options={sizes.map(value => ({ value, label: t(parcelSize[value]) }))} />
          </Field>
        </Grid>
        <Grid gap={3}>
          <VehicleLine value={carry.vehicles} size={fields.size} heavy={false}
            onChange={kinds => change({ vehicles: kinds.join(",") })} />
          <FragileSwitch checked={carry.fragile} onChange={on => change({ fragile: on ? "yes" : "" })} />
        </Grid>
        <Grid gap={3} className="items-start">
          <Field {...label("payment")}>
            <RadioCards name="payment" value={fields.payment} onChange={payment => change({ payment })}
              options={[
                { value: "on_delivery", title: t(words.on_delivery) },
                { value: "prepaid", title: t(words.prepaid) },
              ]} />
          </Field>
          {fields.payment === "on_delivery" ? (
            <Field {...label("amountDueAgorot")}><MoneyInput {...input("amountDueAgorot")} /></Field>
          ) : (
            <Field {...label("prepaidAgorot")} optional={t(words.optional)} hint={t(words.prepaidHint)}>
              <MoneyInput {...input("prepaidAgorot")} required={false} />
            </Field>
          )}
        </Grid>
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
          <Summary due={amountFor(fields)} fee={area && feeFor(area, fields.size, state.settings)} />
        </Stack>
        {error && !error.field && <Notice title={t(error.message)} tone="bad" />}
        <Button type="submit" busy={!!destination} disabled={locating} size="large" className="sm:self-end">
          {t(parcel ? words.save : words.create)}
        </Button>
      </Stack>
    </form>
  );
}

function Summary({ due, fee }: { due: number | null; fee?: number }) {
  const { t } = useLang();
  const net = due != null && fee != null ? due - fee : null;
  return (
    <Stack gap={2} aria-live="polite">
      <Row className="justify-between">
        <Text tone="muted">{t(words.door)}</Text>
        {due != null ? <Money agorot={due} /> : t(words.unknown)}
      </Row>
      <Row className="justify-between">
        <Text tone="muted">{t(words.deduction)}</Text>
        {fee != null ? <Money agorot={fee} /> : t(words.unknown)}
      </Row>
      <Row className="justify-between">
        <Text strong>{t(net != null && net < 0 ? words.netDeduction : words.receive)}</Text>
        {net != null ? <Text strong><Money agorot={Math.abs(net)} /></Text> : t(words.unknown)}
      </Row>
    </Stack>
  );
}
