"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useActor, useAppState, useRun } from "@/data";
import { chatsFor } from "@/domain/chat";
import { formatDay, formatTime, useLang } from "@/i18n";
import { Avatar, Button, Dialog, EmptyState, List, ListRow, Ltr, Row, SearchInput, Stack, Tag, Text, TextArea, Workspace } from "@/ui";
import { Icon } from "@/ui/icons";
import { words } from "./strings";

type Thread = ReturnType<typeof chatsFor>[number];
const inbox = "/messages?chat=inbox";

function Conversation({ thread }: { thread: Thread }) {
  const { t, lang } = useLang();
  const run = useRun();
  const [draft, setDraft] = useState("");
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [thread.messages.length]);
  return <Stack>
    <Text size="small" tone="muted">{t(words.local)}</Text>
    <div ref={log} role="log" aria-label={t(words.chats)} className="ui-chat-log">
      {!thread.messages.length && <Text tone="muted">{t(words.startChat)}</Text>}
      {thread.messages.map(m => <div className="ui-chat-bubble" data-mine={m.mine} key={m.id}>
        <div dir="auto">{m.text}</div>
        <Text size="small">{formatDay(m.at, lang)} · <Ltr>{formatTime(m.at, lang)}</Ltr></Text>
      </div>)}
    </div>
    <form onSubmit={event => {
      event.preventDefault();
      if (draft.trim() && run({ type: "sendChat", contact: thread.key, text: draft }).ok) setDraft("");
    }}>
      <Stack gap={2}>
        <TextArea dir="auto" rows={2} maxLength={1000} aria-label={t(words.write)}
          placeholder={t(words.write)} value={draft} onChange={event => setDraft(event.target.value)} />
        <Row className="justify-end">
          <Button type="submit" disabled={!draft.trim()} icon={<Icon name="forward" />}>{t(words.sendChat)}</Button>
        </Row>
      </Stack>
    </form>
  </Stack>;
}

export function BuyerChat() {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const thread = chatsFor(useAppState(), useActor()).find(c => c.key === "shop");
  if (!thread) return null;
  return <>
    <Button variant="secondary" icon={<Icon name="messages" />} onClick={() => setOpen(true)}>
      {t(words.chatShop)}{thread.messages.length > 0 && <Tag>{thread.messages.length}</Tag>}
    </Button>
    <Dialog open={open} onClose={() => setOpen(false)} title={t(words.chatShop)} closeLabel={t(words.close)}>
      <Conversation thread={thread} />
    </Dialog>
  </>;
}

export function ChatInbox({ contact }: { contact: string }) {
  const { lang, say, t } = useLang();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const threads = chatsFor(useAppState(), useActor());
  const selected = threads.find(c => c.key === contact);
  const name = (c: Thread) => typeof c.name === "string" ? say(c.name) : c.name ? t(c.name) : t(words.supportChat);
  const role = (c: Thread) => t(c.kind === "support" ? words.supportChat : words[c.kind]);
  const filtered = threads.filter(c => c.kind !== "support" &&
    [name(c), role(c), c.parcelId].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const close = () => router.replace(inbox);
  const title = selected ? [name(selected), selected.kind === "request" ? role(selected) : selected.parcelId]
    .filter(Boolean).join(" · ") : t(words.missing);
  return <Workspace title={t(words.title)} width="reading"
    actions={<Button href="/messages" variant="secondary">{t(words.updates)}</Button>}
    side={contact === "inbox" ? undefined : {
      title, closeLabel: t(words.close), onClose: close,
      children: selected ? <Conversation key={selected.key} thread={selected} /> : <EmptyState title={title} />,
    }}>
    <Stack>
      <Row className="justify-between"><Text as="h2" strong size="lead">{t(words.chats)}</Text>
        <Tag>{t(words.pretend)}</Tag></Row>
      {threads.some(c => c.kind === "support") &&
        <Button href="/messages?chat=support" icon={<Icon name="message" />}>{t(words.supportChat)}</Button>}
      <SearchInput label={t(words.contacts)} placeholder={t(words.contacts)} value={query}
        onChange={e => setQuery(e.target.value)} />
      {!filtered.length && <EmptyState title={t(words.noContacts)} />}
      <List>{filtered.map(c => {
        const last = c.messages.at(-1);
        return <ListRow key={c.key} selected={contact === c.key} leading={<Avatar name={name(c)} />}
          onClick={() => {
            const href = "/messages?chat=" + encodeURIComponent(c.key);
            if (contact === "inbox") router.push(href);
            else router.replace(href);
          }}
          title={<bdi>{name(c)}</bdi>} detail={<Stack gap={1}>
            <span>{role(c)} {c.parcelId && <Ltr>{c.parcelId}</Ltr>}</span>
            {last && <bdi className="ui-chat-preview">{last.text}</bdi>}
          </Stack>}
          trailing={last && <Ltr>{formatTime(last.at, lang)}</Ltr>} />;
      })}</List>
    </Stack>
  </Workspace>;
}
