"use client";

import { useId, useRef, useState } from "react";
import { words as mapWords } from "@/components/strings";
import type { LatLng, Text2 } from "@/domain";
import { useLang } from "@/i18n";
import { Button, Dialog, Field, Ltr, Stack, Text, TextInput } from "@/ui";
import { Icon } from "@/ui/icons";
import { PinMap } from "@/ui/map";
import { parseMapPin } from "./parse";
import { pinWords as w } from "./strings";

// Six decimals are about ten centimetres.
const round = (degrees: number) => Math.round(degrees * 1e6) / 1e6;

/** Choose one spot. The person may be nowhere near it, so the map opens on the best guess and
 * waits: Confirm needs a moved map, a found location or a readable link. */
export function PinDialog({ title, value, start, confirmLabel, onChange, onClose }: {
  title: string; value?: LatLng | null; start: LatLng; confirmLabel?: string;
  /** Return a problem to keep the map open for correction. */
  onChange(at: LatLng): void | Text2;
  onClose(): void;
}) {
  const { t, lang } = useLang();
  const errorId = useId();
  const [problem, setProblem] = useState<Text2>();
  const [at, setAt] = useState(value);
  const [view, setView] = useState({ at: value ?? start, zoom: value ? 16 : 14 });
  const [link, setLink] = useState("");
  const [badLink, setBadLink] = useState(false);
  const [locating, setLocating] = useState(false);
  const [lost, setLost] = useState(false);
  const [noMap, setNoMap] = useState(false);
  const turn = useRef(0);

  function choose({ lat, lng }: LatLng) {
    // Whatever the person does last wins over a location still being found.
    turn.current++;
    setProblem(undefined);
    setLink("");
    setBadLink(false);
    setLocating(false);
    setLost(false);
    setAt({ lat: round(lat), lng: round(lng) });
  }

  function go(to: LatLng) {
    choose(to);
    setView({ at: to, zoom: 16 });
  }

  function locate() {
    const mine = ++turn.current;
    function fail() {
      if (turn.current !== mine) return;
      setLocating(false);
      setLost(true);
    }
    setLost(false);
    setLocating(true);
    if (!navigator.geolocation) return fail();
    // The browser starts its own limit after the permission question. Someone may never answer it.
    window.setTimeout(fail, 15_000);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (turn.current === mine) go({ lat: coords.latitude, lng: coords.longitude });
    }, fail, { timeout: 12_000, enableHighAccuracy: true });
  }

  return (
    <Dialog open title={title} closeLabel={t(mapWords.close)} onClose={onClose} footer={<>
      {problem && <Text id={errorId} role="alert" tone="bad" className="w-full">{t(problem)}</Text>}
      <Button full size="large" disabled={!at || locating || (!!link.trim() && !parseMapPin(link))}
        aria-describedby={problem ? errorId : undefined} onClick={() => {
          if (!at) return;
          const error = onChange(at);
          if (error) setProblem(error);
          else onClose();
        }}>
        {confirmLabel ?? t(w.confirm)}
      </Button>
    </>}>
      <Stack gap={3}>
        <PinMap lang={lang} label={title} view={view} onMove={choose} onFail={() => setNoMap(true)}
          words={{ zoomIn: t(mapWords.zoomIn), zoomOut: t(mapWords.zoomOut), mapUnavailable: t(mapWords.mapUnavailable) }}>
          <Button variant="secondary" icon={<Icon name="locate" />} busy={locating} onClick={locate}>
            {t(w.locate)}
          </Button>
        </PinMap>
        <div role="status">
          <Text as="p" tone={lost ? "warn" : "muted"}>
            {t(noMap ? lost ? w.noMapLost : w.noMap : lost ? w.lost : w.move)}
          </Text>
          {noMap && at && <Text as="p" strong><Ltr>{at.lat}, {at.lng}</Ltr></Text>}
        </div>
        <Field label={t(w.paste)} error={badLink && t(w.badLink)}>
          <TextInput value={link} dir={link ? "ltr" : undefined} autoComplete="off" enterKeyHint="done"
            // This can sit inside a form. Enter must not send it.
            onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }}
            onBlur={() => setBadLink(!!link.trim() && !parseMapPin(link))}
            onChange={event => {
              const text = event.currentTarget.value;
              const found = parseMapPin(text);
              if (found) go(found);
              setLink(text);
              // A pasted link is complete. Typed coordinates are not until the person moves on.
              setBadLink(!found && (event.nativeEvent as InputEvent).inputType === "insertFromPaste");
            }} />
        </Field>
      </Stack>
    </Dialog>
  );
}
