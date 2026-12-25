"use client";

import { useState } from "react";
import {
  BalanceLine, HolderText, Money, MoneyTimeline, NextStepText, ParcelTrack, When, WindowText,
} from "@/components";
import { balanceOf, parseShekels, parcelFor, trackFor, type Parcel } from "@/domain";
import { entryStage, errorText, ledgerKind, parcelStatus, paymentMethod } from "@/i18n";
import {
  Button, Divider, Facts, Field, Ltr, MoneyInput, Row, Section, Select, Stack, Text, TextArea, TextInput,
} from "@/ui";
import { change, Missing, Save, useAction, useOffice } from "./common";
import { amountInput, value } from "./helpers";
import { w } from "./strings";

export function ParcelDetails({ id, payments = false }: { id: string; payments?: boolean }) {
  const { state, actor, shops, t } = useOffice();
  const parcel = parcelFor(state, actor, id);
  if (!parcel) return <Missing />;
  const shop = shops.find(s => s.id === parcel.shopId);
  return <>
    <Row className="justify-between">
      <Text strong><Ltr>{parcel.id}</Ltr></Text>
      <Text tone="muted">{t(parcelStatus[parcel.status])}</Text>
    </Row>
    <Text><bdi>{parcel.contents}</bdi></Text>
    <Facts items={[
      { key: "shop", label: t(w.shop), value: shop && t(shop.name) },
      { key: "invoice", label: t(w.invoice), value: <Ltr>{parcel.invoiceNumber}</Ltr> },
      { key: "place", label: t(w.location), value: t(parcel.buyer.locality) },
      { key: "with", label: t(w.with), value: <HolderText parcel={parcel} /> },
      { key: "next", label: t(w.next), value: <NextStepText parcel={parcel} /> },
      { key: "window", label: t(w.window), value: <WindowText window={parcel.window} /> },
    ]} />
    {payments && <PaymentActions parcel={parcel} />}
    {parcel.entries.length > 0 && <Section title={t(w.receipt)}>
      {parcel.entries.map(entry => <Stack gap={1} key={entry.id}>
        <Row className="justify-between">
          <Ltr>{entry.number}</Ltr><Money agorot={entry.amountAgorot} />
        </Row>
        <Text tone="muted">{[t(ledgerKind[entry.kind]), t(paymentMethod[entry.method]), t(entryStage[entry.stage])].join(t(w.separator))}</Text>
        <Text tone="muted"><When at={entry.at} /></Text>
        {payments && <Row>
          {entry.remittanceId && <Button variant="secondary" onClick={() => change({ handover: entry.remittanceId!, parcel: null, action: null })}>{t(w.handover)}</Button>}
          {entry.payoutId && <Button variant="secondary" onClick={() => change({ payout: entry.payoutId!, parcel: null, action: null })}>{t(w.payout)}</Button>}
        </Row>}
      </Stack>)}
    </Section>}
    <Divider />
    <MoneyTimeline parcel={parcel} />
    <ParcelTrack events={trackFor(state, actor, parcel.id)} parcelStatus={parcel.status} />
  </>;
}

function PaymentActions({ parcel }: { parcel: Parcel }) {
  const { allowed, t, params } = useOffice();
  const { balanceAgorot, paidAgorot, refundedAgorot } = balanceOf(parcel);
  if (parcel.status !== "delivered" || !allowed("issueRefund")) return null;
  const action = params.get("action");
  const actions = (["record", "waive", "refund"] as const).filter(key => {
    if (key === "refund") return paidAgorot > refundedAgorot;
    return balanceAgorot > 0 && allowed(key === "record" ? "recordPayment" : "waiveBalance");
  });
  const selected = actions.find(key => key === action);
  if (selected) return <PaymentForm key={selected} mode={selected} parcel={parcel} />;
  if (!actions.length) return null;
  return <>
    <BalanceLine parcel={parcel} />
    <Row>{actions.map(key => <Button key={key} variant={key === "record" ? "primary" : "secondary"}
      onClick={() => change({ action: key })}>{t(w[key])}</Button>)}</Row>
  </>;
}

function PaymentForm({ mode, parcel }: { mode: "record" | "refund" | "waive"; parcel: Parcel }) {
  const { t } = useOffice();
  const { submit, setError, feedback, pending } = useAction();
  const { balanceAgorot, paidAgorot, refundedAgorot } = balanceOf(parcel);
  const refund = mode === "refund";
  const [amount, setAmount] = useState(amountInput(refund ? paidAgorot - refundedAgorot : balanceAgorot));
  const close = () => change({ action: null }, true);
  const amountAgorot = parseShekels(amount);
  return <form onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parcelId = parcel.id;
    const reason = value(data, "reason");
    const number = value(data, "number");
    const method = value(data, "method") === "cash" ? "cash" : "electronic";
    const confirm = { title: w[mode], detail: <Row><Ltr>{parcelId}</Ltr>
      <Money agorot={mode === "waive" ? balanceAgorot : amountAgorot ?? 0} /></Row> };
    if (mode === "waive") return submit({ type: "waiveBalance", parcelId, reason }, { confirm, after: close });
    if (!amountAgorot) return setError(errorText.bad_amount);
    if (refund) submit({ type: "issueRefund", parcelId, amountAgorot, method, number, reason }, { confirm, after: close });
    else submit({ type: "recordPayment", parcelId, receipt: { method, amountAgorot, number, paper: false } }, { confirm, after: close });
  }}>
    <Stack>
      <BalanceLine parcel={parcel} />
      {mode !== "waive" && <>
        <Field label={t(w.amount)}><MoneyInput required value={amount} onChange={e => setAmount(e.currentTarget.value)} /></Field>
        <Field label={t(w.how)}>
          <Select name="method" options={Object.entries(paymentMethod).map(([value, text]) => ({ value, label: t(text) }))} />
        </Field>
        <Field label={t(refund ? w.refundNumber : w.receiptNumber)}><TextInput required dir="ltr" name="number" /></Field>
      </>}
      {mode !== "record" && <Field label={t(w.reason)}><TextArea required name="reason" /></Field>}
      {refund && amountAgorot !== null && <Row className="justify-between">
        <Text tone="muted">{t(w.refundEffect)}</Text><Money agorot={amountAgorot} />
      </Row>}
      {feedback}
      <Save label={w[mode]} secondary={pending} />
      <Button variant="quiet" onClick={close}>{t(w.cancel)}</Button>
    </Stack>
  </form>;
}
