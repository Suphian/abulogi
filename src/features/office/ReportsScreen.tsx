"use client";

import { Money } from "@/components";
import { dayOf, ownerReport, type FailureReason } from "@/domain";
import { failureReason, formatDay } from "@/i18n";
import { BarList, Button, Chips, DataTable, Divider, EmptyState, Ltr, Progress, Row, Section, Stack, Text, Workspace } from "@/ui";
import { Icon } from "@/ui/icons";
import { change, Disclosure, download, Missing, Office, useOffice } from "./common";
import { csv, startDay } from "./helpers";
import { w } from "./strings";

export function ReportsScreen() {
  return <Office roles={["owner"]}><Reports /></Office>;
}

function Reports() {
  const { t, lang, state, actor, params, now } = useOffice();
  const range = params.get("days") ?? "7";
  const to = dayOf(now);
  const from = startDay(to, ["1", "7", "30"].includes(range) ? Number(range) : 7);
  const report = ownerReport(state, actor, from, to);
  if (!report) return <Workspace title={t(w.reports)}><Missing /></Workspace>;
  const { volume, delivered, returned, failedAttempts, onTimeRate, medianHoursToDeliver, reasons, byArea } = report;
  const { ratings, averageRating, complaints, supportRequests } = report;
  const active = !!(volume || delivered || returned || failedAttempts || byArea.some(a => a.load)
    || ratings || complaints || supportRequests);
  const measures = {
    volume, delivered,
    onTime: onTimeRate === null ? t(w.unknown) : Math.round(onTimeRate * 100) + "%",
    typical: medianHoursToDeliver === null ? t(w.unknown) : t(w.hoursCount, { n: +medianHoursToDeliver.toFixed(1) }),
    failed: failedAttempts, returned,
    averageRating: averageRating === null ? t(w.unknown) : averageRating.toFixed(1),
    ratings, complaints, supportRequests,
  };
  const operations = ["onTime", "typical", "volume", "delivered", "returned"] as const;
  const service = ["averageRating", "ratings", "supportRequests", "complaints"] as const;
  const failures = reasons.map(({ reason, count }) => ({
    label: t(failureReason[reason as FailureReason] ?? failureReason.other), value: count, display: count,
  }));
  function exportReport() {
    download("report-" + from + "-" + to, csv([
      [t(w.from), from, t(w.to), to],
      ...(Object.keys(measures) as (keyof typeof measures)[]).map(key => [t(w[key]), measures[key]]),
      ...failures.map(item => [item.label, item.value]),
      [w.area, w.load, w.dailyTotal, w.delivered, w.revenue, w.cost, w.profit].map(text => t(text)),
      ...byArea.map(a => [t(a.area.name), a.load, a.capacity, a.delivered, a.revenueAgorot / 100, a.costAgorot / 100, a.profitAgorot / 100]),
    ]));
  }
  return <Workspace title={t(w.reports)}
    actions={<Button variant="secondary" icon={<Icon name="download" />} onClick={exportReport}>{t(w.csv)}</Button>}
    bar={<><Chips value={range} label={t(w.date)} onChange={days => change({ days })}
      options={[{ value: "1", label: t(w.today) }, { value: "7", label: t(w.lastWeek) }, { value: "30", label: t(w.lastMonth) }]} />
      <Text tone="muted" className="ms-auto">{from === to ? formatDay(to, lang) : [formatDay(from, lang), formatDay(to, lang)].join(t(w.separator))}</Text></>}>
    {!active && <EmptyState title={t(w.noActivity)} />}
    <Stack gap={6} className="p-4 lg:p-6">
      {active && <div className="grid gap-6 lg:grid-cols-2 lg:gap-12">
        <Section title={t(w.operations)}>
          <Stack gap={2}>{operations.map(key => <Row key={key} className="justify-between">
            <Text tone="muted">{t(w[key])}</Text><Text strong>{measures[key]}</Text>
          </Row>)}</Stack>
        </Section>
        <Section title={<>{t(w.failed)} {failedAttempts > 0 && <Text tone="muted">{failedAttempts}</Text>}</>}>
          {failures.length ? <BarList items={[...failures].sort((a, b) => b.value - a.value)} /> : <Text tone="muted">{t(w.noFailures)}</Text>}
        </Section>
      </div>}
      <div key={range}>
        <Divider />
        <Disclosure title={t(w.customerService)} open={!!(ratings || complaints || supportRequests)}>
          <Stack gap={2}>{service.map(key => <Row key={key} className="justify-between">
            <Text tone="muted">{t(w[key])}</Text><Text strong>{measures[key]}</Text>
          </Row>)}</Stack>
        </Disclosure>
        <Divider />
        <Disclosure title={t(w.capacity)} open={byArea.some(a => a.load > a.capacity)}>
          <Stack gap={2}>
            {byArea.map(a => <Progress key={a.area.id} label={t(a.area.name)} start={t(a.area.name)}
              value={a.capacity ? a.load / a.capacity : 0}
              end={<Text tone={a.load > a.capacity ? "bad" : "ink"}><Ltr>{[a.load, a.capacity].join(" / ")}</Ltr></Text>} />)}
          </Stack>
        </Disclosure>
        <Divider />
        <Disclosure title={t(w.profitByRoute)} open={byArea.some(a => a.profitAgorot < 0)}>
          <DataTable rows={byArea} label={t(w.profitByRoute)} rowKey={a => a.area.id}
            empty={<EmptyState title={t(w.noAreas)} />}
            columns={[
              { key: "area", header: t(w.area), cell: a => t(a.area.name) },
              { key: "count", header: t(w.delivered), cell: a => a.delivered, align: "end" },
              { key: "revenue", header: t(w.revenue), cell: a => <Money agorot={a.revenueAgorot} />, align: "end" },
              { key: "cost", header: t(w.cost), cell: a => <Money agorot={a.costAgorot} />, align: "end" },
              { key: "profit", header: t(w.profit), cell: a => <Text strong tone={a.profitAgorot < 0 ? "bad" : "ink"}><Money agorot={a.profitAgorot} /></Text>, align: "end" },
            ]} />
        </Disclosure>
      </div>
    </Stack>
  </Workspace>;
}
