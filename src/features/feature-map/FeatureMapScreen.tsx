"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useCurrentUser } from "@/data";
import { useLang } from "@/i18n";
import {
  Button, Chips, EmptyState, GroupedList, SearchInput, Select, Skeleton, StateIcon,
  Workspace, type LineGroup, type StateShape,
} from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { Actions } from "./Actions";
import { filterCatalog, type Item } from "./catalog";
import { Details } from "./Details";
import { features, type Status } from "./features";
import { areas, questions, statuses, words } from "./strings";

const shapes: Record<Status, StateShape> = { works: "done", simulated: "empty", later: "dashed" };

export function FeatureMapScreen() {
  const user = useCurrentUser();
  const screen = <Suspense fallback={<Skeleton />}><Catalog signedIn={!!user} /></Suspense>;
  return user ? screen : <div className="min-w-0 lg:h-[calc(100dvh-8rem)]">{screen}</div>;
}

function Catalog({ signedIn }: { signedIn: boolean }) {
  const { t } = useLang();
  const params = useSearchParams();
  const router = useRouter();
  const desktop = useDesktop();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const id = params.get("feature");
  const inlineActions = desktop && (signedIn || id === null);
  const status = params.get("status") ?? "all";
  const area = params.get("area") ?? "all";
  const { rows, decisions, counts } = filterCatalog(query, area, status);
  const current = [...questions, ...features].find(item => item.id === id);

  function change(values: Record<string, string>, push = false) {
    const url = new URL(window.location.href);
    url.searchParams.delete("feature");
    for (const [key, value] of Object.entries({ q: query, ...values })) {
      if (!value || (key !== "q" && value === "all")) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    }
    if (push && id === null) router.push(url.pathname + url.search, { scroll: false });
    else router.replace(url.pathname + url.search, { scroll: false });
  }

  function reset() {
    setQuery("");
    router.replace("/features", { scroll: false });
  }

  function line(item: Item) {
    return {
      key: item.id, title: t(item.name), selected: item.id === id,
      onSelect: () => change({ feature: item.id }, true),
      action: inlineActions || "choice" in item ? <Actions item={item} /> : undefined,
    };
  }

  // Open questions come first. The long list stays folded until someone looks for something.
  const browsing = !query && area === "all" && status === "all";
  const groups: LineGroup[] = [];
  if (decisions.length) groups.push({
    key: "questions", title: t(words.questions), count: decisions.length, startsClosed: false,
    lines: decisions.map(item => ({
      ...line(item), icon: <Icon name="message" />, note: t(item.choice),
    })),
  });
  for (const [key, label] of Object.entries(areas)) {
    const group = rows.filter(row => row.area === key);
    if (group.length) groups.push({
      key, title: t(label), count: group.length, startsClosed: browsing,
      lines: group.map(item => ({
        ...line(item), icon: <StateIcon shape={shapes[item.status]} />,
        note: desktop ? item.note && t(item.note)
          : [t(statuses[item.status]), item.note && t(item.note)].filter(Boolean).join(" · "),
        end: desktop ? t(statuses[item.status]) : undefined,
      })),
    });
  }

  return (
    <Workspace
      title={t(words.title)}
      actions={!desktop && (
        <Button variant="quiet" aria-pressed={status === "all"} onClick={() => change({ status: "all" })}>
          {t(words.all)} {counts.all}
        </Button>
      )}
      bar={
        <>
          <Chips label={t(words.status)} value={status}
            onChange={value => change({ status: status === value ? "all" : value })}
            options={Object.entries(desktop ? { all: words.all, ...statuses } : statuses).map(([key, label]) => ({
              value: key, label: <>{t(label)} {counts[key as Status | "all"]}</>,
            }))} />
          <div className="ms-auto flex w-full max-w-full gap-2 lg:w-96">
            <div className="min-w-0 flex-1">
              <Select aria-label={t(words.area)} value={area} onChange={e => change({ area: e.target.value })}
                options={Object.entries({ all: words.areas, ...areas }).map(([value, label]) => ({
                  value, label: t(label),
                }))} />
            </div>
            <div className="min-w-0 flex-1">
              <SearchInput label={t(words.find)} placeholder={t(words.search)} value={query}
                onChange={e => {
                  setQuery(e.target.value);
                  change({ q: e.target.value });
                }} />
            </div>
          </div>
        </>
      }
      side={id === null ? undefined : {
        title: t(current && "choice" in current ? words.questions : words.title),
        closeLabel: t(words.close), onClose: () => change({}),
        children: current ? <Details item={current} /> : <EmptyState title={t(words.missing)}
          action={<Button variant="secondary" onClick={reset}>{t(words.reset)}</Button>} />,
      }}
    >
      <GroupedList key={browsing ? "browse" : ["found", area, status].join("-")} label={t(words.title)} groups={groups}
        empty={<EmptyState title={t(words.empty)}
          action={<Button variant="secondary" onClick={reset}>{t(words.reset)}</Button>} />} />
    </Workspace>
  );
}
