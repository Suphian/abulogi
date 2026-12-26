"use client";

import { Icon } from "@/ui/icons";
import type { ReactNode } from "react";
import type { LatLng } from "@/domain";
import { useLang } from "@/i18n";
import { Button, IconButton, Ltr, Row } from "@/ui";
import { words } from "./strings";

export function PhoneLink({ phone, children }: { phone: string; children?: ReactNode }) {
  return (
    <Button variant="secondary" href={`tel:${phone.replace(/[^+0-9]/g, "")}`} icon={<Icon name="call" />}>
      {children ?? <Ltr>{phone}</Ltr>}
    </Button>
  );
}

export function PersonLinks({ phone }: { phone: string }) {
  const { t } = useLang();
  const number = phone.replace(/[^+0-9]/g, "");
  const international = number.replace(/^(?:\+|00)/, "").replace(/^0/, "970");
  if (!international) return null;
  return (
    <Row gap={1}>
      <IconButton href={`tel:${number}`} label={t(words.call)} icon={<Icon name="call" />} />
      <IconButton href={`https://wa.me/${international}`} target="_blank" rel="noopener noreferrer"
        label={t(words.whatsapp)} icon={<Icon name="message" />} />
    </Row>
  );
}

type MapLinkProps = ({ pin: LatLng; place?: string } | { pin?: LatLng; place: string }) & {
  children?: ReactNode;
  /** Only the icon, beside the call buttons. */
  directions?: boolean;
  compact?: boolean;
};

export function MapLink({ pin, place, children, compact, directions }: MapLinkProps) {
  const { t } = useLang();
  const query = pin ? `${pin.lat},${pin.lng}` : place;
  if (!query?.trim()) return null;
  const href = directions ? `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(query)}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  if (compact) return (
    <IconButton href={href} target="_blank" rel="noopener noreferrer" label={t(words.openMap)} icon={<Icon name="map" />} />
  );
  return (
    <Button
      variant="secondary"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      icon={<Icon name="map" />}
    >
      {children ?? t(words.openMap)}
    </Button>
  );
}
