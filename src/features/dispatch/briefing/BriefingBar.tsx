import { useMemo, useState } from "react";
import { ContactLinks, Money } from "@/components";
import { dayOf, nextStep, type Parcel } from "@/domain";
import { briefingFor, type Briefing, type BriefingRow } from "@/domain/briefing";
import { formatDay, formatTime, formatWindow, useLang } from "@/i18n";
import { Button, Dialog, Divider, Ltr, Row, Stack, Tag, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { useParcelAction } from "../ParcelActions";
import { parcelUrl, useDispatch } from "../shared";
import { s, shortStep } from "../strings";
import { Roads } from "./Roads";
import { b, needs } from "./strings";

const views = ["scheduled", "ready", "checks", "unconfirmed", "capacity", "atRisk", "late", "roads", "cod", "returns"] as const;
type Detail = typeof views[number];
type View = Detail | "briefing";

function Summary({ data, select }: { data: Briefing; select(view: Detail): void }) {
  const { t, lang } = useLang();
  return <Stack gap={1}>
    <Text tone="muted">{t(b.active, { count: data.deliveries.length, day: formatDay(data.day, lang) })}</Text>
    {views.map(view => (
      <Button key={view} variant="quiet" full onClick={() => select(view)}>
        <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
          {t(b[view])}
          {view === "cod" ? <Money agorot={data.expectedAgorot} /> : view === "capacity" ?
            <Ltr>{data.full} / {data.capacity.length}</Ltr> : <Text strong>{data[view].length}</Text>}
        </span>
        <Icon name="forward" size="small" />
      </Button>
    ))}
  </Stack>;
}

function Capacity({ data }: { data: Briefing }) {
  const { t } = useLang();
  return <Stack gap={2}>
    <Text tone="muted">{t(b.booked)}</Text>
    {data.capacity.map(driver => <Row key={driver.key} className="justify-between">
      <Button variant="quiet" href={"/dispatch?driver=" + encodeURIComponent(driver.key)}>{t(driver.name)}</Button>
      <Text tone={driver.limit !== null && driver.load >= driver.limit ? "warn" : "ink"}>
        <Ltr>{driver.load}{driver.limit !== null && <> / {driver.limit}</>}</Ltr>
      </Text>
    </Row>)}
    <Divider />
    <Row className="justify-between">
      <Text tone="muted">{t(s.planned)}</Text>
      <Button variant="secondary" href="/dispatch?panel=areas">{t(s.areas)}</Button>
    </Row>
    {data.areas.map(({ area, planned }) => <Row key={area.id} className="justify-between">
      <Text>{t(area.name)}</Text>
      <Text>{planned}</Text>
    </Row>)}
  </Stack>;
}

function Risk({ risk, day }: { risk: NonNullable<BriefingRow["risk"]>; day: string }) {
  const { t, lang } = useLang();
  const time = formatTime(risk.eta, lang);
  const arrival = dayOf(new Date(risk.eta)) === day ? time : [formatDay(risk.eta, lang), time].join(" ");
  return <>
    <Text tone="warn">{t(b.time, { time: arrival, minutes: risk.miss })}</Text>
    {risk.delay > 0 && <Text tone="muted">{t(b.delay, { minutes: risk.delay })}</Text>}
  </>;
}

type Actions = ReturnType<typeof useParcelAction>["open"];

function DetailRows({ view, data, open, roads }: {
  view: Exclude<Detail, "capacity" | "roads">; data: Briefing; open: Actions; roads(): void;
}) {
  const { t, lang } = useLang();
  const parcels = view === "late" || view === "returns" ? data[view] : data[view].map(row => row.parcel);
  const rows = new Map(data.deliveries.map(row => [row.parcel.id, row]));
  return <Stack>
    {view === "atRisk" && <Text tone="muted" size="small">{t(b.estimates)}</Text>}
    {view === "cod" && <Text strong><Money agorot={data.expectedAgorot} /></Text>}
    {!parcels.length && <Text tone="muted">{t(b.done)}</Text>}
    {parcels.map((p, i) => {
      const row = rows.get(p.id);
      const first = row?.checks[0];
      const action = first === "driver" ? "assignParcels"
        : view === "atRisk" || first === "window" || first === "newDay" ? "changeWindow" : null;
      return <Stack key={p.id} gap={1}>
        {i > 0 && <Divider />}
        <Row className="justify-between" gap={1}>
          <Button variant="quiet" href={parcelUrl(p.id)}>
            <Ltr>{p.id}</Ltr> · {t(p.buyer.locality)} <Icon name="forward" size="small" />
          </Button>
          {view === "cod" ? <Money agorot={p.amountDueAgorot} />
            : view === "returns" ? <Text>{t(shortStep[nextStep(p)])}</Text>
            : <Text tone="muted">{p.window ? formatWindow(p.window, lang) : t(b.window)}</Text>}
        </Row>
        {row?.risk && <Risk risk={row.risk} day={data.day} />}
        {row && view !== "cod" && view !== "ready" && <Row gap={1}>
          {row.checks.map(key => <Tag key={key} tone="warn">{t(needs[key])}</Tag>)}
          {first === "access" && <Button variant="secondary" onClick={roads}>{t(b.roads)}</Button>}
          {row.canAct && action && <Button variant="secondary" onClick={() => open(p, action)}>
            {t(action === "assignParcels" ? s.assign : s.change)}
          </Button>}
          {row.canAct && row.checks.includes("reply") && !row.checks.includes("phone") && (p.buyer.phone
            ? <Button variant="quiet" href={"tel:" + p.buyer.phone}>{t(b.call)}</Button>
            : <ContactLinks contact={p.buyer} />)}
        </Row>}
      </Stack>;
    })}
  </Stack>;
}

function BriefingDialog({ data, view, select, close }: {
  data: Briefing; view: View; select(view: View): void; close(): void;
}) {
  const { t, allowed } = useDispatch();
  const { open, dialog } = useParcelAction();
  const plan = allowed("applyPlan") && ["atRisk", "late", "capacity", "roads", "checks"].includes(view);
  return <>
    <Dialog open title={t(b[view])} onClose={close} closeLabel={t(s.close)}
      footer={view !== "briefing" ? <Row gap={1} className="w-full justify-between">
        <Button variant="quiet" icon={<Icon name="back" />} onClick={() => select("briefing")}>{t(b.short)}</Button>
        {plan && <Button variant="secondary" href="/dispatch?panel=plan" onClick={close}>{t(b.plan)}</Button>}
      </Row> : null}>
      {view === "briefing" ? <Summary data={data} select={select} />
        : view === "capacity" ? <Capacity data={data} />
        : view === "roads" ? <Roads data={data} change={(p: Parcel) => open(p, "changeWindow")} />
        : <DetailRows data={data} view={view} open={open} roads={() => select("roads")} />}
    </Dialog>
    {dialog}
  </>;
}

export function BriefingBar({ compact }: { compact?: boolean }) {
  const { t, state, actor, now } = useDispatch();
  const data = useMemo(() => briefingFor(state, actor, now), [state, actor, now]);
  const [view, setView] = useState<View>();
  if (!data) return null;
  if (compact) return <>
    <Button variant="quiet" aria-label={t(b.briefing)} icon={<Icon name="calendar" />} onClick={() => setView("briefing")}>
      {data.atRisk.length > 0 && <Text tone="warn">{data.atRisk.length}</Text>}
    </Button>
    {view && <BriefingDialog data={data} view={view} select={setView} close={() => setView(undefined)} />}
  </>;
  return <Row gap={1} className="w-full">
    <Button variant="quiet" aria-label={t(b.briefing)} icon={<Icon name="calendar" />} onClick={() => setView("briefing")}>
      <span className="hidden lg:inline">{t(b.briefing)}</span><span className="lg:hidden">{t(b.short)}</span>
    </Button>
    <div className="hidden lg:flex">
      <Button variant="quiet" onClick={() => setView("checks")}>
        {t(b.readiness)} <Ltr>{data.ready.length} / {data.deliveries.length}</Ltr>
      </Button>
    </div>
    <Button variant="quiet" onClick={() => setView("atRisk")}>
      {t(b.atRisk)} <Text strong tone={data.atRisk.length ? "warn" : "muted"}>{data.atRisk.length}</Text>
    </Button>
    <Button variant="quiet" aria-label={[t(b.roads), data.roads.length].join(" ")} onClick={() => setView("roads")}>
      <span className="hidden lg:inline">{t(b.roads)}</span><span className="lg:hidden">{t(b.roadsShort)}</span>
      <Text strong tone={data.roads.length ? "warn" : "muted"}>{data.roads.length}</Text>
    </Button>
    {view && <BriefingDialog data={data} view={view} select={setView} close={() => setView(undefined)} />}
  </Row>;
}
