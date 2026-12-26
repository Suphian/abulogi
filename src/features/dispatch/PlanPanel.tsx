"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRun } from "@/data";
import { dayOf, suggestPlan, type Day, type DayPlan, type DomainError, type PlanRun } from "@/domain";
import { errorText, formatDay, formatTime, plural, useLang } from "@/i18n";
import { Button, Checkbox, Divider, Ltr, Notice, Row, Stack, Tag, Text } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { fewerLate as fewerLateText, parcelCount, planText as copy, reasonText } from "./plan/strings";
import { parcelUrl, useDispatch } from "./shared";
import { s } from "./strings";

type Props = { day: Day; onCancel(): void; onApplied(): void };

const km = (value: number) => Math.round(value * 10) / 10;

function Summary({ plan }: { plan: DayPlan }) {
  const { t, lang } = useLang();
  const { newlyAssigned, savedKm, fewerLate } = plan;
  const gains = [
    newlyAssigned > 0 && t(newlyAssigned === 1 ? copy.assignedOne : copy.assigned, { count: newlyAssigned }),
    fewerLate > 0 && plural(fewerLate, fewerLateText, lang),
    km(savedKm) > 0 && t(copy.saved, { km: km(savedKm) }),
  ].filter(Boolean);
  const earlier = plan.runs.some(r => r.after.finishAt < r.before.finishAt);
  return <Text as="p" role="status" strong>
    {!plan.changed ? t(copy.none) : gains.slice(0, 2).join(" · ") || t(earlier ? copy.earlier : copy.balanced)}
  </Text>;
}

function Change({ before, after, distance }: { before: string | number; after: string | number; distance?: boolean }) {
  const { t } = useLang();
  return <Row gap={1}>
    {before !== after && <><Text tone="muted"><bdi>{before}</bdi></Text><Icon name="forward" size="small" /></>}
    <Text strong><bdi>{distance ? t(copy.km, { value: after }) : after}</bdi></Text>
  </Row>;
}

function Stops({ run }: { run: PlanRun }) {
  const { t, lang } = useLang();
  return <ol className="flex flex-col gap-3">
    {run.stops.map(({ kind, name, parcelIds, at, late }, i) => (
      <li key={i} className="flex items-start gap-2">
        <Text tone="muted">{i + 1}</Text>
        <Stack gap={1} className="min-w-0 flex-1">
          <Text>{[kind === "shop" ? t(copy.pickup) : kind === "return" ? t(copy.back) : null, t(name)]
            .filter(Boolean).join(" · ")}</Text>
          {kind !== "hub" && <Row gap={2}>
            {parcelIds.map(id => <span key={id} className="inline-flex items-center gap-1">
              <Text tone="muted"><Ltr>{id}</Ltr></Text>
              {run.newParcelIds.includes(id) && <Tag tone="good">{t(copy.new)}</Tag>}
            </span>)}
          </Row>}
        </Stack>
        <Text tone={late ? "bad" : "muted"}>{late && t(copy.late)} <Ltr>{formatTime(at, lang)}</Ltr></Text>
      </li>
    ))}
  </ol>;
}

function Driver({ run, day, skipped, onToggle }: {
  run: PlanRun; day: Day; skipped: boolean; onToggle(): void;
}) {
  const { t, lang } = useLang();
  const [open, setOpen] = useState(false);
  const { before, after, name, load, limit } = run;
  const finish = (at: string) => dayOf(new Date(at)) === day ? formatTime(at, lang)
    : [formatDay(at, lang), formatTime(at, lang)].join(" ");
  return <Stack gap={2}>
    <Row gap={2}>
      {run.changed || skipped ? <Checkbox checked={!skipped} aria-label={t(copy.include, { name: t(name) })} onChange={onToggle}>
        <Text strong>{t(name)}</Text>
      </Checkbox> : <Text strong>{t(name)}</Text>}
      {skipped || !run.changed ? <Text tone="muted">{t(skipped ? copy.skipped : copy.unchanged)}</Text>
        : run.newParcelIds.length > 0 && <Tag tone="good">{t(copy.added, { count: run.newParcelIds.length })}</Tag>}
      {!skipped && <Text className="ms-auto">{plural(run.parcelIds.length, parcelCount, lang)}</Text>}
    </Row>
    {!skipped && <>
      <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_4rem] gap-2">
        <Stack gap={1}>
          <Text tone="muted">{t(copy.distance)}</Text>
          <Change distance before={km(before.distanceKm)} after={km(after.distanceKm)} />
        </Stack>
        <Stack gap={1}>
          <Text tone="muted">{t(copy.finish)}</Text>
          <Change before={finish(before.finishAt)} after={finish(after.finishAt)} />
        </Stack>
        <Stack gap={1}>
          <Text tone="muted">{t(copy.late)}</Text>
          <Change before={before.late} after={after.late} />
        </Stack>
      </div>
      <Row className="justify-between">
        <Text tone="muted">{t(copy.load)} <Ltr>{limit === null ? load : [load, limit].join(" / ")}</Ltr></Text>
        {run.stops.length > 0 && <Button variant="quiet" aria-expanded={open} onClick={() => setOpen(!open)}
          icon={<Icon name={open ? "expand" : "forward"} />}>{t(open ? copy.hide : copy.show)}</Button>}
      </Row>
      {open && <Stops run={run} />}
    </>}
  </Stack>;
}

function Unassigned({ items }: { items: DayPlan["unassigned"] }) {
  const { t } = useLang();
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  return <>
    <Divider />
    <Stack gap={1}>
      <Text as="h3" strong>{t(copy.nobody)} · {items.length}</Text>
      {(all ? items : items.slice(0, 3)).map(({ parcelId, reason }) =>
        <Row key={parcelId} className="justify-between">
          <Button variant="quiet" href={parcelUrl(parcelId)}><Ltr>{parcelId}</Ltr><Icon name="forward" /></Button>
          <Text tone="muted">{t(reasonText[reason])}</Text>
        </Row>)}
      {items.length > 3 && <Button variant="quiet" onClick={() => setAll(!all)} aria-expanded={all}>
        {t(all ? copy.less : copy.showAll, { count: items.length })}
      </Button>}
    </Stack>
  </>;
}

export function PlanPanel({ day, onCancel, onApplied }: Props) {
  const { state, actor, now, t } = useDispatch();
  const desktop = useDesktop();
  const run = useRun();
  const top = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<DomainError>();
  const [excluded, setExcluded] = useState<string[]>([]);
  // Keep the exact proposal under review until it is accepted or refreshed.
  const [snapshot, setSnapshot] = useState({ state, now });
  const original = useMemo(() => suggestPlan(snapshot.state, actor, day, snapshot.now), [snapshot, actor, day]);
  const plan = useMemo(() => excluded.length || state !== snapshot.state ? suggestPlan(state, actor, day, snapshot.now, excluded)
    : original, [state, snapshot, actor, day, excluded, original]);
  const stale = plan?.revision !== original?.revision || error?.field === "plan";
  useEffect(() => {
    top.current?.parentElement?.scrollTo(0, 0);
    if (desktop) top.current?.querySelector<HTMLElement>("input, button")?.focus({ preventScroll: true });
  }, [desktop, error, stale, snapshot]);
  if (!plan || !original) return null;
  const changed = original.changed;
  function save(plan: DayPlan) {
    const runs = plan.runs.filter(r => r.changed).map(({ driverId, parcelIds, revision }) => ({ driverId, parcelIds, revision }));
    const result = run({ type: "applyPlan", day, runs });
    if (result.ok) onApplied();
    else setError(result.error);
  }
  function refresh() {
    setSnapshot({ state, now });
    setError(undefined);
    setExcluded([]);
  }
  return (
    <div ref={top} className="flex flex-col gap-3 p-4">
      <Text as="h2" strong className="hidden lg:block lg:ps-10">{t(s.planDay)}</Text>
      {error || stale ? <>
        <Notice tone="bad" title={t(stale || !error ? copy.stale : errorText[error.code])} />
        <Button onClick={refresh}>{t(copy.refresh)}</Button>
      </> : changed ? <>
        <Summary plan={plan} />
        {original.runs.map(r => {
          const skipped = excluded.includes(r.driverId);
          const current = skipped ? r : plan.runs.find(other => other.driverId === r.driverId);
          return current && <Stack gap={2} key={r.driverId}>
            <Divider />
            <Driver day={day} run={current} skipped={skipped} onToggle={() => setExcluded(ids => skipped
              ? ids.filter(id => id !== r.driverId) : [...ids, r.driverId])} />
          </Stack>;
        })}
      </> : <Text strong>{t(copy.same)}</Text>}
      {!error && !stale && <Unassigned items={plan.unassigned} />}
      {changed && !error && !stale && <Text tone="muted">{t(copy.estimate)}</Text>}
      <Row className="justify-end">
        <Button variant="quiet" onClick={onCancel}>{t(changed ? copy.cancel : s.close)}</Button>
        {changed && !error && !stale && <Button disabled={!plan.changed} onClick={() => save(plan)}>{t(copy.accept)}</Button>}
      </Row>
    </div>
  );
}
