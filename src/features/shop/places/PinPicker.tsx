"use client";

import { useRef, useState, type ReactNode } from "react";
import { words as mapWords } from "@/components/strings";
import type { LatLng } from "@/domain";
import { useLang } from "@/i18n";
import { Button, Dialog, Field, IconButton, Ltr, Row, Stack, Text, TextInput } from "@/ui";
import { Icon } from "@/ui/icons";
import { PinMap } from "@/ui/map";
import { parseMapPin } from "../draft";
import { words } from "../strings";
import { pinWords as w } from "./strings";

// Six decimals are about ten centimetres.
const round = (degrees: number) => Math.round(degrees * 1e6) / 1e6;

/** Choose one spot. The person may be nowhere near it, so the map opens on the best guess and
 * waits: Confirm needs a moved map, a found location or a readable link. */
export function PinDialog({ title, value, start, onChange, onClose }: {
  title: string; value?: LatLng | null; start: LatLng; onChange(at: LatLng): void; onClose(): void;
}) {
  const { t, lang } = useLang();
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
    <Dialog open title={title} closeLabel={t(words.close)} onClose={onClose} footer={
      <Button full size="large" disabled={!at} onClick={() => { if (at) { onChange(at); onClose(); } }}>
        {t(w.confirm)}
      </Button>
    }>
      <Stack gap={3}>
        <PinMap lang={lang} label={title} view={view} onMove={choose} onFail={() => setNoMap(true)}
          words={{ zoomIn: t(mapWords.zoomIn), zoomOut: t(mapWords.zoomOut), mapUnavailable: t(mapWords.mapUnavailable) }}>
          <Button variant="secondary" icon={<Icon name="locate" />} busy={locating} onClick={locate}>
            {t(words.locate)}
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
              setLink(text);
              if (found) go(found);
              // A pasted link is complete. Typed coordinates are not until the person moves on.
              setBadLink(!found && (event.nativeEvent as InputEvent).inputType === "insertFromPaste");
            }} />
        </Field>
      </Stack>
    </Dialog>
  );
}

/** One button for either end of a trip. onChange reports the point, or null when it is removed.
 * children: what else there is to choose or see, under the button. */
export function PinField({ name, label, value, start, error, onChange, children, location }: {
  name?: string; label: string; value?: LatLng | null; start: LatLng; error?: string | false;
  onChange(at: LatLng | null): void; children?: ReactNode; location?: string;
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <Field label={label} error={error}>
      <fieldset className="min-w-0">
        <Row gap={0}>
          <Button ref={button} name={name} variant="secondary" icon={<Icon name="pin" />} aria-haspopup="dialog"
            className={value ? undefined : "grow"} onClick={() => setOpen(true)}>
            {t(value ? w.change : w.pin)}
          </Button>
          <span role="status" className="order-first min-w-0">
            {(value || location) && <span className="me-3 inline-flex items-center gap-1">
              {value && <><Icon name="check" /><Text className={location ? "sr-only" : undefined}>{t(w.pinned)}</Text></>}
              {location && <Text><bdi>{location}</bdi></Text>}
            </span>}
          </span>
          {value && <IconButton label={t(w.remove)} icon={<Icon name="close" />} onClick={() => {
            button.current?.focus();
            onChange(null);
          }} />}
        </Row>
        {children && <div className="-ms-2">{children}</div>}
        {open && <PinDialog title={label} value={value} start={start} onChange={onChange} onClose={() => setOpen(false)} />}
      </fieldset>
    </Field>
  );
}
