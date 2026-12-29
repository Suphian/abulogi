"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Money } from "@/components";
import { useLang } from "@/i18n";
import { Button, IconButton, SearchInput, Skeleton, Stack, Text, Workspace, useToast } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { MissingStop, useDriverDay, useStop } from "./driver";
import { DriverTools } from "./DriverTools";
import { NewWork } from "./online/NewWork";
import { words as onlineWords } from "./online/strings";
import { parcelId } from "./qr";
import { nextVisit, scanId } from "./route";
import { StopDetail } from "./StopScreen";
import { StopsList } from "./StopsList";
import { words } from "./strings";

export function StopsScreen() {
  return <Suspense fallback={<Skeleton lines={5} />}><Stops /></Suspense>;
}

function Stops() {
  const { t } = useLang();
  const desktop = useDesktop();
  const day = useDriverDay();
  const router = useRouter();
  const toast = useToast();
  const params = useSearchParams();
  const parcelsView = params.get("view") === "parcels";
  const id = params.get("stop");
  const parcel = useStop(id ?? "") ?? day?.run.doneToday.find(p => p.id === id);
  const [query, setQuery] = useState("");
  const [map, setMap] = useState(true);
  const [location, setLocation] = useState<boolean | "online">(false);
  const title = t(parcelsView ? words.parcels : words.stops);
  if (!day) return <Workspace title={title}><MissingStop /></Workspace>;
  const { run } = day;
  const busy = !!nextVisit(day.sections);
  const path = parcelsView ? "/driver?view=parcels" : "/driver";

  function open(stop: string) {
    if (!parcelId(stop)) {
      toast(t(words.checkId), "bad");
      return;
    }
    const url = path + (parcelsView ? "&" : "?") + "stop=" + encodeURIComponent(stop);
    setQuery("");
    if (id === null) router.push(url, { scroll: false });
    else router.replace(url, { scroll: false });
  }

  return (
    <Workspace title={title}
      actions={
        <Stack gap={0}>
          {(desktop || parcelsView) && <Button variant="quiet" href="/driver/shift">
            <Text size="small" tone="muted">{t(words.cashInHand)}</Text>
            <Text strong><Money agorot={run.inHandAgorot} /></Text>
          </Button>}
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
              value={query} enterKeyHint="search"
              onChange={event => {
                const value = event.currentTarget.value;
                setQuery(value);
                const key = scanId(value);
                const found = day.assigned.find(p => p.id === key);
                if (found && !day.assigned.some(p => p.id !== key && p.id.startsWith(key))) open(found.id);
              }} />
          </form>
          {!!query.trim() && <IconButton label={t(words.find)} icon={<Icon name="forward" />}
            onClick={() => open(scanId(query))} />}
          {!parcelsView && run.left > 0 && <IconButton label={t(map ? words.hideMap : words.map)} icon={<Icon name="map" />}
            aria-expanded={map} onClick={() => setMap(!map)} />}
          <DriverTools route={run} open={open} parcelsView={parcelsView}
            locationOpen={!!location} setLocationOpen={setLocation}
            locationHint={location === "online" ? t(onlineWords.closer) : undefined} />
        </>
      }
      side={id === null ? undefined : {
        title: t(words.stop), closeLabel: t(words.close),
        onClose: () => router.replace(path, { scroll: false }),
        children: <div className="px-4 py-4 lg:pt-14">
          {parcel ? <StopDetail key={parcel.id} parcel={parcel} /> : <MissingStop />}
        </div>,
      }}>
      {!parcelsView && <NewWork busy={busy} main={!busy && id === null}
        onOnline={() => { if (!run.position) setLocation("online"); }} />}
      <StopsList day={day} parcelsView={parcelsView} map={map} selected={id} open={open} />
    </Workspace>
  );
}
