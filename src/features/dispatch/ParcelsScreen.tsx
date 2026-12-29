"use client";

import { useRouter } from "next/navigation";
import { Suspense, useMemo } from "react";
import { useParcelOptions } from "@/components";
import { parcelViews } from "@/domain/parcelViews";
import { errorText, searchLocalizedParcels } from "@/i18n";
import { Button, EmptyState, GroupedList, Menu, Notice, Row, Skeleton, Workspace } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { useListPanel } from "./ListPanel";
import { batch, readFilters } from "./parcels/filters";
import { ParcelTools } from "./parcels/ParcelTools";
import { dispatchLine, navigate, useDispatch } from "./shared";
import { s } from "./strings";

export function ParcelsScreen() {
  return <Suspense fallback={<Skeleton />}><Search /></Suspense>;
}

function Search() {
  const { t, state, actor, allowed, say, now } = useDispatch();
  const router = useRouter();
  const desktop = useDesktop();
  const { side, interaction, params } = useListPanel();
  const options = useParcelOptions();
  const { filters, limit } = useMemo(() => readFilters(params), [params]);
  const result = useMemo(() => parcelViews(state, actor, now, filters, searchLocalizedParcels), [state, actor, now, filters]);
  if (!result) return <Workspace title={t(s.parcels)}><Notice tone="bad" title={t(errorText.not_allowed)} /></Workspace>;
  const found = result.parcels;
  const lines = found.slice(0, limit).map(p => {
    const line = dispatchLine(p, { ...options, ...interaction(p.id) });
    if (!desktop) return { ...line, note: <><bdi>{say(p.buyer.name)}</bdi> · <bdi>{t(p.buyer.locality)}</bdi></> };
    return { ...line, note: <>{t(s.buyer)} <bdi>{say(p.buyer.name)}</bdi> · {line.note}</> };
  });
  return (
    <Workspace title={t(s.parcels)} side={side}
      actions={allowed("importCarrierReport") &&
        <Menu label={t(s.moreActions)} trigger={<Icon name="more" />} items={[
          { key: "import", title: t(s.results), icon: <Icon name="importReport" />, onChoose: () => router.push("/dispatch/import") },
        ]} />}
      bar={<ParcelTools filters={filters} result={result} options={options} />}>
      <GroupedList label={t(s.parcels)} groups={lines.length
        ? [{ key: "results", title: t(s.parcels), count: found.length, lines }] : []}
        empty={<EmptyState title={t(s.noMatches)} />} />
      {limit < found.length && <Row className="justify-center p-3">
        <Button variant="secondary" onClick={() => navigate({ limit: String(limit + batch) })}>{t(s.showMore)}</Button>
      </Row>}
    </Workspace>
  );
}
