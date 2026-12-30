import { useId, useState } from "react";
import { parseShekels, type DriverOffer, type Text2 } from "@/domain";
import { emptyFilters, sortOptions, type OfferFilters, type OfferSort } from "@/domain/offerFilters";
import { useLang } from "@/i18n";
import { Button, Card, DayInput, Field, MoneyInput, Select, Text, TextInput } from "@/ui";
import { words as driver } from "../strings";
import { words } from "./strings";

export function Filters({ offers, count, value, change, onLocation, order, setOrder }: {
  order: OfferSort; setOrder(order: OfferSort): void;
  offers: DriverOffer[]; count: number; value: OfferFilters;
  change(value: OfferFilters): void; onLocation?: () => void;
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const id = useId();
  const any = { value: "", label: t(words.any) };
  const active = Object.values(value).some(Boolean);
  function input(key: keyof OfferFilters) {
    return {
      value: value[key],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        change({ ...value, [key]: event.currentTarget.value, ...(key === "day" && { date: "" }) }),
    };
  }
  function towns(key: "from" | "to", places: { town: Text2 }[]) {
    const items = new Map(places.map(({ town }) => [town.en, t(town)]));
    if (value[key] && !items.has(value[key])) items.set(value[key], value[key]);
    return [any, ...Array.from(items, ([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label))];
  }
  const options = (keys: (keyof typeof words)[]) => [any, ...keys.map(key => ({ value: key, label: t(words[key]) }))];
  return (
    <Card className="mb-4 grid gap-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant={active ? "primary" : "secondary"} aria-expanded={open} aria-controls={id}
          onClick={() => setOpen(!open)}>{t(words.filters)}</Button>
        <Text strong role="status"><bdi dir="ltr">{count} / {offers.length}</bdi></Text>
        <label className="order-last flex w-full min-w-0 flex-wrap items-center gap-2 sm:order-none sm:w-auto">
          <Text strong>{t(words.sortBy)}</Text>
          <Select className="min-w-0 flex-1" value={order} onChange={e => setOrder(e.target.value as OfferSort)}
            options={sortOptions.map(key => ({ value: key, label: t(words[key]) }))} />
        </label>
        {active && <Button variant="quiet" onClick={() => change(emptyFilters)}>{t(words.clear)}</Button>}
        {onLocation && <Button variant="secondary" onClick={onLocation}>{t(driver.share)}</Button>}
      </div>
      {order === "nearest" && offers.length > 0 && offers[0].pickupKm == null &&
        <Text role="status" tone="muted">{t(words.missing)}</Text>}
      <div id={id} hidden={!open}>
        <div className="grid min-w-0 gap-3 py-2 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t(words.minimum)} error={value.pay && parseShekels(value.pay) == null ? t(words.invalid) : undefined}>
            <MoneyInput {...input("pay")} />
          </Field>
          <Field label={t(words.maxPickup)} hint={offers.length && offers[0].pickupKm == null ? t(words.missing) : undefined}>
            <TextInput type="number" inputMode="decimal" min={0} step="any" {...input("pickup")} />
          </Field>
          <Field label={t(words.maxTrip)}>
            <TextInput type="number" inputMode="decimal" min={0} step="any" {...input("route")} />
          </Field>
          <Field label={t(words.pickupTown)}>
            <Select {...input("from")} options={towns("from", offers.flatMap(o => o.pickups))} />
          </Field>
          <Field label={t(words.dropTown)}>
            <Select {...input("to")} options={towns("to", offers.flatMap(o => o.dropoffs))} />
          </Field>
          <Field label={t(words.timing)}>
            <Select {...input("timing")} options={options(["asap", "scheduled"])} />
          </Field>
          <Field label={t(words.day)}>
            <Select {...input("day")} options={options(["today", "tomorrow", "week", "date"])} />
          </Field>
          {value.day === "date" && <Field label={t(words.date)}><DayInput {...input("date")} /></Field>}
        </div>
      </div>
    </Card>
  );
}
