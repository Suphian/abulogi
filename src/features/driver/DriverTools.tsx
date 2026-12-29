import { useState } from "react";
import { useRouter } from "next/navigation";
import { MapLink, Money, WindowText } from "@/components";
import { useRun } from "@/data";
import type { RunView } from "@/domain";
import { deliveryPlan } from "@/domain/optimize";
import { errorText, useLang } from "@/i18n";
import { Button, Dialog, IconButton, Ltr, Menu, Notice, Row, Stack, Text } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { usePermission } from "./driver";
import { Location } from "./Location";
import { Scanner } from "./Scanner";
import { visit, words as w } from "./strings";

function Plan({ route, close }: { route: RunView; close: () => void }) {
  const plan = deliveryPlan(route);
  const { t, say } = useLang();
  const run = useRun();
  const [error, setError] = useState("");
  if (!plan) {
    // Pickups and returns lock the order, but the driver still needs directions.
    const remaining = route.points.filter(point => !point.doneAt);
    if (!remaining.length || !route.estimateFrom) return <Text>{t(w.noneReady)}</Text>;
    return <Stack>
      <Text strong>{t(w.currentOrder)}</Text>
      <Text>{t(w.distance, { n: route.estimateFrom.distanceKm.toFixed(1) })}</Text>
      {remaining.map(point => <Row key={point.key} className="justify-between">
        <Stack gap={1}>
          <Text strong>{t(point.name)}</Text>
          <Text tone="muted">{t(visit[point.kind])}</Text>
        </Stack>
        <MapLink directions pin={point.at ?? undefined} place={t(point.name)}>{t(w.navigate)}</MapLink>
      </Row>)}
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
      <MapLink directions pin={buyer.mapPin} place={t(buyer.locality) + " " + say(buyer.landmark)}>{t(w.navigate)}</MapLink>
    </div>)}
  </Stack>;
}

export function DriverTools({ route, open, parcelsView, locationOpen, setLocationOpen, locationHint }: {
  locationOpen: boolean; setLocationOpen(value: boolean): void; locationHint?: string;
  route: RunView; open: (id: string) => void; parcelsView: boolean;
}) {
  const { t } = useLang();
  const desktop = useDesktop();
  const router = useRouter();
  const allowed = usePermission();
  const location = !parcelsView && allowed("shareLocation") && allowed("stopSharingLocation");
  const [mode, setMode] = useState<"camera" | "optimize">();
  const close = () => setMode(undefined);
  return <>
    {location && <Location route={route} open={locationOpen} setOpen={setLocationOpen} why={locationHint} />}
    {desktop ? <>
      {location && <IconButton label={t(w.location)} icon={<Icon name="locate" />} onClick={() => setLocationOpen(true)} />}
      <Row gap={1}>
        <Button variant="secondary" icon={<Icon name="scan" />} onClick={() => setMode("camera")}>{t(w.camera)}</Button>
        {!parcelsView && <Button variant="secondary" icon={<Icon name="map" />}
          onClick={() => setMode("optimize")}>{t(w.optimize)}</Button>}
      </Row>
    </> : <>
      <IconButton label={t(w.camera)} icon={<Icon name="scan" />} onClick={() => setMode("camera")} />
      {!parcelsView && <Menu trigger={<Icon name="more" />} label={t(w.tripOptions)} items={[
        { key: "optimize", title: t(w.optimize), icon: <Icon name="route" />, onChoose: () => setMode("optimize") },
        ...(location ? [{ key: "location", title: t(w.location), icon: <Icon name="locate" />,
          onChoose: () => setLocationOpen(true) }] : []),
        { key: "cash", title: <>{t(w.cashInHand)} <Money agorot={route.inHandAgorot} /></>,
          icon: <Icon name="wallet" />, onChoose: () => router.push("/driver/shift") },
      ]} />}
    </>}
    {mode && <Dialog open title={t(w[mode])} closeLabel={t(w.close)} onClose={close}>
      {mode === "camera" ? <Scanner found={id => { close(); open(id); }} /> : <Plan route={route} close={close} />}
    </Dialog>}
  </>;
}
