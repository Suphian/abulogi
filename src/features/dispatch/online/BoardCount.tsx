"use client";

import { driversFor, unclaimedFor } from "@/domain";
import { Tag } from "@/ui";
import { useDispatch } from "../shared";
import { words } from "./strings";

/** How many drivers can take work now, and how much still waits for one of them. */
export function BoardCount() {
  const { state, actor, now, t } = useDispatch();
  const waiting = unclaimedFor(state, actor, now);
  const overdue = waiting.filter(row => row.overdue).length;
  return (
    <div className="flex flex-wrap gap-2 px-4 py-3 lg:pt-0">
      <Tag>{t(words.online, { count: driversFor(state, actor).filter(d => d.status === "active").length })}</Tag>
      <Tag>{t(words.finding, { count: waiting.length })}</Tag>
      {overdue > 0 && <Tag tone="warn">{t(words.overdue, { count: overdue })}</Tag>}
    </div>
  );
}
