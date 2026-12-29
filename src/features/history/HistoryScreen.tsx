"use client";

import { useMemo, useState } from "react";
import { When } from "@/components";
import { CsvDownload } from "@/features/dispatch/CsvDownload";
import { Office, useOffice } from "@/features/office/common";
import { OfficeWorkspace } from "@/features/office/OfficeWorkspace";
import { w } from "@/features/office/strings";
import { formatDay, formatTime } from "@/i18n";
import { Button, EmptyState, GroupedList, Ltr, PhoneNumber, SearchInput, Select, Stack, Text, type LineGroup } from "@/ui";
import { Icon } from "@/ui/icons";
import { filterRows, historyCsv, historyRows } from "./rows";
import { kinds, words } from "./strings";

export function HistoryScreen() {
  return <Office roles={["admin", "owner"]}><History /></Office>;
}

function Isolated({ text }: { text: string }) {
  return text.split(/\u2066(.*?)\u2069/g).map((piece, index) => index % 2 ? <PhoneNumber key={index} value={piece} /> : piece);
}

function History() {
  const { state, actor, lang, t, panel } = useOffice();
  const [person, setPerson] = useState("");
  const [kind, setKind] = useState("");
  const [query, setQuery] = useState("");
  const [id, select] = useState<string>();
  const rows = useMemo(() => historyRows(state, actor, lang), [state, actor, lang]);
  const people = new Map(rows.map(row => [row.personId, row.who]));
  const filtered = filterRows(rows, person, kind, query, lang);
  const current = filtered.find(r => r.id === id);
  const days = new Map<string, typeof rows>();
  for (const row of filtered) {
    const day = days.get(row.day) ?? [];
    day.push(row);
    days.set(row.day, day);
  }
  const groups: LineGroup[] = Array.from(days, ([day, entries]) => ({
    key: day, title: formatDay(day, lang), count: entries.length,
    lines: entries.map(row => ({
      key: row.id, icon: <Icon name={row.changed ? "info" : "clock"} />,
      title: <Isolated text={row.sentence} />, note: row.changed ? t(words.changes) : undefined,
      end: <Ltr>{formatTime(row.at, lang)}</Ltr>, selected: row.id === id, onSelect: () => select(row.id),
    })),
  }));
  const side = current && panel(current.id, t(kinds[current.kind]), <>
    <Text as="p" strong><Isolated text={current.sentence} /></Text>
    <Text tone="muted"><When at={current.at} /></Text>
    {current.changed && (["before", "after"] as const).map(key =>
      <Stack key={key} gap={1}>
        <Text tone="muted">{t(words[key])}</Text>
        <Text><Isolated text={current[key] || t(words.unset)} /></Text>
      </Stack>)}
    {current.href && current.name && <Button href={current.href} variant="secondary">
      <Isolated text={current.name} />
    </Button>}
    {current.personHref && current.personHref !== current.href &&
      <Button href={current.personHref} variant="quiet">{current.who}</Button>}
  </>, () => select(undefined));
  return <OfficeWorkspace title={t(words.history)} side={side}
    actions={!!filtered.length && <CsvDownload compact file="history.csv" label={t(words.download)} text={historyCsv(filtered, lang)} />}
    bar={<div className="grid w-full min-w-0 grid-cols-2 gap-2 lg:grid-cols-3">
      <Select aria-label={t(words.person)} value={person} onChange={e => { setPerson(e.currentTarget.value); select(undefined); }}
        options={[{ value: "", label: t(words.everyone) }, ...Array.from(people, ([value, label]) => ({ value, label }))]} />
      <Select aria-label={t(w.kind)} value={kind} onChange={e => { setKind(e.currentTarget.value); select(undefined); }}
        options={[{ value: "", label: t(words.all) }, ...Object.entries(kinds).map(([value, name]) => ({ value, label: t(name) }))]} />
      <div className="col-span-2 min-w-0 lg:col-span-1">
        <SearchInput label={t(words.search)} placeholder={t(words.search)} value={query}
          onChange={e => { setQuery(e.currentTarget.value); select(undefined); }} />
      </div>
    </div>}>
    <GroupedList label={t(words.history)} groups={groups}
      empty={<EmptyState title={t(rows.length ? words.empty : w.noHistory)} action={!!rows.length &&
        <Button variant="secondary" onClick={() => { setPerson(""); setKind(""); setQuery(""); }}>{t(w.clear)}</Button>} />} />
  </OfficeWorkspace>;
}
