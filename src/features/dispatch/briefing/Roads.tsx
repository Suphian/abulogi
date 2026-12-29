import { useId, useState, type FormEvent } from "react";
import { useRun } from "@/data";
import type { Parcel } from "@/domain";
import type { Briefing } from "@/domain/briefing";
import { canReviseRoadStop, roadReport, roadReview, type RoadGroup } from "@/domain/disruptions";
import { driverUpdateKind, errorText, formatWindow, useLang } from "@/i18n";
import { Button, Checkbox, Dialog, Divider, Ltr, Notice, Row, Stack, Text } from "@/ui";
import { WindowFields } from "../ParcelActions";
import { parcelUrl } from "../shared";
import { s } from "../strings";
import { b } from "./strings";

function Stop({ parcel }: { parcel: Parcel }) {
  const { t, lang } = useLang();
  const report = roadReport(parcel);
  return <span className="flex min-w-0 flex-col gap-1">
    <span><Ltr>{parcel.id}</Ltr> · {t(parcel.buyer.locality)}</span>
    <Text size="small" tone="muted">{parcel.window ? formatWindow(parcel.window, lang) : t(b.window)}</Text>
    {report && <Text tone="warn" size="small">{t(report === "held" ? b.stopped : driverUpdateKind[report])}</Text>}
  </span>;
}

type Review = { group: RoadGroup; resume: boolean };

// Keep the original preview fixed, even if another browser tab scans a parcel.
// The command checks all the versions before changing any of these stops.
function ReviewStops({ group, resume, close }: Review & { close(): void }) {
  const { t } = useLang();
  const run = useRun();
  const stops = resume ? group.held : group.candidates;
  const [ids, setIds] = useState(() => stops.filter(roadReport).map(p => p.id));
  const [error, setError] = useState("");
  const [reschedule, setReschedule] = useState(false);
  const [windowError, setWindowError] = useState("");
  const formId = useId();
  const selected = stops.filter(p => ids.includes(p.id));
  const canRevise = resume && selected.length > 0 && selected.every(canReviseRoadStop);
  const revise = canRevise && reschedule;

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected.length) return;
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "");
    const window = revise ? { day: value("day"), from: value("from"), to: value("to") } : undefined;
    const review = roadReview(group.area.id, selected);
    const parcelId = selected[0].id;
    const result = run(resume ? { type: "liftHold", parcelId, review: { ...review, window } }
      : { type: "placeHold", parcelId, reason: "road_closed", review }, { success: s.saved });
    if (result.ok) close();
    else if (result.error.field === "window") {
      setWindowError(t(result.error.code === "area_full" ? errorText.area_full : b.checkTime));
    } else setError(t(result.error.field === "review" ? b.stale : errorText[result.error.code]));
  }

  const choices = (list: Parcel[]) => list.map(p => (
    <Checkbox key={p.id} checked={ids.includes(p.id)} aria-label={t(s.select, { id: p.id })}
      onChange={event => setIds(event.currentTarget.checked ? [...ids, p.id] : ids.filter(id => id !== p.id))}>
      <Stop parcel={p} />
    </Checkbox>
  ));
  const nearby = stops.filter(p => !roadReport(p));
  return <Dialog open title={t(group.area.name)} onClose={close} closeLabel={t(s.close)}
    footer={<Button disabled={!selected.length || !!error} form={formId} type="submit">
      {t(revise ? b.reschedule : resume ? b.release : b.apply, { count: selected.length })}
    </Button>}>
    <form id={formId} onSubmit={apply} onChange={() => setWindowError("")}>
      <Stack>
        <Text strong>{t(resume ? b.lift : b.proposed)}</Text>
        {choices(stops.filter(roadReport))}
        {!!nearby.length && <>
          <Text tone="muted">{t(b.sameArea)}</Text>
          {choices(nearby)}
        </>}
        {group.protectedCount > 0 && <Text>{t(b.otherHolds, { count: group.protectedCount })}</Text>}
        {canRevise && <Checkbox label={t(b.revise)} checked={reschedule}
          onChange={event => setReschedule(event.currentTarget.checked)} />}
        {revise && <WindowFields error={windowError} />}
        <Text tone="muted" size="small">{t(b.notify)}</Text>
        {error && <Notice tone="bad" title={error} />}
      </Stack>
    </form>
  </Dialog>;
}

export function Roads({ data, change }: { data: Briefing; change(p: Parcel): void }) {
  const { t } = useLang();
  const [review, setReview] = useState<Review>();
  return <Stack>
    {!data.roads.length && <Text tone="muted">{t(b.enough)}</Text>}
    {data.roads.map((group, i) => {
      const { area, reported, candidates, held, canAct } = group;
      return <Stack key={area.id} role="group" aria-label={t(area.name)} gap={2}>
        {i > 0 && <Divider />}
        <Row className="justify-between">
          <Text as="h3" strong>{t(area.name)}</Text>
          {area.paused ? <Button href="/dispatch?panel=areas" variant="secondary">{t(b.paused)}</Button>
            : <Text tone="muted">{t(b.reported)} · {reported.length}</Text>}
        </Row>
        {reported.map(p => <Row key={p.id} className="justify-between" gap={1}>
          <Button variant="quiet" href={parcelUrl(p.id)}><Stop parcel={p} /></Button>
          {canAct && !area.paused && (candidates.includes(p) || held.includes(p)) &&
            <Button variant="secondary" onClick={() => change(p)}>{t(s.change)}</Button>}
        </Row>)}
        {canAct && !area.paused && <Row gap={2}>
          {!!candidates.length && <Button variant="secondary" onClick={() => setReview({ group, resume: false })}>
            {t(b.review)} · {candidates.length}
          </Button>}
          {!!held.length && <Button variant="secondary" onClick={() => setReview({ group, resume: true })}>
            {t(b.resume)} · {held.length}
          </Button>}
        </Row>}
      </Stack>;
    })}
    {review && <ReviewStops {...review} close={() => setReview(undefined)} />}
  </Stack>;
}
