"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useActor, useAppState, useNow } from "@/data";
import { dayBoard, dayOf, type RunView } from "@/domain";
import { useLang } from "@/i18n";
import { Button, Chips, EmptyState, GroupedList, List, ListRow, Stack, StateIcon, Workspace } from "@/ui";
import { parcelGroups, parcelLine, useParcelOptions } from "./parcelLine";
import { RunMap } from "./RunMap";
import { RunSummary } from "./RunSummary";
import { screens, words } from "./strings";

function driverId(run: RunView) {
  return run.who.kind === "driver" ? run.who.user.id : "carrier";
}

/** Until the dispatch feature replaces its placeholder, make the shell's hub,
 * map and driver links usable with the shared list and run components. */
export function DayPreview() {
  const { t } = useLang();
  const router = useRouter();
  const params = useSearchParams();
  const view = params.get("view");
  const hub = view === "hub";
  const map = view === "map";
  const [filter, setFilter] = useState<"all" | "late" | "unassigned">("all");
  const now = useNow();
  const board = dayBoard(useAppState(), useActor(), dayOf(now), now);
  const options = useParcelOptions();
  if (!board) return null;
  const active = board.runs.find(run => driverId(run) === params.get("driver"));
  const late = new Set(board.late.map(p => p.id));
  const unassigned = new Set(board.unassigned.map(p => p.id));
  function select(id: string) {
    router.push("/dispatch?driver=" + encodeURIComponent(id));
  }
  const groups = parcelGroups(board).flatMap(group => {
    if (hub && group.key !== "atHub") return [];
    const lines = group.parcels
      .filter(p => hub || filter === "all" || (filter === "late" ? late : unassigned).has(p.id))
      .map(p => ({
        key: p.id, ...parcelLine(p, { ...options, late: late.has(p.id), href: "/dispatch/parcels/" + encodeURIComponent(p.id) }),
      }));
    return lines.length ? [{
      key: group.key, icon: <StateIcon shape={group.shape} />, title: t(group.title),
      count: lines.length, lines, startsClosed: group.key === "delivered",
    }] : [];
  });
  const title = t(hub ? screens.hub : map ? screens.map : screens.route);
  return (
    <Workspace title={title}
      actions={!map && <Button className="hidden lg:inline-flex" variant="quiet" href="/dispatch?view=map">{t(screens.map)}</Button>}
      bar={!map && !hub && <Chips label={t(screens.parcels)} value={filter} onChange={setFilter}
        options={[
          { value: "all", label: t(words.all) },
          { value: "late", label: t(words.lateCount, { count: late.size }) },
          { value: "unassigned", label: t(words.noDriverCount, { count: unassigned.size }) },
        ]} />}
      side={active && {
        title: active.who.kind === "driver" ? t(active.who.user.name) : t(words.carrier),
        closeLabel: t(words.close), onClose: () => router.push("/dispatch"),
        children: (
          <Stack gap={0}>
            <RunMap key={driverId(active)} runs={[active]} selected={driverId(active)} />
            <div className="p-4"><RunSummary run={active} /></div>
            <List>
              {active.points.map(point => (
                <ListRow key={point.key} title={t(point.name)}
                  leading={<StateIcon shape={point.state === "done" ? "done" : point.state === "current" ? "moving" : "empty"}
                    label={t(words[point.state])} />} />
              ))}
            </List>
          </Stack>
        ),
      }}
    >
      {map ? (
        <Stack>
          <RunMap runs={board.runs} onSelect={select} />
          <List>
            {board.runs.map(run => (
              <ListRow key={driverId(run)} onClick={() => select(driverId(run))}
                title={run.who.kind === "driver" ? t(run.who.user.name) : t(words.carrier)}
                trailing={t(words.left, { count: run.left })} />
            ))}
          </List>
        </Stack>
      ) : <GroupedList label={title} groups={groups} empty={<EmptyState title={t(words.noResults)} />} />}
    </Workspace>
  );
}
