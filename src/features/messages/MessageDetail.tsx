import { Fragment, useState } from "react";
import { When } from "@/components";
import { parcelHref } from "@/components/navigation";
import { useWorkspaceMenu } from "@/components/Shell";
import { useActor, useAppState, useCurrentUser, useRun } from "@/data";
import { parcelFor, type Lang, type Message, type Text2 } from "@/domain";
import { answerId, type Conversation, type ConversationEntry } from "@/domain/conversations";
import { showTrackingNumber } from "@/domain/trackingNumber";
import { parcelLink } from "@/features/people/links";
import { errorText, useLang } from "@/i18n";
import { Button, Field, Ltr, PhoneNumber, Row, Stack, Tag, Text, TextArea } from "@/ui";
import { ProfileLink } from "@/ui/profile";
import { Thread } from "@/ui/thread";
import { channels, recipients, words } from "./strings";
import { previewMessage, renderMessage, trackingTap } from "./templates";

export function useParticipant() {
  const { t, say } = useLang();
  return ({ name, kind }: Conversation) => {
    const label = t(recipients[kind]);
    return name ? [typeof name === "string" ? say(name) : t(name), label].join(" · ") : label;
  };
}

type ParcelLinks = Map<string, string>;

export function MessageText({ message, language, links, preview }: {
  message: Message; language: Lang; links?: ParcelLinks; preview?: boolean;
}) {
  const tap = trackingTap(message);
  const number = showTrackingNumber(message.values.tracking ?? "");
  return (preview ? previewMessage : renderMessage)(message, language).split(/\u2066(.*?)\u2069/g)
    .map((part, i) => {
      if (i % 2 === 0) return part;
      const ids = part.split(", ");
      if (!links || !ids.some(id => links.has(id) || id === tap)) {
        return part === number ? <Ltr key={i} className="whitespace-nowrap">{part}</Ltr>
          : <PhoneNumber key={i} value={part} />;
      }
      return <Ltr key={i}>{ids.map((id, index) => {
        const href = id === tap ? message.link : links.get(id);
        return <Fragment key={id}>{index > 0 && words.separator[language]}
          {href ? <ProfileLink href={href}>{id}</ProfileLink> : id}
        </Fragment>;
      })}</Ltr>;
    });
}

function Answer({ entry, onSelect }: {
  entry: Extract<ConversationEntry, { type: "question" }>; onSelect: (id: string) => void;
}) {
  const { issueId, from } = entry;
  const { t } = useLang();
  const run = useRun();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<Text2>();
  if (!editing) return <Button variant="secondary" onClick={() => setEditing(true)}>
    {t(from === "buyer" ? words.answerBuyer : from === "shop" ? words.answer : words.resolve)}
  </Button>;
  return <form onSubmit={event => {
    event.preventDefault();
    const resolution = String(new FormData(event.currentTarget).get("resolution") ?? "");
    const result = run({ type: "resolveIssue", issueId, resolution });
    if (result.ok) onSelect(answerId(issueId));
    else setError(errorText[result.error.code]);
  }}>
    <Stack gap={2}>
      <Field label={t(words.yourAnswer)} error={error && t(error)}>
        <TextArea autoFocus required name="resolution" dir="auto" rows={3} onChange={() => setError(undefined)} />
      </Field>
      <Row gap={2}>
        <Button type="submit">{t(words.saveAnswer)}</Button>
        <Button variant="quiet" onClick={() => { setEditing(false); setError(undefined); }}>{t(words.cancel)}</Button>
      </Row>
    </Stack>
  </form>;
}

export function MessageDetail({ thread, current, onSelect }: {
  thread: Conversation; current: string; onSelect: (id: string) => void;
}) {
  const { t, lang, say } = useLang();
  const state = useAppState();
  const actor = useActor();
  const user = useCurrentUser()!;
  const menu = useWorkspaceMenu();
  const name = useParticipant()(thread);
  const links: ParcelLinks = new Map();
  for (const id of new Set(thread.entries.flatMap(entry => entry.parcelIds))) {
    const parcel = parcelFor(state, actor, id);
    if (!parcel) continue;
    const href = parcelHref(parcel, user, menu) ??
      (menu.visible.some(item => item.label === "overview") && parcelLink(id, false));
    if (href) links.set(id, href);
  }

  function content(entry: ConversationEntry) {
    if (entry.type === "message") {
      const message = entry.message;
      return <Stack gap={2}>
        <Text as="p"><MessageText message={message} language={lang} links={links} /></Text>
        {message.link && message.to.kind === "buyer" &&
          <Button href={message.link} variant="quiet">{t(words.open)}</Button>}
      </Stack>;
    }
    const id = entry.parcelIds[0];
    const href = links.get(id);
    return <Stack gap={2}>
      <Text as="p"><bdi>{say(entry.text)}</bdi></Text>
      <Row gap={2}>
        {href && <ProfileLink href={href}><Ltr>{id}</Ltr></ProfileLink>}
        {entry.type === "question" && entry.open && !entry.canAnswer && <Tag tone="warn">{t(words.pending)}</Tag>}
      </Row>
      {entry.type === "question" && entry.canAnswer && <Answer entry={entry} onSelect={onSelect} />}
    </Stack>;
  }

  return <>
    <Text as="h2" className="hidden shrink-0 py-4 ps-14 pe-4 lg:block" strong>{name}</Text>
    <Thread label={name} current={current} items={thread.entries.map(entry => ({
      key: entry.id, pending: entry.type === "question" && entry.open,
      label: entry.type === "message"
        ? t(entry.message.template === "driver_update_dispatch" ? words.driverUpdate : channels[entry.message.channel])
        : t(entry.type === "answer" ? words.answered : entry.from === "buyer" ? words.buyerAsked
          : entry.from === "shop" ? words.asked : words.dispatchAsked),
      time: <When at={entry.at} />, content: content(entry),
    }))} />
  </>;
}
