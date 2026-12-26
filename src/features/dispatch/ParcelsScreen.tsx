"use client";

import { useRouter } from "next/navigation";
import { Suspense, useDeferredValue, useMemo, useState } from "react";
import { useParcelOptions } from "@/components";
import { searchParcels, type Parcel } from "@/domain";
import { parcelStatus, runTiming, shopLabelText } from "@/i18n";
import { Button, Chips, EmptyState, GroupedList, Menu, Row, SearchInput, Skeleton, Workspace } from "@/ui";
import { Icon } from "@/ui/icons";
import { useListPanel } from "./ListPanel";
import { dispatchLine, navigate, useDispatch } from "./shared";
import { s } from "./strings";

export function ParcelsScreen() {
  return <Suspense fallback={<Skeleton />}><Search /></Suspense>;
}

const batch = 60;
function Search() {
  const { t, state, actor, allowed } = useDispatch();
  const router = useRouter();
  const { side, interaction, params } = useListPanel();
  const options = useParcelOptions();
  const chip = params.get("chip") ?? "all";
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [limit, setLimit] = useState(batch);
  const deferred = useDeferredValue(query);
  const results = useMemo(() => searchParcels(state, actor, deferred).reverse(), [state, actor, deferred]);
  const filters = [
    { value: "all", label: t(s.all), match: () => true },
    { value: "submitted", label: t(s.submitted), match: (p: Parcel) => p.status === "submitted" },
    { value: "road", label: t(runTiming.on_time), match: (p: Parcel) => p.status === "out_for_delivery" },
    { value: "hold", label: t(shopLabelText.on_hold), match: (p: Parcel) => !!p.hold },
    { value: "delivered", label: t(parcelStatus.delivered), match: (p: Parcel) => p.status === "delivered" },
  ];
  const found = results.filter(filters.find(filter => filter.value === chip)?.match ?? filters[0].match);
  const lines = found.slice(0, limit).map(p => {
    const line = dispatchLine(p, { ...options, ...interaction(p.id) });
    return { ...line, note: <><bdi>{p.buyer.name}</bdi> · {line.note}</> };
  });
  return (
    <Workspace title={t(s.parcels)} side={side}
      actions={allowed("importCarrierReport") &&
        <Menu label={t(s.moreActions)} trigger={<Icon name="more" />} items={[
          { key: "import", title: t(s.results), icon: <Icon name="importReport" />, onChoose: () => router.push("/dispatch/import") },
        ]} />}
      bar={<>
        <div className="w-full lg:max-w-xs">
          <SearchInput label={t(s.query)} placeholder={t(s.query)} value={query}
            onChange={event => { setQuery(event.target.value); setLimit(batch); }} />
        </div>
        <Chips options={filters} label={t(s.filter)} value={chip} onChange={chip => {
          setLimit(batch);
          navigate({ chip, parcel: null });
        }} />
      </>}>
      <GroupedList label={t(s.parcels)} groups={lines.length
        ? [{ key: "results", title: t(s.parcels), count: found.length, lines }] : []}
        empty={<EmptyState title={t(s.noMatches)} action={
          <Button variant="secondary" onClick={() => { setQuery(""); navigate({ q: null, chip: null }); }}>{t(s.reset)}</Button>
        } />} />
      {limit < found.length && <Row className="justify-center p-3">
        <Button variant="secondary" onClick={() => setLimit(limit + batch)}>{t(s.showMore)}</Button>
      </Row>}
    </Workspace>
  );
}
