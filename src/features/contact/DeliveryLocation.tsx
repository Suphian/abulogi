"use client";

import { useState } from "react";
import { MapLink } from "@/components";
import { PinDialog } from "@/components/PinDialog";
import { useRun } from "@/data";
import type { Chat } from "@/domain/chat";
import { errorText, useLang } from "@/i18n";
import { Button, Row, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { words } from "./strings";

/** The same private handoff on the stop, the driver's card and in their conversation. */
export function DeliveryLocation({ chat, inChat }: { chat: Chat; inChat?: boolean }) {
  const { t } = useLang();
  const run = useRun();
  const [open, setOpen] = useState(false);
  if (!chat.location) return null;
  const { town, start, pin } = chat.location;
  const sharing = chat.kind === "driver";
  // Until it is read, the message preview already announces the new pin on a stop.
  if (!sharing && !inChat && pin && chat.unread && chat.messages.findLast(message => !message.mine)?.locationShared) return null;
  const asked = chat.messages.findLast(message => message.locationRequested || message.locationShared)?.locationRequested;
  const area = t(words.deliveryIn, { town: t(town) });
  const status = pin ? t(sharing ? words.shared : words.received) : !sharing && asked ? t(words.waiting) : area;

  return (
    <Row gap={2} className="w-full justify-between">
      <Text role="status" tone={pin ? "good" : "muted"}>{status}</Text>
      {sharing ? (
        <Button variant="secondary" icon={<Icon name="pin" />} aria-haspopup="dialog" onClick={() => setOpen(true)}>
          {t(pin ? words.change : words.share)}
        </Button>
      ) : pin ? (
        inChat && <MapLink pin={pin} />
      ) : (
        <Button variant="secondary" icon={<Icon name="pin" />} onClick={() => {
          run({ type: "sendChat", contact: chat.key, requestLocation: true, text: "" });
        }}>{t(asked ? words.remind : words.request)}</Button>
      )}
      {open && <PinDialog title={area} value={pin} start={start} confirmLabel={t(words.confirmShare)}
        onClose={() => setOpen(false)} onChange={mapPin => {
          const result = run({ type: "buyerDirections", mapPin, driverKey: chat.key }, { inlineError: true });
          if (!result.ok) return result.error.field === "mapPin" ? words.outside : errorText[result.error.code];
        }} />}
    </Row>
  );
}
