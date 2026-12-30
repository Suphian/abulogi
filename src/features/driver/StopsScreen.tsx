"use client";

import { Suspense, useState } from "react";
import { redirect, useRouter, useSearchParams } from "next/navigation";
import { Money } from "@/components";
import { useLang } from "@/i18n";
import { Button, Card, IconButton, SearchInput, Skeleton, Stack, Text, Workspace, useToast } from "@/ui";
import { screens } from "@/components/strings";
import { NextStop } from "./NextStop";
import { Icon } from "@/ui/icons";
import { MissingStop, useDriverDay, usePermission } from "./driver";
import { DriverTools } from "./DriverTools";
import { Location } from "./Location";
import { NewWork } from "./online/NewWork";
import { words as onlineWords } from "./online/strings";
import { parcelId } from "./qr";
import { activeJobs, scanId, stopPath } from "./route";
import { StopsList } from "./StopsList";
import { words } from "./strings";

export function StopsScreen() {
  return <Suspense fallback={<Skeleton lines={5} />}><Stops /></Suspense>;
}

function Stops() {
  const { t } = useLang();
  const day = useDriverDay();
  const allowed = usePermission();
  const router = useRouter();
  const toast = useToast();
  const params = useSearchParams();
  const parcelsView = params.get("view") === "parcels";
  const id = params.get("stop");
  const available = params.get("view") === "available" && !id;
  const [query, setQuery] = useState("");
  const [map, setMap] = useState(false);
  const [location, setLocation] = useState(false);
  const title = t(available ? screens.driverOffers : parcelsView ? words.parcels : onlineWords.deliveries);
  // Older bookmarks still open the same delivery as a full page.
  if (id) redirect(stopPath(id));
  if (!day) return <Workspace title={title}><MissingStop /></Workspace>;
  const { run } = day;
  const canShare = !parcelsView && allowed("shareLocation") && allowed("stopSharingLocation");


  if (!parcelsView && !available && params.get("view") !== "deliveries") {
    const totals = [
      [words.activeParcels, activeJobs(day.sections)],
      [words.done, day.sections.done.length],
      [words.cashInHand, <Money key="cash" agorot={run.inHandAgorot} />],
      [words.earnedToday, <Money key="earned" agorot={day.earnings.todayAgorot} />],
    ] as const;
    return <Workspace title={t(screens.driverHome)}>
      <Stack>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {totals.map(([label, value]) => <Card key={label.en}>
            <Stack gap={1}>
              <Text tone="muted">{t(label)}</Text>
              <Text size="title" strong>{value}</Text>
            </Stack>
          </Card>)}
        </div>
        <NextStop day={day} map={false} selecting={false} />
        <Button href="/driver?view=deliveries" icon={<Icon name="route" />}>{t(onlineWords.deliveries)}</Button>
      </Stack>
    </Workspace>;
  }

  function open(stop: string) {
    if (!parcelId(stop)) {
      toast(t(words.checkId), "bad");
      return;
    }
    setQuery("");
    router.push(stopPath(stop));
  }

  return (
    <Workspace title={title} actions={parcelsView ? (
      <Button variant="quiet" href="/driver/shift">
        <Text size="small" tone="muted">{t(words.cashInHand)}</Text>
        <Text strong><Money agorot={run.inHandAgorot} /></Text>
      </Button>
    ) : undefined}>
      <div className={parcelsView ? undefined : "ui-task-view"}>
        {canShare && <Location route={run} open={location} setOpen={setLocation} />}
        {available ? <NewWork onLocation={canShare ? () => setLocation(true) : undefined} /> : <>
          {!parcelsView && <div className="flex justify-end px-4 pb-3">
            <DriverTools route={run} open={open} map={map} setMap={setMap} setLocationOpen={setLocation} />
          </div>}
          {parcelsView && <div className="ui-work-bar">
            <form className="min-w-0 max-w-md flex-1" onSubmit={e => {
              e.preventDefault();
              if (query.trim()) open(scanId(query));
            }}>
              <SearchInput label={t(words.scan)} placeholder={t(words.idHint)} autoComplete="off"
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
            <DriverTools route={run} open={open} parcelsView map={map} setMap={setMap} setLocationOpen={setLocation} />
          </div>}
          <StopsList day={day} parcelsView={parcelsView} map={map} open={open} />
        </>}
      </div>
    </Workspace>
  );
}
