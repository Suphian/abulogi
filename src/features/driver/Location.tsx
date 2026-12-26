"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useAppState, useRun } from "@/data";
import { roadBetween } from "@/data/roads";
import { watchRouteTimer } from "@/data/ticker";
import type { RunView } from "@/domain";
import { useLang } from "@/i18n";
import { Button, Checkbox, Dialog, IconButton, Notice, Stack, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { pointAt } from "@/ui/map";
import { usePermission } from "./driver";
import { words } from "./strings";

export function Location({ route }: { route: RunView }) {
  const { t } = useLang();
  const run = useRun();
  const allowed = usePermission();
  const hub = useAppState().settings.hub.at;
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(false);
  const [failed, setFailed] = useState(false);
  const [driving, setDriving] = useState(false);
  const cleanup = useRef<(() => void) | null>(null);
  const target = route.points.find(p => p.state !== "done" && p.at)?.at;

  useEffect(() => {
    function leave() {
      cleanup.current?.();
      cleanup.current = null;
      setPhone(false);
      setDriving(false);
    }
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      cleanup.current?.();
      cleanup.current = null;
    };
  }, []);

  function stop() {
    cleanup.current?.();
    cleanup.current = null;
    setPhone(false);
    setDriving(false);
    setFailed(false);
  }

  function share() {
    stop();
    const geo = navigator.geolocation;
    if (!geo) return setFailed(true);
    setPhone(true);
    let watching = true;
    const id = geo.watchPosition(({ coords }) => {
      if (!watching || document.hidden) return;
      const result = run({ type: "shareLocation", source: "phone",
        at: { lat: coords.latitude, lng: coords.longitude } });
      if (!result.ok) stop();
    }, () => {
      if (!watching) return;
      stop();
      setFailed(true);
      setOpen(true);
    }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
    cleanup.current = () => {
      watching = false;
      geo.clearWatch(id);
      run({ type: "stopSharingLocation" });
    };
  }

  // Rebuild the path only at a handoff, not every time a fix is published.
  const beginLeg = useEffectEvent(() => {
    if (!target) return;
    const visited = route.points.filter(p => p.doneAt && p.at).sort((a, b) => b.doneAt!.localeCompare(a.doneAt!));
    const start = route.position?.source === "pretend" ? route.position : visited[0]?.at ?? hub;
    const path = roadBetween(start, target);
    // The shared map interpolates between fixes. Publish demo progress to
    // other tabs too, stopping just before the next recorded handoff.
    let elapsed = 0;
    function update() {
      const at = pointAt(path, Math.min(0.98, elapsed / 60));
      if (at && cleanup.current) run({ type: "shareLocation", source: "pretend", at });
    }
    update();
    const cancel = watchRouteTimer(() => {
      if (++elapsed % 3 === 0) update();
      if (elapsed >= 60) cancel();
    });
    return cancel;
  });

  useEffect(() => {
    if (driving) return beginLeg();
  }, [driving, target?.lat, target?.lng]);

  function drive() {
    if (driving) return setOpen(false);
    stop();
    cleanup.current = () => run({ type: "stopSharingLocation" });
    setDriving(true);
    setOpen(false);
  }

  if (!allowed("shareLocation") || !allowed("stopSharingLocation")) return null;
  return (
    <>
      <IconButton label={t(words.location)} icon={<Icon name="locate" />} onClick={() => setOpen(true)} />
      <Dialog open={open} onClose={() => setOpen(false)} title={t(words.location)} closeLabel={t(words.close)}>
        <Stack gap={3}>
          <Checkbox role="switch" label={t(words.share)} checked={phone}
            onChange={event => event.currentTarget.checked ? share() : stop()} />
          <Text tone="muted">{t(words.local)}</Text>
          {phone && route.position?.source !== "phone" && <Text role="status">{t(words.locating)}</Text>}
          {failed && <Notice tone="bad" title={t(words.noLocation)} />}
          {target && !driving && <Button variant="secondary" size="large" icon={<Icon name="route" />}
            onClick={drive}>{t(words.pretend)}</Button>}
          {(route.position || phone || driving) && <Button variant="quiet" onClick={() => {
            if (!cleanup.current && route.position) run({ type: "stopSharingLocation" });
            stop();
          }}>{t(words.stopSharing)}</Button>}
        </Stack>
      </Dialog>
    </>
  );
}
