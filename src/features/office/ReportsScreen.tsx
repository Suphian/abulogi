"use client";

import { Money } from "@/components";
import { dayOf, ownerReport, type FailureReason } from "@/domain";
import { failureReason, formatDay } from "@/i18n";
import { BarList, Button, Chips, DataTable, EmptyState, Ltr, Progress, Row, Section, Stack, Text, Workspace } from "@/ui";
import { Icon } from "@/ui/icons";
import { change, download, Missing, Office, useOffice } from "./common";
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
  const active = !!(volume || delivered || returned || failedAttempts || byArea.some(a => a.load));
  const measures = [
    { key: "volume", label: t(w.volume), value: volume },
    { key: "delivered", label: t(w.delivered), value: delivered },
    { key: "onTime", label: t(w.onTime), value: onTimeRate === null ? t(w.unknown) : Math.round(onTimeRate * 100) + "%" },
    { key: "typical", label: t(w.typical), value: medianHoursToDeliver === null ? t(w.unknown) : t(w.hoursCount, { n: +medianHoursToDeliver.toFixed(1) }) },
    { key: "failed", label: t(w.failed), value: failedAttempts },
    { key: "returned", label: t(w.returned), value: returned },
  ];
  const failures = reasons.map(({ reason, count }) => ({
    label: t(failureReason[reason as FailureReason] ?? failureReason.other), value: count, display: count,
  }));
  function exportReport() {
    download("report-" + from + "-" + to, csv([
      [t(w.from), from, t(w.to), to],
      ...measures.map(item => [item.label, item.value]),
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
      <div className="grid gap-6 lg:grid-cols-2 lg:gap-12">
        <Section title={t(w.operations)}>
          <Stack gap={2}>{measures.map(item => <Row key={item.key} className="justify-between">
            <Text tone="muted">{item.label}</Text><Text strong>{item.value}</Text>
          </Row>)}</Stack>
        </Section>
        <Section title={t(w.failed)}>
          {failures.length ? <BarList items={failures} /> : <Text tone="muted">{t(w.noFailures)}</Text>}
        </Section>
      </div>
      <Section title={t(w.capacity)}>
        <Stack gap={2}>
          {byArea.map(a => <Progress key={a.area.id} label={t(a.area.name)} start={t(a.area.name)}
            value={a.capacity ? a.load / a.capacity : 0}
            end={<Text tone={a.load > a.capacity ? "bad" : "ink"}><Ltr>{[a.load, a.capacity].join(" / ")}</Ltr></Text>} />)}
        </Stack>
      </Section>
      <Section title={t(w.profitByRoute)}>
        <DataTable rows={byArea} label={t(w.profitByRoute)} rowKey={a => a.area.id}
          empty={<EmptyState title={t(w.noAreas)} />}
          columns={[
            { key: "area", header: t(w.area), cell: a => t(a.area.name) },
            { key: "count", header: t(w.delivered), cell: a => a.delivered, align: "end" },
            { key: "revenue", header: t(w.revenue), cell: a => <Money agorot={a.revenueAgorot} />, align: "end" },
            { key: "cost", header: t(w.cost), cell: a => <Money agorot={a.costAgorot} />, align: "end" },
            { key: "profit", header: t(w.profit), cell: a => <Text strong tone={a.profitAgorot < 0 ? "bad" : "ink"}><Money agorot={a.profitAgorot} /></Text>, align: "end" },
          ]} />
      </Section>
    </Stack>
  </Workspace>;
}
