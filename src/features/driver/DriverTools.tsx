import { useState } from "react";
import { useRouter } from "next/navigation";
import { MapLink, Money, WindowText } from "@/components";
import { useRun } from "@/data";
import type { RunView } from "@/domain";
import { deliveryPlan } from "@/domain/optimize";
import { errorText, useLang } from "@/i18n";
import { Button, Dialog, IconButton, Ltr, Menu, Notice, Row, SearchInput, Stack, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { DeliveryLink } from "./DeliveryLink";
import { usePermission } from "./driver";
import { scanId } from "./route";
import { Scanner } from "./Scanner";
import { visit, words as w } from "./strings";

function Plan({ route, close }: { route: RunView; close: () => void }) {
  const plan = deliveryPlan(route);
  const { t } = useLang();
  const run = useRun();
  const [error, setError] = useState("");
  if (!plan) {
    // Pickups and returns lock the order, but the driver still needs directions.
    const remaining = route.points.filter(point => !point.doneAt);
    if (!remaining.length || !route.estimateFrom) return <Text>{t(w.noneReady)}</Text>;
    const parcels = [...route.deliveries, ...route.pickups.flatMap(stop => stop.parcels)];
    const general = new Map(parcels.filter(p => p.buyer.general).map(p => [p.id, p.buyer]));
    return <Stack>
      <Text strong>{t(w.currentOrder)}</Text>
      <Text>{t(w.distance, { n: route.estimateFrom.distanceKm.toFixed(1) })}</Text>
      {remaining.map(point => {
        const buyer = point.kind === "delivery" && general.get(point.parcelIds[0]);
        return <Row key={point.key} className="justify-between">
          <Stack gap={1}>
            <Text strong>{t(point.name)}</Text>
            <Text tone="muted">{t(visit[point.kind])}</Text>
          </Stack>
          {buyer ? <DeliveryLink buyer={buyer} />
            : <MapLink directions pin={point.at ?? undefined} place={t(point.name)}>{t(w.navigate)}</MapLink>}
        </Row>;
      })}
    </Stack>;
  }
  const { before, after, order } = plan;
  return <Stack>
    <div className="ui-highlight">
      {t(w.distance, { n: after.toFixed(1) })}
      <strong>{after < before ? t(w.saving, { n: (before - after).toFixed(1) }) : t(w.best)}</strong>
    </div>
    <Text tone="muted" size="small">{t(w.estimate)}</Text>
    {error && <Notice tone="bad" title={error} />}
    {after < before && <Button onClick={() => {
      const result = run({ type: "optimizeRoute", expected: order.map(p => p.id) }, { success: w.updatedRoute });
      if (result.ok) close();
      else setError(t(errorText[result.error.code]));
    }}>{t(w.apply)}</Button>}
    {order.map(({ id, buyer, window }, i) => <div className="ui-summary-row" key={id}>
      <Stack gap={1}>
        <Text strong>{i + 1}. {t(buyer.locality)} · <Ltr>{id}</Ltr></Text>
        <Text size="small"><WindowText window={window} /></Text>
      </Stack>
      <DeliveryLink buyer={buyer} />
    </div>)}
  </Stack>;
}

export function DriverTools({ route, open, parcelsView, setLocationOpen, map, setMap }: {
  setLocationOpen(value: boolean): void;
  map: boolean; setMap(value: boolean): void;
  route: RunView; open: (id: string) => void; parcelsView?: boolean;
}) {
  const { t } = useLang();
  const router = useRouter();
  const allowed = usePermission();
  const location = allowed("shareLocation") && allowed("stopSharingLocation");
  const [mode, setMode] = useState<"camera" | "optimize" | "find">();
  const [query, setQuery] = useState("");
  const close = () => { setMode(undefined); setQuery(""); };
  return <>
    {parcelsView
      ? <IconButton label={t(w.camera)} icon={<Icon name="scan" />} onClick={() => setMode("camera")} />
      : <Menu trigger={<Icon name="more" />} label={t(w.tripOptions)} items={[
        { key: "camera", title: t(w.camera), icon: <Icon name="scan" />, onChoose: () => setMode("camera") },
        { key: "search", title: t(w.find), icon: <Icon name="search" />, onChoose: () => setMode("find") },
        ...(route.left ? [{ key: "map", title: t(map ? w.hideMap : w.map), icon: <Icon name="map" />,
          onChoose: () => setMap(!map) }] : []),
        { key: "optimize", title: t(w.optimize), icon: <Icon name="route" />, onChoose: () => setMode("optimize") },
        ...(location ? [{ key: "location", title: t(w.location), icon: <Icon name="locate" />,
          onChoose: () => setLocationOpen(true) }] : []),
        { key: "cash", title: <>{t(w.cashInHand)} <Money agorot={route.inHandAgorot} /></>,
          icon: <Icon name="wallet" />, onChoose: () => router.push("/driver/shift") },
      ]} />}
    {mode && <Dialog open title={t(w[mode])} closeLabel={t(w.close)} onClose={close}>
      {mode === "find" ? (
        <form onSubmit={event => { event.preventDefault(); if (query.trim()) open(scanId(query)); }}>
          <Stack gap={3}>
            <SearchInput label={t(w.scan)} placeholder={t(w.scan)} autoComplete="off" value={query}
              onChange={event => setQuery(event.currentTarget.value)} enterKeyHint="search" />
            <Button type="submit" disabled={!query.trim()}>{t(w.find)}</Button>
          </Stack>
        </form>
      ) : mode === "camera" ? <Scanner found={id => { close(); open(id); }} /> : <Plan route={route} close={close} />}
    </Dialog>}
  </>;
}
