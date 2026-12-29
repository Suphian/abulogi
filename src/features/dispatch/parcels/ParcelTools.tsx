"use client";

import { useEffect, useRef, useState } from "react";
import type { ParcelLineOptions } from "@/components";
import { sorts, statuses, views, type ParcelFilters, type parcelViews } from "@/domain/parcelViews";
import { parcelStatus, runTiming, shopLabelText, useLang } from "@/i18n";
import { Button, Chips, Dialog, Field, Row, SearchInput, Select, Stack, type SelectOption } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { navigate } from "../shared";
import { s } from "../strings";
import { clear } from "./filters";
import { p } from "./strings";

const viewLabels = { open: p.open, late: runTiming.late, free: s.noDriver, collect: p.collect, delivered: p.delivered };

type FieldFilter = { key: "area" | "shop" | "courier" | "status"; label: string; options: SelectOption[] };

export function ParcelTools({ filters, result, options }: {
  filters: ParcelFilters;
  result: NonNullable<ReturnType<typeof parcelViews>>;
  options: ParcelLineOptions;
}) {
  const { t } = useLang();
  const desktop = useDesktop();
  const [dialog, setDialog] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const query = filters.q ?? "";
  // Leave typing and composition to the input. Reflect Back, Forward and Clear
  // without replacing a newer keystroke while the router catches up.
  useEffect(() => {
    const current = new URLSearchParams(window.location.search).get("q") ?? "";
    if (search.current && current === query && search.current.value !== query) search.current.value = query;
  }, [query]);

  function change(values: Record<string, string | null>, replace = false) {
    navigate({ chip: null, status: filters.status ?? null, parcel: null, limit: null, ...values }, replace);
  }

  const fields: FieldFilter[] = [
    { key: "status", label: t(p.status), options: statuses.map(value => ({
      value, label: t(value === "hold" ? shopLabelText.on_hold : parcelStatus[value]),
    })) },
    { key: "area", label: t(s.area), options: result.areas.map(a => ({ value: a.id, label: t(a.name) })) },
    { key: "shop", label: t(s.shop), options: (options.shops ?? []).map(shop => ({ value: shop.id, label: t(shop.name) })) },
    { key: "courier", label: t(s.driver), options: [
      ...(options.drivers ?? []).map(d => ({ value: d.id, label: t(d.name) })),
      { value: "carrier", label: t(s.carrier) },
    ] },
  ];
  const active = fields.filter(f => filters[f.key]).map(({ key, label, options }) => {
    const value = options.find(item => item.value === filters[key])?.label;
    return { key, label: value ? [label, value].join(" · ") : label };
  });
  const removable = [...(query ? [{ key: "q", label: query }] : []), ...active];
  const sortOptions = sorts.map(value => ({ value, label: t(p[value]) }));
  return <>
    <div className="flex w-full flex-wrap items-center gap-2">
      <div className="min-w-0 flex-1 lg:min-w-48 lg:max-w-xs">
        <SearchInput ref={search} label={t(s.query)} placeholder={t(s.query)} defaultValue={query}
          onChange={event => change({ q: event.currentTarget.value }, true)} />
      </div>
      <Button variant="secondary" onClick={() => setDialog(true)}>{t(s.filter)}</Button>
      {desktop && <div className="min-w-0 flex-1 lg:flex-none">
        <Select aria-label={t(p.sort)} value={filters.sort}
          options={sortOptions}
          onChange={e => navigate({ sort: e.currentTarget.value === "newest" ? null : e.currentTarget.value })} />
      </div>}
      {(filters.view || removable.length > 0) && <Button variant="quiet" onClick={() => change(clear)}>{t(p.clear)}</Button>}
    </div>
    {(desktop || filters.view || active.length > 0) && <Row gap={1} className="w-full">
      {(desktop || filters.view) && <Chips label={t(s.viewAs)} value={filters.view ?? ""} onChange={view => change({ view: filters.view === view ? null : view })}
        options={views.filter(value => desktop || filters.view === value).map(value => ({
          value, label: <>
            {t(viewLabels[value])} {result.counts[value]}
            {filters.view === value && <Icon name="close" size="small" />}
          </>,
        }))} />}
      {removable.length > 0 && <Chips label={t(p.active)} value="" onChange={key => change({ [key]: null })}
        options={(desktop ? removable : active).map(({ key, label }) => ({
          value: key, label: <>
            <span className="sr-only">{t(p.remove)}</span>
            <bdi className="max-w-48 truncate">{label}</bdi>
            <Icon name="close" size="small" />
          </>,
        }))} />}
    </Row>}
    {dialog && <Dialog open title={t(s.filter)} closeLabel={t(s.close)} onClose={() => setDialog(false)}>
      <form onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const changes = Object.fromEntries(fields.map(({ key }) => [key, String(data.get(key) ?? "")]));
        if (!desktop) {
          changes.view = String(data.get("view") ?? "");
          changes.sort = data.get("sort") === "newest" ? "" : String(data.get("sort"));
        }
        change(changes);
        setDialog(false);
      }}>
        <Stack>
          {!desktop && <>
            <Field label={t(s.viewAs)}>
              <Select name="view" defaultValue={filters.view ?? ""} options={[
                { value: "", label: t(s.all) },
                ...views.map(value => ({ value, label: [t(viewLabels[value]), result.counts[value]].join(" ") })),
              ]} />
            </Field>
            <Field label={t(p.sort)}>
              <Select name="sort" defaultValue={filters.sort} options={sortOptions} />
            </Field>
          </>}
          {fields.map(({ key, label, options }) => (
            <Field key={key} label={label}>
              <Select name={key} defaultValue={filters[key] ?? ""} options={[{ value: "", label: t(s.all) }, ...options]} />
            </Field>
          ))}
          <Button type="submit">{t(s.apply)}</Button>
        </Stack>
      </form>
    </Dialog>}
  </>;
}
