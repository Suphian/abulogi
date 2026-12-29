"use client";

import { Money, parcelLine, SimulatedNote, useParcelOptions, When } from "@/components";
import {
  dayOf, isOverdue, parcelsFor, payableParcels, payoutLineFor, payoutsFor, shopTotals, statementCsv,
  type Parcel, type Payout, type PayoutLine, type Shop,
} from "@/domain";
import { hasPayoutAccount } from "@/domain/signup";
import { errorText, formatBox } from "@/i18n";
import { Button, EmptyState, Facts, Field, GroupedList, Ltr, Notice, Row, Stack, Text, TextArea, TextInput } from "@/ui";
import { Icon } from "@/ui/icons";
import { change, download, Missing, Save, useAction, useOffice } from "./common";
import { lineAmounts, totals, value } from "./helpers";
import { batches, w } from "./strings";

function Statement({ shop }: { shop: Shop }) {
  const { t, state, actor } = useOffice();
  return <Button variant="secondary" icon={<Icon name="download" />}
    onClick={() => download("statement-" + shop.id, statementCsv(state, actor, shop.id))}>{t(w.statement)}</Button>;
}

function Amounts({ amounts }: { amounts: ReturnType<typeof totals> }) {
  const { t } = useOffice();
  return <Facts items={(["collected", "refunds", "fee", "serviceCharge", "net"] as const).map(key => ({
    key, label: t(w[key]), value: <Text strong={key === "net"}><Money agorot={amounts[key]} /></Text>,
  }))} />;
}

function Lines({ lines, batch }: { lines: { parcel: Parcel; line: PayoutLine }[]; batch?: Payout }) {
  const options = useParcelOptions();
  const { t, lang, params } = useOffice();
  const rows = lines.map(({ parcel, line }) => ({ parcel, amounts: lineAmounts(parcel, line) }));
  const chosen = rows.find(r => r.parcel.id === params.get("line"));
  const items = rows.map(({ parcel, amounts }) => ({
    ...parcelLine(parcel, { ...options, selected: chosen?.parcel === parcel, onSelect: () => change({ line: parcel.id }) }),
    key: parcel.id, title: <><Ltr>{parcel.id}</Ltr> {formatBox(parcel, lang)}</>,
    note: <>{t(w.fee)} <Money agorot={amounts.fee} /></>, endNote: null, end: <Money agorot={amounts.net} />,
  }));
  return <>
    {!!rows.length && <Amounts amounts={totals(rows.map(row => row.amounts))} />}
    <GroupedList label={t(w.parcels)} empty={<EmptyState title={t(w.noReady)} />}
      groups={items.length ? [{
        key: batch?.id ?? "ready", title: t(w.parcels), count: items.length, lines: items,
      }] : []} />
    {params.has("line") && (chosen ? <Stack>
      <Row className="justify-between"><Text strong><Ltr>{chosen.parcel.id}</Ltr></Text>
        <Button variant="quiet" onClick={() => change({ parcel: chosen.parcel.id })}>{t(w.parcel)}<Icon name="forward" /></Button>
      </Row>
      {rows.length > 1 && <Amounts amounts={chosen.amounts} />}
    </Stack> : <Missing />)}
  </>;
}

export function ShopDetails({ shop, editable }: { shop?: Shop; editable?: boolean }) {
  const { t, lang, state, actor, now, allowed, params, say } = useOffice();
  const { submit, feedback } = useAction();
  const options = useParcelOptions();
  if (!shop) return <Missing />;
  const ready = payableParcels(state, actor, shop.id);
  const lines = ready.map(parcel => ({ parcel, line: payoutLineFor(parcel) }));
  const net = lines.reduce((sum, item) => sum + item.line.netAgorot, 0);
  const summary = shopTotals(state, actor, shop.id, now);
  const overdue = params.get("status") === "overdue" || params.get("place") === "overdue";
  const due = overdue && summary?.overdueAgorot ? parcelsFor(state, actor).filter(p => p.shopId === shop.id && isOverdue(p, state.settings, now)) : [];
  return <>
    <Row className="justify-between"><Text strong>{t(shop.name)}</Text>
      <Text tone="muted">{hasPayoutAccount(shop) ? <><bdi>{say(shop.payoutAccount.bank)}</bdi> <Ltr>{shop.payoutAccount.last4}</Ltr></>
        : t(w.noBank)}</Text>
    </Row>
    {overdue && summary && <>
      <Facts items={[
        { key: "due", label: t(w.overdueAmount), value: <Money agorot={summary.overdueAgorot} /> },
        { key: "owed", label: t(w.owed), value: <Money agorot={summary.owedAgorot} /> },
        { key: "paid", label: t(w.paid), value: <Money agorot={summary.paidAgorot} /> },
      ]} />
      {due.length > 0 && <GroupedList label={t(w.overdueAmount)} groups={[{
        key: "due", title: t(w.overdueAmount), count: due.length, startsClosed: true,
        lines: due.map(p => ({
          key: p.id, ...parcelLine(p, { ...options, onSelect: () => change({ parcel: p.id }) }),
          title: <><Ltr>{p.id}</Ltr> {formatBox(p, lang)}</>,
          endNote: null, end: p.deliveredAt && <Ltr>{dayOf(new Date(p.deliveredAt))}</Ltr>,
        })),
      }]} />}
    </>}
    {overdue && ready.length > 0 && <Text strong>{t(w.ready)}</Text>}
    <Lines lines={lines} />
    {editable && allowed("preparePayout") && !!ready.length && <>
      {net <= 0 && <Text tone="muted">{t(errorText.payout_not_positive)}</Text>}
      <Button disabled={net <= 0} onClick={() => submit({
        type: "preparePayout", shopId: shop.id, parcelIds: ready.map(p => p.id),
      }, { after: next => change({ shop: null, payout: payoutsFor(next, actor).at(-1)!.id, status: "prepared", line: null }, true) })}>
        {t(w.prepare)}
      </Button>
    </>}
    {feedback}
    <Statement shop={shop} />
  </>;
}

export function PayoutDetails({ batch, editable }: { batch?: Payout; editable?: boolean }) {
  const { state, actor, t, users, shops, allowed, say } = useOffice();
  const shop = shops.find(s => s.id === batch?.shopId);
  if (!batch || !shop) return <Missing />;
  const name = (id: string) => {
    const user = users.find(u => u.id === id);
    return user ? t(user.name) : <Ltr>{id}</Ltr>;
  };
  const parcels = new Map(parcelsFor(state, actor).map(p => [p.id, p]));
  const lines = batch.lines.flatMap(line => {
    const parcel = parcels.get(line.parcelId);
    return parcel ? [{ parcel, line }] : [];
  });
  return <>
    <Row className="justify-between"><Text strong>{t(shop.name)}</Text><Text>{t(batches[batch.status])}</Text></Row>
    <Facts items={[
      { key: "by", label: t(w.preparedBy), value: name(batch.preparedBy) },
      { key: "at", label: t(w.date), value: <When at={batch.preparedAt} /> },
      ...(batch.approvedBy ? [{ key: "approved", label: t(w.approvedBy), value: name(batch.approvedBy) }] : []),
      ...(batch.reference ? [{ key: "ref", label: t(w.reference), value: <Ltr>{batch.reference}</Ltr> }] : []),
    ]} />
    {batch.rejection && (batch.rejection.note === null ? <Notice tone="warn" title={t(w.changedPayout)} />
      : <Text><bdi>{say(batch.rejection.note)}</bdi></Text>)}
    {batch.paidAt && <SimulatedNote>{t(w.simulated)} <When at={batch.paidAt} /></SimulatedNote>}
    <Lines lines={lines} batch={batch} />
    {editable ? <BatchActions batch={batch} payable={hasPayoutAccount(shop)} /> : (allowed("preparePayout") || allowed("approvePayout")) &&
      <Button href={"/office/settlements?payout=" + encodeURIComponent(batch.id)} variant="secondary">{t(w.settlements)}</Button>}
    <Statement shop={shop} />
  </>;
}

function BatchActions({ batch, payable }: { batch: Payout; payable: boolean }) {
  const { t, self, allowed, params } = useOffice();
  const { submit, feedback, pending } = useAction();
  const payoutId = batch.id;
  const prepared = batch.status === "prepared";
  const approved = batch.status === "approved";
  const own = self.id === batch.preparedBy;
  const reject = allowed("rejectPayout") && (prepared || approved);
  const rejecting = reject && params.has("reject");
  const back = () => change({ reject: null }, true);
  const after = () => change({ reject: null, status: null, review: null }, true);
  return <>
    {feedback}
    {rejecting ? <form onSubmit={event => {
      event.preventDefault();
      const note = value(new FormData(event.currentTarget), "note");
      submit({ type: "rejectPayout", payoutId, note }, { after });
    }}>
      <Stack>
        <Field label={t(w.note)}><TextArea required name="note" /></Field>
        <Save label={w.reject} />
        <Button variant="quiet" onClick={back}>{t(w.cancel)}</Button>
      </Stack>
    </form> : <>
      {prepared && own && <Text tone="muted">{t(errorText.own_payout)}</Text>}
      {prepared && !own && allowed("approvePayout") &&
        <Button onClick={() => submit({ type: "approvePayout", payoutId }, { after })}>{t(w.approve)}</Button>}
      {approved && !payable && <Text tone="muted">{t(errorText.no_bank_details)}</Text>}
      {approved && payable && allowed("confirmPayoutSent") && <form onSubmit={event => {
        event.preventDefault();
        const reference = value(new FormData(event.currentTarget), "reference");
        submit({ type: "confirmPayoutSent", payoutId, reference }, {
          confirm: { title: w.send, detail: <Row><Ltr>{reference}</Ltr><Money agorot={batch.netAgorot} /></Row> }, after,
        });
      }}>
        <Stack>
          <SimulatedNote>{t(w.simulated)}</SimulatedNote>
          <Field label={t(w.reference)}><TextInput name="reference" dir="ltr" required /></Field>
          <Save label={w.send} secondary={pending} />
        </Stack>
      </form>}
      {reject && <Button variant="secondary" onClick={() => change({ reject: "1" })}>{t(w.reject)}</Button>}
    </>}
  </>;
}
