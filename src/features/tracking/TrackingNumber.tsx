"use client";

import { useState } from "react";
import { SimulatedNote } from "@/components";
import { words as shared } from "@/components/strings";
import { useActor, useAppState } from "@/data";
import type { Id, Lang } from "@/domain";
import { trackingFor } from "@/domain/trackingMessage";
import { showTrackingNumber } from "@/domain/trackingNumber";
import { useLang } from "@/i18n";
import { Button, Card, Dialog, Ltr, Row, Segments, Stack, Text, TextInput, useToast } from "@/ui";
import { Icon } from "@/ui/icons";
import { ProfileLink } from "@/ui/profile";
import { OneBrowserNote } from "./OneBrowserNote";
import { pageAddress, sendLinks, trackingText, trackPath } from "./share";
import { apps, sentBy, words } from "./strings";

type Tracking = NonNullable<ReturnType<typeof trackingFor>>;

/**
 * The number on a shop's parcel, to copy or to send. Shows nothing to anyone but that shop. All of
 * it leads to the public page, never to the recipient's private one.
 */
export function TrackingNumber({ parcelId }: { parcelId: Id }) {
  const tracking = trackingFor(useAppState(), useActor(), parcelId);
  const { t } = useLang();
  const toast = useToast();
  const [byHand, setByHand] = useState(false);
  const [sending, setSending] = useState(false);
  if (!tracking) return null;
  const { number, sent } = tracking;
  const path = trackPath(number);

  async function copy() {
    try {
      await navigator.clipboard.writeText(pageAddress(path));
      toast(t(words.copied), "good");
    } catch {
      setByHand(true);
    }
  }

  return (
    <Stack gap={1}>
      <Row className="justify-between" gap={2}>
        <div>
          <Text as="div" size="small" tone="muted">{t(words.number)}</Text>
          <ProfileLink href={path}><Ltr>{showTrackingNumber(number)}</Ltr></ProfileLink>
        </div>
        <Row gap={2}>
          <Button variant="secondary" onClick={copy}>{t(words.copy)}</Button>
          <Button variant="secondary" icon={<Icon name="send" />} onClick={() => setSending(true)}>{t(words.send)}</Button>
        </Row>
      </Row>
      {byHand && <>
        <Text role="status" tone="muted">{t(words.copyByHand)}</Text>
        <TextInput value={pageAddress(path)} readOnly dir="ltr" aria-label={t(words.track)} onFocus={e => e.target.select()} />
      </>}
      {sent && <SimulatedNote>{t(words.sent, { channel: t(sentBy[sent]) })}</SimulatedNote>}
      <Dialog open={sending} onClose={() => setSending(false)} title={t(words.sendTracking)} closeLabel={t(shared.close)}>
        <SendForm tracking={tracking} />
      </Dialog>
    </Stack>
  );
}

function SendForm({ tracking }: { tracking: Tracking }) {
  const { t, lang: own } = useLang();
  const [lang, setLang] = useState<Lang>(own);
  const message = trackingText(tracking, lang);
  const links = sendLinks(tracking.contacts, message);
  return (
    <Stack>
      <Row>
        <Segments label={t(words.language)} value={lang} onChange={setLang}
          options={[{ value: "ar", label: "العربية" }, { value: "en", label: "English" }]} />
      </Row>
      <Card><Text as="p" lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className="whitespace-pre-line">{message.body}</Text></Card>
      <Stack gap={2}>
        {(["whatsapp", "sms", "email"] as const).map(app => (
          <Button key={app} full variant="secondary" href={links[app]}
            {...(app === "whatsapp" && { target: "_blank", rel: "noopener noreferrer" })}>
            {t(apps[app])}
          </Button>
        ))}
      </Stack>
      <Text as="p" size="small" tone="muted">{t(words.unsent)}</Text>
      <OneBrowserNote />
    </Stack>
  );
}
