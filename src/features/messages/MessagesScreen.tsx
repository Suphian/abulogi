"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";
import { useAppState, useCurrentUser, useNow } from "@/data";
import { conversationsFor, type ConversationEntry } from "@/domain/conversations";
import { formatDay, formatTime, useLang } from "@/i18n";
import { Avatar, Button, Chips, EmptyState, GroupedList, Ltr, Skeleton, Tag, Workspace } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { MessageDetail, useParticipant } from "./MessageDetail";
import { MessageText } from "./MessageText";
import { conversationDays } from "./days";
import { recipients, words } from "./strings";
import { ChatInbox } from "./Chat";

export function MessagesScreen() {
  const user = useCurrentUser();
  const { t } = useLang();
  if (!user) return <Workspace title={t(words.title)}><EmptyState title={t(words.signIn)} /></Workspace>;
  return <Suspense fallback={<Skeleton />}><Messages userId={user.id} /></Suspense>;
}

function Messages({ userId }: { userId: string }) {
  const params = useSearchParams();
  const chat = params.get("chat");
  if (chat) return <ChatInbox contact={chat} />;
  return <Updates userId={userId} />;
}

function Updates({ userId }: { userId: string }) {
  const state = useAppState();
  const desktop = useDesktop();
  const router = useRouter();
  const { lang, t, say } = useLang();
  const participant = useParticipant();
  const params = useSearchParams();
  const id = params.get("message");
  const to = params.get("to") ?? "all";
  const now = useNow();
  const threads = useMemo(() => conversationsFor(state, { kind: "user", userId }, now), [state, userId, now]);
  const selected = id && threads.find(thread => thread.entries.some(entry => entry.id === id));
  const title = selected ? participant(selected) : t(words.title);
  const days = conversationDays(threads, to);

  function filter(kind: string) {
    const query = new URLSearchParams();
    if (kind !== "all") query.set("to", kind);
    router.replace(query.size ? "/messages?" + query : "/messages", { scroll: false });
  }

  function open(messageId: string) {
    const query = new URLSearchParams(params);
    query.set("message", messageId);
    const url = "/messages?" + query;
    if (id === null) router.push(url, { scroll: false });
    else router.replace(url, { scroll: false });
  }

  function preview(entry: ConversationEntry) {
    return entry.type === "message" ? <MessageText message={entry.message} language={lang} preview />
      : <bdi>{say(entry.text)}</bdi>;
  }

  const reset = <Button variant="secondary" onClick={() => filter("all")}>{t(words.reset)}</Button>;
  const filters = { all: words.all, pending: words.pending, buyer: words.buyers, shop: words.shops, driver: words.drivers };
  const options = Object.entries(filters).map(([value, label]) => ({ value, label: t(label) }));
  // Keep older department-specific demo links working without extra permanent chips.
  if (to === "dispatch" || to === "finance" || to === "user") options.push({ value: to, label: t(recipients[to]) });

  return (
    <Workspace
      title={t(words.title)}
      actions={(desktop || !selected) && <Button href="/messages?chat=inbox" icon={<Icon name="messages" />}>{t(words.chats)}</Button>}
      bar={<Chips label={t(words.to)} value={to} onChange={filter} options={options} />}
      side={id === null ? undefined : {
        title: desktop || !selected ? title : [title, t(words.pretend)].join(" · "),
        closeLabel: t(words.close), onClose: () => filter(to),
        children: selected ? <MessageDetail key={selected.entries[0].id} thread={selected} current={id} onSelect={open} onClose={() => filter(to)} />
          : <EmptyState title={t(words.missing)} action={reset} />,
      }}
    >
      <Tag>{t(words.pretend)}</Tag>
      <GroupedList label={t(words.title)}
        empty={<EmptyState title={t(to === "pending" ? words.caughtUp : words.empty)}
          detail={!threads.length && t(words.emptyHint)} action={to !== "all" && reset} />}
        groups={days.map(([day, list]) => ({
          key: day, title: formatDay(day, lang), count: list.length,
          lines: list.map(thread => {
            const last = thread.last;
            const pending = thread.entries.find(entry => entry.type === "question" && entry.open);
            const name = participant(thread);
            return {
              key: thread.entries[0].id, stacked: true, selected: thread === selected,
              onSelect: () => open(pending?.id ?? last.id),
              icon: pending ? <Icon name="message" /> : <span aria-hidden="true"><Avatar name={name} /></span>,
              title: <bdi>{name}</bdi>, note: preview(last),
              end: <Ltr>{formatTime(last.at, lang)}</Ltr>,
              endNote: pending && <Tag tone="warn">{t(words.pending)}</Tag>,
            };
          }),
        }))}
      />
    </Workspace>
  );
}
