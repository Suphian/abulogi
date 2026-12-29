"use client";

import { Suspense, useState } from "react";
import { redirect, useRouter, useSearchParams } from "next/navigation";
import { Money } from "@/components";
import { useLang } from "@/i18n";
import { Button, IconButton, SearchInput, Skeleton, Text, Workspace, useToast } from "@/ui";
import { Icon } from "@/ui/icons";
import { MissingStop, useDriverDay, usePermission } from "./driver";
import { DriverTools } from "./DriverTools";
import { Location } from "./Location";
import { NewWork, OnlineSwitch } from "./online/NewWork";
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
  const [location, setLocation] = useState<boolean | "online">(false);
  const title = t(parcelsView ? words.parcels : onlineWords.deliveries);
  // Older bookmarks still open the same delivery as a full page.
  if (id) redirect(stopPath(id));
  if (!day) return <Workspace title={title}><MissingStop /></Workspace>;
  const { run } = day;
  const canShare = !parcelsView && allowed("shareLocation") && allowed("stopSharingLocation");

  function onOnline() { if (!run.position) setLocation("online"); }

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
    ) : <OnlineSwitch onOnline={onOnline} />}>
      <div className={parcelsView ? undefined : "ui-task-view"}>
        {canShare && <Location route={run} open={!!location} setOpen={setLocation}
          why={location === "online" ? t(onlineWords.closer) : undefined} />}
        {!parcelsView && <NewWork onOnline={onOnline} available={available} mine={activeJobs(day.sections)}
          tools={!available && <DriverTools route={run} open={open} map={map} setMap={setMap} setLocationOpen={setLocation} />} />}
        {!available && <>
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
