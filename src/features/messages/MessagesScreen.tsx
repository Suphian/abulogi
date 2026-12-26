"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";
import { useAppState, useCurrentUser } from "@/data";
import type { Message } from "@/domain";
import { formatDay, formatTime, useLang } from "@/i18n";
import { Button, Chips, EmptyState, GroupedList, IconButton, Skeleton, Tag, Workspace } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { MessageDetail, MessageText } from "./MessageDetail";
import { messageDays } from "./days";
import { channels, recipients, words } from "./strings";
import { recipientName } from "./templates";

export function MessagesScreen() {
  const user = useCurrentUser();
  const screen = <Suspense fallback={<Skeleton />}><Messages /></Suspense>;
  return user ? screen : <div className="min-w-0 lg:h-[calc(100dvh-8rem)]">{screen}</div>;
}

function Messages() {
  const { messages } = useAppState();
  const desktop = useDesktop();
  const router = useRouter();
  const { lang, t } = useLang();
  const params = useSearchParams();
  const id = params.get("message");
  const to = params.get("to") ?? "all";
  const selected = messages.find(message => message.id === id);
  const days = useMemo(() => messageDays(messages, to), [messages, to]);

  function filter(kind: string) {
    const query = new URLSearchParams();
    if (kind !== "all") query.set("to", kind);
    router.replace(query.size ? "/messages?" + query : "/messages", { scroll: false });
  }

  function open(message: Message) {
    const query = new URLSearchParams(params);
    query.set("message", message.id);
    const url = "/messages?" + query;
    if (id === null) router.push(url, { scroll: false });
    else router.replace(url, { scroll: false });
  }

  const reset = <Button variant="secondary" onClick={() => filter("all")}>{t(words.reset)}</Button>;
  return (
    <Workspace
      title={t(words.title)}
      actions={<Tag>{t(words.pretend)}</Tag>}
      bar={
        <Chips label={t(words.to)} value={to} onChange={filter}
          options={Object.entries({ all: words.all, ...recipients }).map(([value, label]) => ({
            value, label: t(label),
          }))} />
      }
      side={id === null ? undefined : {
        title: t(words.title), closeLabel: t(words.close), onClose: () => filter(to),
        children: selected ? <MessageDetail message={selected} />
          : <EmptyState title={t(words.missing)} action={reset} />,
      }}
    >
      <GroupedList label={t(words.title)}
        empty={<EmptyState title={t(words.empty)} detail={!messages.length && t(words.emptyHint)}
          action={to !== "all" && reset} />}
        groups={days.map(([day, list]) => ({
          key: day, title: formatDay(day, lang), count: list.length,
          lines: list.map(message => ({
            key: message.id, selected: message.id === id, onSelect: () => open(message),
            icon: <Icon name={message.channel === "app" ? "alerts" : "message"} />,
            title: <bdi>{recipientName(message, lang)}</bdi>,
            note: <MessageText message={message} language={lang} />,
            meta: desktop ? [{ key: "channel", value: t(channels[message.channel]), width: 84 }] : undefined,
            end: formatTime(message.at, lang), endNote: desktop ? undefined : t(channels[message.channel]),
            action: message.to.kind === "buyer" && message.link
              ? <IconButton label={t(words.open)} icon={<Icon name="forward" />} href={message.link} />
              : undefined,
          })),
        }))}
      />
    </Workspace>
  );
}
