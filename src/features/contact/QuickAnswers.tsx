"use client";

import { updateText } from "@/components/ParcelTrack";
import { useRun } from "@/data";
import type { DriverUpdate } from "@/domain";
import { useLang } from "@/i18n";
import { QuickReplies } from "@/ui/contact";
import { words } from "./strings";

const answers: DriverUpdate[] = [
  { kind: "on_my_way" }, { kind: "arriving_soon" }, { kind: "checkpoint" },
  ...[15, 30, 60].map(minutesLate => ({ kind: "running_late" as const, minutesLate })),
  { kind: "road_closed" }, { kind: "on_time" },
];

/** The driver's ready-made updates, sent to one recipient with one tap. */
export function QuickAnswers({ chat }: { chat: string }) {
  const { t, lang } = useLang();
  const run = useRun();
  return (
    <QuickReplies label={t(words.answers)} options={answers.map(update => ({
      key: update.kind + (update.minutesLate ?? ""),
      label: updateText(update, lang),
      onChoose: () => { run({ type: "sendChat", contact: chat, text: "", update }); },
    }))} />
  );
}
