import { dayOf, type Message } from "@/domain";
import type { Conversation } from "@/domain/conversations";

export function messageDays(messages: readonly Message[], to: string) {
  const newest = messages.filter(m => to === "all" || m.to.kind === to)
    .reverse().sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return byDay(newest, message => message.at);
}

export function conversationDays(threads: readonly Conversation[], to: string) {
  const visible = threads.filter(t => to === "pending" ? t.needsAnswer : to === "all" || t.kind === to);
  return byDay(visible, thread => thread.last.at);
}

function byDay<T>(items: T[], at: (item: T) => string) {
  const days = new Map<string, T[]>();
  for (const message of items) {
    const day = dayOf(new Date(at(message)));
    const list = days.get(day) ?? [];
    list.push(message);
    days.set(day, list);
  }
  return Array.from(days);
}
