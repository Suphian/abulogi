import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Money } from "@/components";
import { useNow, useRun } from "@/data";
import { dayOf, type StockItem } from "@/domain";
import { codFor, inventoryFor, salesCsv, salesFor } from "@/domain/merchant";
import { formatDay, useLang } from "@/i18n";
import { BarList, Button, DayInput, Dialog, Facts, Field, Grid, Ltr, Row, SearchInput, Stack, Text, TextInput } from "@/ui";
import { Icon } from "@/ui/icons";
import { downloadCsv } from "./download";
import { changeParams } from "./panels";
import { shipmentPath, useShop } from "./shop";
import { business as b } from "./strings";

export function Business({ name }: { name: string }) {
  const { t } = useLang();
  return <Row className="justify-between">
    <Text strong size="lead">{name}</Text>
    <Row gap={2}>
      {([["sales", "reports"], ["cod", "wallet"], ["inventory", "parcel"]] as const).map(([tool, icon]) =>
        <Button key={tool} variant="secondary" icon={<Icon name={icon} />} aria-haspopup="dialog"
          onClick={() => changeParams({ tool })}>{t(b[tool])}</Button>)}
    </Row>
    <Suspense fallback={null}><BusinessDialog /></Suspense>
  </Row>;
}

function BusinessDialog() {
  const { t } = useLang();
  const tool = useSearchParams().get("tool");
  if (tool !== "sales" && tool !== "cod" && tool !== "inventory") return null;
  return <Dialog open title={t(b[tool])} closeLabel={t(b.close)} onClose={() => changeParams({ tool: null })}>
    {tool === "sales" ? <Sales /> : tool === "cod" ? <Balances /> : <Inventory />}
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
      {balances[key].orders.map(o => <div key={o.id} className="ui-stock">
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
  const today = dayOf(useNow());
  const [period, setPeriod] = useState<"today" | "month" | "all" | "range">("all");
  const [from, setFrom] = useState(today.slice(0, 8) + "01");
  const [to, setTo] = useState(today);
  const invalid = period === "range" && from && to && from > to;
  const since = period === "range" ? from : period === "today" ? today : period === "month" ? today.slice(0, 7) : "";
  const report = salesFor(state, actor, since, period === "range" ? to : today);
  return <Stack className="ui-sales">
    <Text tone="muted">{t(b.note)}</Text>
    <Row gap={1} className="ui-sales-period">{(["today", "month", "all", "range"] as const).map(key =>
      <Button key={key} variant={period === key ? "primary" : "quiet"} aria-pressed={period === key}
        onClick={() => setPeriod(key)}>{t(b[key])}</Button>)}</Row>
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
        { key: "units", label: t(b.units), value: report.units },
        { key: "prepaid", label: t(b.prepaid), value: report.prepaid },
        ...(report.missingValues ? [{ key: "missing", label: t(b.missingValues), value: report.missingValues }] : []),
        { key: "prepaidTotal", label: t(b.prepaidTotal), value: <Money agorot={report.prepaidTotal} /> },
      ]} />
      <Facts items={[
        ...(["paid", "refunds", "waived", "balance"] as const).map(key =>
          ({ key, label: t(b[key]), value: <Money agorot={report[key]} /> })),
        { key: "net", label: t(b.net), value: <Money agorot={report.paid - report.refunds} /> },
      ]} />
      <Row gap={2} className="justify-between">
        <Text className="flex-1" size="small" tone="muted">{t(b.payoutNote)}</Text>
        <Button variant="quiet" href="/shop/payouts" icon={<Icon name="wallet" />}>{t(b.payouts)}</Button>
      </Row>
      {report.count > 0 && <>
        <Button variant="secondary" icon={<Icon name="download" />}
          onClick={() => downloadCsv(salesCsv(report), "AbuLogi-sales.csv")}>{t(b.download)}</Button>
        <Text strong>{t(b.daily)}</Text>
        <BarList items={report.days.map(([day, value]) => ({ label: formatDay(day, lang), value, display: value }))} />
      </>}
    </>}
  </Stack>;
}

export function Inventory() {
  const { state, actor } = useShop();
  const run = useRun();
  const { t } = useLang();
  const [editing, edit] = useState<StockItem | null>();
  const [query, search] = useState("");
  const [error, showError] = useState(false);
  const items = inventoryFor(state, actor).filter(i =>
    (i.name + " " + i.sku).toLowerCase().includes(query.trim().toLowerCase()));
  if (editing === undefined) return <Stack>
    <Text tone="muted">{t(b.reserve)}</Text>
    <Button icon={<Icon name="add" />} onClick={() => edit(null)}>{t(b.add)}</Button>
    <SearchInput label={t(b.search)} placeholder={t(b.search)} value={query} onChange={e => search(e.target.value)} />
    {!items.length && <Text tone="muted">{t(b.empty)}</Text>}
    {items.map(i => <div key={i.sku} className="ui-stock">
      <Stack gap={1}><Text strong><bdi>{i.name}</bdi></Text>
        <Text size="small"><Ltr>{i.sku}</Ltr> · {t(b.unit, { n: i.quantity })}</Text>
        {i.quantity <= i.threshold && <Text tone="warn">{t(b.low)}</Text>}
      </Stack>
      <Button variant="secondary" onClick={() => edit(i)}>{t(b.edit)}</Button>
    </div>)}
  </Stack>;
  return <form onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const result = run({ type: "saveStock", name: String(data.get("name")), sku: String(data.get("sku")),
      quantity: Number(data.get("quantity")), threshold: Number(data.get("threshold")), previous: editing?.quantity });
    showError(!result.ok);
    if (result.ok) { edit(undefined); search(""); }
  }}>
    <Stack>
      <Field label={t(b.name)}><TextInput name="name" dir="auto" defaultValue={editing?.name} required pattern=".*\S.*" maxLength={80} /></Field>
      <Field label={t(b.sku)} error={error && t(b.conflict)}><TextInput name="sku" dir="ltr" defaultValue={editing?.sku}
        readOnly={!!editing} required pattern=".*\S.*" maxLength={32} /></Field>
      {(["quantity", "threshold"] as const).map(key => <Field key={key} label={t(b[key])}>
        <TextInput type="number" inputMode="numeric" min={0} max={99999999} required name={key}
          defaultValue={editing?.[key] ?? (key === "threshold" ? 2 : undefined)} />
      </Field>)}
      <Row className="justify-end">
        <Button variant="quiet" onClick={() => { edit(undefined); showError(false); }}>{t(b.back)}</Button>
        <Button type="submit">{t(b.save)}</Button>
      </Row>
    </Stack>
  </form>;
}
