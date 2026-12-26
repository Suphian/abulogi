"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { HolderText, NextStepText, WindowText, parcelLine, type ParcelLineOptions } from "@/components";
import { useActor, useAppState, useNow, useRun } from "@/data";
import { can, dayBoard, dayOf, nextStep, type Command, type DomainError, type Parcel } from "@/domain";
import { errorText, formatDay, holderText, runTiming, useLang } from "@/i18n";
import { Button, IconButton, Ltr, Notice, Row, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { shiftDay, validDay } from "./model";
import { s, shortStep } from "./strings";

export function useDispatch() {
  const state = useAppState();
  const actor = useActor();
  const now = useNow();
  const today = dayOf(now);
  const allowed = (type: Command["type"]) => can(state, actor, type);
  return { state, actor, now, today, allowed, ...useLang() };
}

export function useDispatchBoard() {
  const data = useDispatch();
  const { state, actor, now, today } = data;
  const params = useSearchParams();
  const day = validDay(params.get("day"), today);
  const board = useMemo(() => dayBoard(state, actor, day, now), [state, actor, day, now]);
  return { ...data, day, params, board };
}

export function navigate(changes: Record<string, string | null>, replace = false) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(changes)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (window.location.href !== url.href) {
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }
}

export function DayPicker({ day, onChange }: { day: string; onChange(day: string): void }) {
  const { t, lang } = useLang();
  const today = dayOf(useNow());
  return (
    <span className="inline-flex items-center gap-1">
      {day === today ? t(s.today) :
        <Button variant="quiet" title={t(s.today)} onClick={() => onChange(today)}>
          <span className="hidden sm:inline">{formatDay(day, lang)}</span>
          <Ltr className="sm:hidden">{day.slice(5).split("-").reverse().join("/")}</Ltr>
        </Button>}
      <IconButton label={t(s.prev)} icon={<Icon name="back" />} onClick={() => onChange(shiftDay(day, -1))} />
      <IconButton label={t(s.next)} icon={<Icon name="forward" />} onClick={() => onChange(shiftDay(day, 1))} />
    </span>
  );
}

export function useSave(onSaved?: () => void) {
  const run = useRun();
  const [error, setError] = useState<DomainError>();
  function save(command: Command) {
    const result = run(command, { success: s.saved });
    if (result.ok) {
      setError(undefined);
      onSaved?.();
    } else setError(result.error);
  }
  return { save, error, reset: () => setError(undefined) };
}

export function Failure({ error }: { error?: DomainError }) {
  const { t } = useLang();
  if (!error) return null;
  const message = error.field === "window" && error.code === "wrong_status" ? s.passed
    : error.field === "window" && error.code === "missing_field" ? s.invalidWindow : errorText[error.code];
  if (message === errorText[error.code] && !error.parcelId) return null;
  return <Notice tone="bad" title={t(message)}>{error.parcelId && <Ltr>{error.parcelId}</Ltr>}</Notice>;
}

export function ParcelIds({ ids }: { ids: string[] }) {
  return <Row gap={2}>{ids.map(id => <Ltr key={id}>{id}</Ltr>)}</Row>;
}

export function parcelUrl(id: string) {
  return "/dispatch/parcels/" + encodeURIComponent(id);
}

export function OpenParcel({ parcel }: { parcel: Parcel }) {
  const { t } = useLang();
  return <Button href={parcelUrl(parcel.id)} variant="secondary">{t(s.open)}</Button>;
}

export function dispatchLine(parcel: Parcel, options: ParcelLineOptions) {
  const line = parcelLine(parcel, { ...options, shop: false });
  const driver = options.drivers?.find(d => parcel.holder.kind === "driver" && d.id === parcel.holder.userId);
  const holder = driver ? [s.driver[options.lang], driver.name[options.lang]].join(" ") : parcel.holder.kind === "shop"
    ? <><span className="hidden lg:inline">{s.shop[options.lang]} {line.note}</span><span className="lg:hidden">{holderText.shop[options.lang]}</span></>
    : holderText[parcel.holder.kind][options.lang];
  return {
    ...line, key: parcel.id,
    title: <>{line.title}<span className="sr-only"> <Ltr>{parcel.id}</Ltr> · <HolderText parcel={parcel} />
      {" · "}<NextStepText parcel={parcel} /> · <WindowText window={parcel.window} /></span></>,
    note: <>{options.late && <Text tone="warn" className="lg:hidden">{runTiming.late[options.lang]} · </Text>}
      {holder} · {shortStep[nextStep(parcel)][options.lang]}</>,
  };
}
