import { useEffect, useEffectEvent, useRef, useState } from "react";
import { MapLink, WindowText } from "@/components";
import { useAppState, useRun } from "@/data";
import type { RunView } from "@/domain";
import { deliveryPlan } from "@/domain/optimize";
import { errorText, useLang } from "@/i18n";
import { Button, Dialog, Ltr, Notice, Row, Stack, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { scanId } from "./route";
import { words as w } from "./strings";

type Detector = new () => { detect(video: HTMLVideoElement): Promise<{ rawValue: string }[]> };

function Scanner({ found }: { found: (id: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [failed, fail] = useState(false);
  const onRead = useEffectEvent(found);
  const { t } = useLang();
  useEffect(() => {
    let closed = false;
    let stream: MediaStream | undefined;
    let timer: number;
    const stop = () => stream?.getTracks().forEach(track => track.stop());
    async function start() {
      const Reader = (window as Window & { BarcodeDetector?: Detector }).BarcodeDetector;
      if (!Reader) throw new Error();
      const detector = new Reader();
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } } });
      if (closed || !video.current) return stop();
      const element = video.current;
      element.srcObject = stream;
      await element.play();
      async function read() {
        if (closed) return;
        const codes = await detector.detect(element);
        if (closed) return;
        const id = codes.map(code => scanId(code.rawValue)).find(id => /^ABU-\d+$/.test(id));
        if (id) onRead(id);
        else timer = window.setTimeout(() => { read().catch(unavailable); }, 220);
      }
      await read();
    }
    function unavailable() {
      stop();
      if (!closed) fail(true);
    }
    start().catch(unavailable);
    return () => { closed = true; clearTimeout(timer); stop(); };
  }, []);
  return failed ? <Notice tone="warn" title={t(w.fallback)} /> : <Stack>
    <video ref={video} playsInline muted className="w-full" aria-label={t(w.camera)} />
    <Text>{t(w.aim)}</Text>
  </Stack>;
}

function Plan({ route, close }: { route: RunView; close: () => void }) {
  const plan = deliveryPlan(route, useAppState().settings.hub.at);
  const { t, say } = useLang();
  const run = useRun();
  const [error, setError] = useState("");
  if (!plan) return <Text>{t(w.noneReady)}</Text>;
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
    {order.map(({ id, buyer, window }, i) => <div className="ui-stock" key={id}>
      <Stack gap={1}>
        <Text strong>{i + 1}. {t(buyer.locality)} · <Ltr>{id}</Ltr></Text>
        <Text size="small"><WindowText window={window} /></Text>
      </Stack>
      <MapLink directions pin={buyer.mapPin} place={t(buyer.locality) + " " + say(buyer.landmark)}>{t(w.navigate)}</MapLink>
    </div>)}
  </Stack>;
}

export function DriverTools({ route, open, parcelsView }: {
  route: RunView; open: (id: string) => void; parcelsView: boolean;
}) {
  const { t } = useLang();
  const [mode, setMode] = useState<"camera" | "optimize">();
  const close = () => setMode(undefined);
  return <Row gap={1} className="w-full sm:w-auto">
    <Button variant="secondary" icon={<Icon name="scan" />} onClick={() => setMode("camera")}>{t(w.camera)}</Button>
    {!parcelsView && <Button variant="secondary" icon={<Icon name="map" />}
      onClick={() => setMode("optimize")}>{t(w.optimize)}</Button>}
    {mode && <Dialog open title={t(w[mode])} closeLabel={t(w.close)} onClose={close}>
      {mode === "camera" ? <Scanner found={id => { close(); open(id); }} /> : <Plan route={route} close={close} />}
    </Dialog>}
  </Row>;
}
