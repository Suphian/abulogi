"use client";

import { MapPin, Phone } from "lucide-react";
import type { ReactNode } from "react";
import type { LatLng } from "@/domain";
import { useLang } from "@/i18n";
import { Button, Ltr } from "@/ui";
import { words } from "./strings";

export function PhoneLink({ phone, children }: { phone: string; children?: ReactNode }) {
  return (
    <Button variant="secondary" href={`tel:${phone.replace(/[^+0-9]/g, "")}`} icon={<Phone />}>
      {children ?? <Ltr>{phone}</Ltr>}
    </Button>
  );
}

type MapLinkProps = ({ pin: LatLng; place?: string } | { pin?: LatLng; place: string }) & {
  children?: ReactNode;
};

export function MapLink({ pin, place, children }: MapLinkProps) {
  const { t } = useLang();
  const query = pin ? `${pin.lat},${pin.lng}` : place;
  if (!query?.trim()) return null;
  return (
    <Button
      variant="secondary"
      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`}
      target="_blank"
      rel="noopener noreferrer"
      icon={<MapPin />}
    >
      {children ?? t(words.openMap)}
    </Button>
  );
}
