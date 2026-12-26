import { useState } from "react";
import { Money } from "@/components";
import { useNow, useRun } from "@/data";
import { dayOf, type StockItem } from "@/domain";
import { inventoryFor, salesFor } from "@/domain/merchant";
import { formatDay, useLang } from "@/i18n";
import { BarList, Button, Dialog, Facts, Field, Ltr, Row, SearchInput, Stack, Text, TextInput } from "@/ui";
import { Icon } from "@/ui/icons";
import { useShop } from "./shop";
import { business as b } from "./strings";

export function Business({ name }: { name: string }) {
  const { t } = useLang();
  const [tool, setTool] = useState<"sales" | "inventory">();
  return <Row className="justify-between">
    <Text strong size="lead">{name}</Text>
    <Row gap={2}>
      <Button variant="secondary" icon={<Icon name="reports" />} onClick={() => setTool("sales")}>{t(b.sales)}</Button>
      <Button variant="secondary" icon={<Icon name="parcel" />} onClick={() => setTool("inventory")}>{t(b.inventory)}</Button>
    </Row>
    {tool && <Dialog open title={t(b[tool])} closeLabel={t(b.close)} onClose={() => setTool(undefined)}>
      {tool === "sales" ? <Sales /> : <Inventory />}
    </Dialog>}
  </Row>;
}

function Sales() {
  const { state, actor } = useShop();
  const { t, lang } = useLang();
  const today = dayOf(useNow());
  const [period, setPeriod] = useState<"today" | "month" | "all">("all");
  const report = salesFor(state, actor, period === "today" ? today : period === "month" ? today.slice(0, 7) : "");
  return <Stack>
    <Row gap={1}>{(["today", "month", "all"] as const).map(key =>
      <Button key={key} variant={period === key ? "primary" : "quiet"} aria-pressed={period === key}
        onClick={() => setPeriod(key)}>{t(b[key])}</Button>)}</Row>
    <div className="ui-highlight">
      {t(b.net)}<strong><Money agorot={report.paid - report.refunds} /></strong>
    </div>
    <Facts items={[
      { key: "orders", label: t(b.delivered), value: report.count },
      { key: "prepaid", label: t(b.prepaid), value: report.prepaid },
      ...(["paid", "refunds", "balance"] as const).map(key =>
        ({ key, label: t(b[key]), value: <Money agorot={report[key]} /> })),
    ]} />
    <Text size="small" tone="muted">{t(b.note)}</Text>
    {!!report.count && <><Text strong>{t(b.daily)}</Text>
      <BarList items={report.days.map(([day, value]) => ({ label: formatDay(day, lang), value, display: value }))} /></>}
  </Stack>;
}

function Inventory() {
  const { state, actor } = useShop();
  const run = useRun();
  const { t } = useLang();
  const [editing, edit] = useState<StockItem | null>();
  const [query, search] = useState("");
  const [error, showError] = useState(false);
  const items = inventoryFor(state, actor).filter(i =>
    (i.name + " " + i.sku).toLowerCase().includes(query.trim().toLowerCase()));
  if (editing === undefined) return <Stack>
    <Text tone="muted">{t(b.manual)}</Text>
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
