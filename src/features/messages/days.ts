import { dayOf, type Message } from "@/domain";

export function messageDays(messages: readonly Message[], to: string) {
  const days = new Map<string, Message[]>();
  const newest = messages.filter(m => to === "all" || m.to.kind === to)
    .reverse().sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  for (const message of newest) {
    const day = dayOf(new Date(message.at));
    const list = days.get(day) ?? [];
    list.push(message);
    days.set(day, list);
  }
  return Array.from(days);
}
