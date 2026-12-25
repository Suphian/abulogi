import { When } from "@/components";
import type { Lang, Message } from "@/domain";
import { useLang } from "@/i18n";
import { Button, Divider, Ltr, Row, Stack, Text } from "@/ui";
import { channels, recipients, words } from "./strings";
import { renderMessage } from "./templates";

export function recipientName({ to, values }: Message, lang: Lang) {
  if (to.kind === "finance" || to.kind === "dispatch") return recipients[to.kind][lang];
  if (to.kind === "shop" && lang === "ar" && values.shopAr) return values.shopAr;
  return to.name;
}

export function MessageText({ message, language }: { message: Message; language: Lang }) {
  return renderMessage(message, language).split(/\u2066(.*?)\u2069/g)
    .map((part, i) => i % 2 ? <Ltr key={i}>{part}</Ltr> : part);
}

export function MessageDetail({ message }: { message: Message }) {
  const { t, lang } = useLang();
  const { to, channel, at, link } = message;
  return (
    <Stack className="p-4 lg:pt-14" gap={5}>
      <Stack gap={1}>
        <Text tone="muted" size="small">{t(words.pretend)}</Text>
        <Text as="h2" size="title" strong><bdi>{recipientName(message, lang)}</bdi></Text>
        <Row gap={2}>
          <Text tone="muted">{t(channels[channel])}</Text>
          {to.kind !== "dispatch" && to.kind !== "finance" && <Ltr>{to.address}</Ltr>}
        </Row>
        <Text tone="muted"><When at={at} /></Text>
      </Stack>
      <Divider />
      {([lang, lang === "en" ? "ar" : "en"] as const).map(language => (
        <Text as="p" key={language} lang={language} dir={language === "ar" ? "rtl" : "ltr"}>
          <MessageText message={message} language={language} />
        </Text>
      ))}
      {link && to.kind === "buyer" && <Button href={link}>{t(words.open)}</Button>}
    </Stack>
  );
}
