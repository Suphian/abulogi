import { redirect, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Disclosure, Money } from "@/components";
import { useNow } from "@/data";
import { dayOf } from "@/domain";
import { codFor, salesCsv, salesFor } from "@/domain/merchant";
import { formatDay, useLang } from "@/i18n";
import { BarList, Button, DayInput, Dialog, Facts, Field, Grid, IconButton, Ltr, Row, Stack, Text } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { ResponsiveFilter } from "@/ui/responsive-filter";
import { downloadCsv } from "./download";
import { changeParams } from "./panels";
import { shipmentPath, useShop } from "./shop";
import { business as b, words } from "./strings";

export function Business({ name }: { name: string }) {
  const { t } = useLang();
  return <Row className="justify-between">
    <Text strong size="lead">{name}</Text>
    <Row gap={2}>
      {([["sales", "reports"], ["cod", "wallet"]] as const).map(([tool, icon]) =>
        <Button key={tool} variant="secondary" icon={<Icon name={icon} />} aria-haspopup="dialog"
          onClick={() => changeParams({ tool })}>{t(b[tool])}</Button>)}
    </Row>
    <BusinessDialog />
  </Row>;
}

export function BusinessDialog() {
  return <Suspense fallback={null}><ActiveTool /></Suspense>;
}

function ActiveTool() {
  const { t } = useLang();
  const tool = useSearchParams().get("tool");
  if (tool === "inventory") redirect("/shop/shipments");
  if (tool !== "sales" && tool !== "cod") return null;
  return <Dialog open title={t(b[tool])} closeLabel={t(b.close)} onClose={() => changeParams({ tool: null })}>
    {tool === "sales" ? <Sales /> : <Balances />}
  </Dialog>;
}

function Balances() {
  const { state, actor } = useShop();
  const { t } = useLang();
  const balances = codFor(state, actor);
  const groups = ["remaining", "expected", "paused"] as const;
  return <Stack>
    <Facts items={groups.map(key => ({
      key, label: t(b[key]), value: <Money agorot={balances[key].total} />,
    }))} />
    <Button href="/shop/payouts" variant="secondary">{t(b.payouts)}</Button>
    {groups.map(key => balances[key].orders.length > 0 && <Stack key={key} gap={2}>
      <Text strong>{t(b[key])}</Text>
      {balances[key].orders.map(o => <div key={o.id} className="ui-summary-row">
        <Stack gap={1}>
          <Button variant="quiet" href={shipmentPath(o.id)}><Ltr>{o.id}</Ltr></Button>
          <Text size="small" tone="muted"><Ltr>{o.invoice}</Ltr></Text>
        </Stack>
        <Money agorot={o.balanceAgorot} />
      </div>)}
    </Stack>)}
  </Stack>;
}

export function Sales() {
  const { state, actor } = useShop();
  const { t, lang } = useLang();
  const desktop = useDesktop();
  const today = dayOf(useNow());
  const periods = ["today", "month", "all", "range"] as const;
  const [period, setPeriod] = useState<typeof periods[number]>("all");
  const [from, setFrom] = useState(today.slice(0, 8) + "01");
  const [to, setTo] = useState(today);
  const invalid = period === "range" && from && to && from > to;
  const since = period === "range" ? from : period === "today" ? today : period === "month" ? today.slice(0, 7) : "";
  const report = salesFor(state, actor, since, period === "range" ? to : today);
  const net = { key: "net", label: t(words.receive), value: <Text strong><Money agorot={report.net} /></Text> };
  const breakdown = <Facts items={[
    ...(["paid", "refunds", "waived", "balance"] as const).map(key =>
      ({ key, label: t(b[key]), value: <Money agorot={report[key]} /> })),
    { key: "afterRefunds", label: t(b.net), value: <Money agorot={report.paid - report.refunds} /> },
    { key: "driver", label: t(words.driverShare), value: <Money agorot={report.driverFees} /> },
    { key: "service", label: t(words.service), value: <Money agorot={report.serviceFees} /> },
    ...(desktop ? [net] : []),
  ]} />;
  const daily = <BarList items={report.days.map(([day, value]) => ({ label: formatDay(day, lang), value, display: value }))} />;
  const download = () => downloadCsv(salesCsv(report), "AbuLogi-sales.csv");
  return <Stack className="ui-sales">
    {desktop ? <>
      <Text tone="muted">{t(b.note)}</Text>
      <Row gap={1} className="ui-sales-period">{periods.map(key =>
        <Button key={key} variant={period === key ? "primary" : "quiet"} aria-pressed={period === key}
          onClick={() => setPeriod(key)}>{t(b[key])}</Button>)}</Row>
    </> : <Row className="justify-between">
      <Text tone="muted">{t(b.note)}</Text>
      <ResponsiveFilter label={t(b.note)} value={period} onChange={setPeriod}
        options={periods.map(value => ({ value, label: t(b[value]) }))} />
    </Row>}
    {period === "range" && <Grid gap={2} min={155} className="items-start">
      <Field label={t(b.from)}><DayInput value={from} onChange={e => setFrom(e.target.value)} /></Field>
      <Field label={t(b.to)} error={invalid && t(b.invalidRange)}>
        <DayInput value={to} onChange={e => setTo(e.target.value)} />
      </Field>
    </Grid>}
    {!invalid && <>
      <div className="ui-highlight">
        {t(b.recorded)}<strong><Money agorot={report.recorded} /></strong>
      </div>
      <Facts items={[
        { key: "orders", label: t(b.delivered), value: report.count },
        { key: "prepaid", label: t(b.prepaid), value: report.prepaid },
        ...(report.missingValues ? [{ key: "missing", label: t(b.missingValues), value: report.missingValues }] : []),
        { key: "prepaidTotal", label: t(b.prepaidTotal), value: <Money agorot={report.prepaidTotal} /> },
        ...(!desktop ? [net] : []),
      ]} />
      {desktop ? breakdown : <Disclosure title={t(words.payments)}>{breakdown}</Disclosure>}
      {!desktop && report.count > 0 && <Disclosure title={t(b.daily)}>{daily}</Disclosure>}
      <Row gap={2} className="justify-between">
        {desktop && <Text className="flex-1" size="small" tone="muted">{t(b.payoutNote)}</Text>}
        <Button variant="quiet" href="/shop/payouts" icon={<Icon name="wallet" />}>{t(b.payouts)}</Button>
        {!desktop && report.count > 0 && <IconButton icon={<Icon name="download" />} label={t(b.download)} onClick={download} />}
      </Row>
      {desktop && report.count > 0 && <>
        <Button variant="secondary" icon={<Icon name="download" />} onClick={download}>{t(b.download)}</Button>
        <Text strong>{t(b.daily)}</Text>{daily}
      </>}
    </>}
  </Stack>;
}
