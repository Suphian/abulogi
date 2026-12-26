"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Money } from "@/components";
import { useLang } from "@/i18n";
import { IconButton, Row, SearchInput, Skeleton, Stack, Text, Workspace } from "@/ui";
import { Icon } from "@/ui/icons";
import { MissingStop, useDriverDay, useStop } from "./driver";
import { Location } from "./Location";
import { scanId } from "./route";
import { StopDetail } from "./StopScreen";
import { StopsList } from "./StopsList";
import { words } from "./strings";

export function StopsScreen() {
  return <Suspense fallback={<Skeleton lines={5} />}><Stops /></Suspense>;
}

function Stops() {
  const { t } = useLang();
  const day = useDriverDay();
  const router = useRouter();
  const params = useSearchParams();
  const parcelsView = params.get("view") === "parcels";
  const id = params.get("stop");
  const parcel = useStop(id ?? "") ?? day?.run.doneToday.find(p => p.id === id);
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState(false);
  const [map, setMap] = useState(true);
  const title = t(parcelsView ? words.parcels : words.stops);
  if (!day) return <Workspace title={title}><MissingStop /></Workspace>;
  const { run } = day;
  const path = parcelsView ? "/driver?view=parcels" : "/driver";

  function open(stop: string) {
    const url = path + (parcelsView ? "&" : "?") + "stop=" + encodeURIComponent(stop);
    setQuery("");
    if (id === null) router.push(url, { scroll: false });
    else router.replace(url, { scroll: false });
  }

  return (
    <Workspace title={title}
      actions={
        <Stack gap={0}>
          <Row gap={1}>
            <Text size="small" tone="muted">{t(words.cashInHand)}</Text>
            <Text strong><Money agorot={run.inHandAgorot} /></Text>
          </Row>
          <Text tone="muted" size="small">{t(run.left === 1 ? words.oneLeft : words.left, { n: run.left })}</Text>
        </Stack>
      }
      bar={
        <>
          <form className="min-w-0 max-w-md flex-1" onSubmit={e => {
            e.preventDefault();
            if (query.trim()) open(scanId(query));
          }}>
            <SearchInput label={t(words.scan)} placeholder={t(words.scan)} autoComplete="off"
              value={query} enterKeyHint="search" onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
              onChange={event => {
                const value = event.currentTarget.value;
                setQuery(value);
                const key = scanId(value);
                const found = day.assigned.find(p => p.id === key);
                if (found) open(found.id);
              }} />
          </form>
          {!!query.trim() && <IconButton label={t(words.find)} icon={<Icon name="forward" />}
            onClick={() => open(scanId(query))} />}
          {!parcelsView && <>
            {run.left > 0 && <IconButton label={t(map ? words.hideMap : words.map)} icon={<Icon name="map" />}
              aria-expanded={map} onClick={() => setMap(!map)} />}
            <Location route={run} />
          </>}
          {focus && <Text className="w-full" size="small" tone="muted">{t(words.later)}</Text>}
        </>
      }
      side={id === null ? undefined : {
        title: t(words.stop), closeLabel: t(words.close),
        onClose: () => router.replace(path, { scroll: false }),
        children: <div className="px-4 py-4 lg:pt-14">
          {parcel ? <StopDetail key={parcel.id} parcel={parcel} /> : <MissingStop />}
        </div>,
      }}>
      <StopsList day={day} parcelsView={parcelsView} map={map} selected={id} open={open} />
    </Workspace>
  );
}
