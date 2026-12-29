"use client";

import { useEffect, useMemo, useRef } from "react";
import { useParcelOptions } from "@/components";
import type { Parcel } from "@/domain";
import { shiftDay, weekFor, windowGroups, type WeekDriver } from "@/domain/week";
import { errorText, formatDay } from "@/i18n";
import { Button, Chips, EmptyState, GroupedList, IconButton, Notice, Row, Text, Workspace } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { Week } from "@/ui/week";
import { useListPanel } from "../ListPanel";
import { validDay } from "../model";
import { dispatchLine, navigate, useDispatch } from "../shared";
import { s } from "../strings";
import { ViewSwitch } from "./ViewSwitch";
import { w } from "./strings";

export function WeekScreen() {
  const { state, actor, now, today, lang, t } = useDispatch();
  const { params, interaction, side } = useListPanel();
  const options = useParcelOptions();
  const desktop = useDesktop();
  const day = validDay(params.get("day"), "");
  const anchor = day || validDay(params.get("week"), today);
  const week = useMemo(() => weekFor(state, actor, now, anchor), [state, actor, now, anchor]);
  const heading = useRef<HTMLSpanElement>(null);
  const previousDay = useRef(day);
  useEffect(() => {
    // The date or row that opened this list is no longer on the page.
    if (previousDay.current !== day && !side) heading.current?.focus();
    previousDay.current = day;
  }, [day, side]);
  if (!week) return <Workspace title={t(w.week)}><Notice tone="bad" title={t(errorText.not_allowed)} /></Workspace>;

  const selected = week.days.find(d => d.day === day);
  const courier = selected ? params.get("courier") : null;
  const range = [week.start, week.days[6].day].map(date => formatDay(date, lang)).join(" – ");
  const title = selected ? formatDay(selected.day, lang) : range;
  const changeWeek = (week: string | null, replace = false) => navigate({ week, day: null, courier: null, parcel: null }, replace);
  const openDay = (day: string, courier: string | null = null) => navigate({ week: null, day, courier, parcel: null });

  function name(row: WeekDriver) {
    if (row.key === "none") return t(s.noDriver);
    const role = t(row.key === "carrier" ? s.carrier : s.driver);
    return row.name ? [role, t(row.name)].join(" ") : role;
  }
  function lines(parcels: Parcel[]) {
    return parcels.map(p => ({
      ...dispatchLine(p, { ...options, ...interaction(p.id) }),
      // The group heading already gives the delivery window.
      endNote: undefined,
    }));
  }
  const switcher = <ViewSwitch value="week" compact={!desktop} onChange={value => navigate({
    view: value === "map" ? "map" : null, week: null, day: day || params.get("week"),
    courier: courier === "none" ? null : courier, chip: courier === "none" ? "free" : null,
  })} />;
  const back = () => changeWeek(week.days.some(d => d.day === today) ? null : week.start, true);

  return (
    <Workspace title={<span ref={heading} tabIndex={-1} aria-live="polite">{title}</span>} side={side} actions={desktop && switcher}
      bar={<>
        {!desktop && <div className="flex w-full justify-center">{switcher}</div>}
        {selected ? <>
          <Button variant="quiet" icon={<Icon name="back" />} onClick={back}>{t(w.back)}</Button>
          {!!(selected.drivers.length || courier) && <Chips label={t(s.driver)} value={courier ?? ""}
            onChange={key => openDay(day, key || null)} options={[
              { value: "", label: [t(s.all), selected.parcels.length].join(" ") },
              ...selected.drivers.map(row => ({ value: row.key, label: [name(row), row.count].join(" "), disabled: !row.count })),
            ]} />}
        </> : <Row gap={1} className="w-full justify-center lg:justify-start">
          <IconButton label={t(w.previous)} icon={<Icon name="back" />} onClick={() => changeWeek(shiftDay(week.start, -7))} />
          <Button variant="secondary" onClick={() => changeWeek(null)}>{t(w.thisWeek)}</Button>
          <IconButton label={t(w.next)} icon={<Icon name="forward" />} onClick={() => changeWeek(shiftDay(week.start, 7))} />
        </Row>}
      </>}>
      {selected ? (
        <GroupedList key={day} label={title} groups={windowGroups(selected, courier).map(({ range, parcels }) => ({
          key: range, title: "\u2066" + range + "\u2069", count: parcels.length, lines: lines(parcels),
        }))} empty={<EmptyState title={t(courier ? s.noMatches : s.noParcels)}
          action={courier ? <Button variant="secondary" onClick={() => openDay(day)}>{t(s.reset)}</Button> : undefined} />} />
      ) : <>
        <Week label={t(w.week)} days={week.days.map(d => ({
          date: d.day, title: formatDay(d.day, lang), current: d.day === today, quiet: d.off,
          note: [d.day === today && t(s.today), d.off && t(w.off)].filter(Boolean).join(" · "),
          summary: <>
            {t(w.deliveries, { count: d.parcels.length })}
            {d.parcels.length > 0 && <Text tone={d.late ? "warn" : "muted"} strong={d.late > 0}>
              {t(w.late, { count: d.late })}
            </Text>}
          </>,
          detail: d.overCapacity.map(({ areaId, area, overBy }) =>
            <Text key={areaId} tone="bad" size="small">{t(w.areaLimit, { name: t(area), count: overBy })}</Text>),
          onSelect: () => openDay(d.day),
          rows: d.drivers.map(row => ({
            key: row.key, title: name(row), count: row.count,
            warning: row.overBy ? t(w.driverLimit, { count: row.overBy }) : undefined,
            onSelect: () => openDay(d.day, row.key),
          })),
        }))} />
        {!!week.unscheduled.length && <GroupedList label={t(w.noTime)} groups={[{
          key: "unscheduled", title: t(w.noTime), count: week.unscheduled.length, lines: lines(week.unscheduled),
        }]} />}
      </>}
    </Workspace>
  );
}
