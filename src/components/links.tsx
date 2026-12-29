"use client";

import { Icon } from "@/ui/icons";
import type { ReactNode } from "react";
import type { Buyer, LatLng } from "@/domain";
import { contactFields, whatsappFor } from "@/domain/phone";
import { useLang } from "@/i18n";
import { Button, IconButton, PhoneNumber, Row } from "@/ui";
import { words } from "./strings";

export type Contact = Pick<Buyer, "phone" | "whatsapp" | "email">;

const callTo = (phone: string) => "tel:" + phone.replace(/[^+0-9]/g, "");

/** WhatsApp needs the number with its own code, without the plus. */
function chatWith(contact: Contact) {
  const number = whatsappFor(contact);
  return number && { href: "https://wa.me/" + number.slice(1), target: "_blank", rel: "noopener noreferrer" };
}

export function PhoneLink({ phone, children }: { phone?: string; children?: ReactNode }) {
  if (!phone) return null;
  return (
    <Button variant="secondary" href={callTo(phone)} icon={<Icon name="call" />}>
      {children ?? <PhoneNumber value={phone} />}
    </Button>
  );
}

/** A button for each way to reach somebody. WhatsApp gets its own when it is not the phone,
 * or always with chat. */
export function ContactLinks({ contact, chat }: { contact: Contact; chat?: boolean }) {
  const { t } = useLang();
  const { phone, whatsapp } = contactFields(contact);
  const { email } = contact;
  const link = (chat || whatsapp) && chatWith(contact);
  return (
    <>
      <PhoneLink phone={phone} />
      {link && (
        <Button variant="secondary" {...link} icon={<Icon name="message" />}>
          {whatsapp ? <>{t(words.whatsappName)} <PhoneNumber value={whatsapp} /></> : t(words.whatsapp)}
        </Button>
      )}
      {email && (
        <Button variant="secondary" href={"mailto:" + email.split("@").map(encodeURIComponent).join("@")}
          icon={<Icon name="mail" />}><PhoneNumber value={email} /></Button>
      )}
    </>
  );
}

export function PersonLinks({ phone, whatsapp }: { phone: string; whatsapp?: string }) {
  const { t } = useLang();
  const chat = chatWith({ phone, whatsapp });
  return (
    <Row gap={1}>
      <IconButton href={callTo(phone)} label={t(words.call)} icon={<Icon name="call" />} />
      {chat && <IconButton {...chat} label={t(words.whatsapp)} icon={<Icon name="message" />} />}
    </Row>
  );
}

type MapLinkProps = ({ pin: LatLng; place?: string } | { pin?: LatLng; place: string }) & {
  children?: ReactNode;
  /** Only the icon, beside the call buttons. */
  directions?: boolean;
  compact?: boolean;
};

/** Google may have no pictures of this spot, so nothing here promises one. */
export function StreetViewLink({ pin }: { pin: LatLng }) {
  const { t } = useLang();
  return (
    <Button variant="quiet" target="_blank" rel="noopener noreferrer" icon={<Icon name="streetView" />}
      href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${encodeURIComponent(`${pin.lat},${pin.lng}`)}`}>
      {t(words.streetView)}
    </Button>
  );
}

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
