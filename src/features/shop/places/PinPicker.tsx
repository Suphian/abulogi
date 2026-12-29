"use client";

import { useRef, useState, type ReactNode } from "react";
import { PinDialog } from "@/components/PinDialog";
import type { LatLng } from "@/domain";
import { useLang } from "@/i18n";
import { Button, Field, IconButton, Row, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { pinWords as w } from "./strings";

export { PinDialog };

/** One button for either end of a trip. onChange reports the point, or null when it is removed.
 * Children can sit beside the button when a saved location or a town is enough. */
export function PinField({ name, label, value, start, error, onChange, children, location, inline, note }: {
  name?: string; label: string; value?: LatLng | null; start: LatLng; error?: string | false;
  onChange(at: LatLng | null): void; children?: ReactNode; location?: string; inline?: boolean; note?: ReactNode;
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <Field label={label} error={error}>
      <fieldset className={inline && !value ? "ui-location-choice" : "min-w-0"}>
        {inline && !value && children}
        <Row key="pin" gap={0}>
          <Button ref={button} name={name} variant="secondary" icon={<Icon name="pin" />} aria-haspopup="dialog"
            aria-label={inline && !value ? t(w.pin) : undefined} title={inline && !value ? t(w.pin) : undefined}
            className={value ? undefined : "grow"} onClick={() => setOpen(true)}>
            <span className={inline && !value ? "hidden sm:inline" : undefined}>{t(value ? w.change : w.pin)}</span>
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
        {children && (!inline || value) && <div className="-ms-2">{children}</div>}
        {note}
        {open && <PinDialog title={label} value={value} start={start} onChange={onChange} onClose={() => setOpen(false)} />}
      </fieldset>
    </Field>
  );
}
