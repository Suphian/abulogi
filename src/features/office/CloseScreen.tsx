"use client";

import { useState } from "react";
import { Money, parcelLine, SimulatedNote, useParcelOptions } from "@/components";
import { parcelsFor, parseShekels, remittancesFor, type Parcel } from "@/domain";
import { canSettleFees } from "@/domain/money";
import { errorText } from "@/i18n";
import { Button, EmptyState, Field, GroupedList, Ltr, MoneyInput, Row, Stack, Text, TextInput, type LineGroup } from "@/ui";
import { ResponsiveFilter } from "@/ui/responsive-filter";
import { change, Office, Save, useAction, useOffice } from "./common";
import { value } from "./helpers";
import { HandoverDetails, useHandoverLine } from "./Handover";
import { OfficeWorkspace as Workspace } from "./OfficeWorkspace";
import { ParcelDetails } from "./ParcelDetails";
import { w } from "./strings";

export function CloseScreen() {
  return <Office roles={["owner", "finance"]}><DailyClose /></Office>;
}

function DailyClose() {
  const { state, actor, params, allowed, t, panel } = useOffice();
  const makeLine = useHandoverLine();
  const filter = params.get("status") || "open";
  const id = params.get("handover");
  const parcel = params.get("parcel");
  const handovers = remittancesFor(state, actor);
  const selected = handovers.find(r => r.id === id);
  const side = parcel !== null ? panel(parcel, t(w.parcel), <ParcelDetails id={parcel} />, () => change({ parcel: null }, true))
    : id !== null ? panel(id, t(w.handover), <HandoverDetails item={selected} editable />, () => change({ handover: null }, true))
    : undefined;
  if (params.has("new") && allowed("recordCarrierTransfer")) return <Transfer />;
  const groups: LineGroup[] = (["short", "submitted", "matched"] as const).flatMap(status => {
    if (filter !== status && !(filter === "open" && status !== "matched")) return [];
    const lines = handovers.filter(item => item.status === status).reverse().map(item => makeLine(item, () => change({ handover: item.id, parcel: null })));
    return lines.length ? [{ key: status, title: t(status === "submitted" ? w.waiting : status === "short" ? w.shortages : w.matched),
      lines, count: lines.length }] : [];
  });
  if (filter === "open") {
    const lines = handovers.filter(r => canSettleFees(r, handovers))
      .map(r => makeLine(r, () => change({ handover: r.id, parcel: null }), "driverOwedAgorot"));
    if (lines.length) groups.push({ key: "owed", title: t(w.feesDue), lines, count: lines.length });
  }
  return <Workspace title={t(w.closeDay)} side={side}
    actions={allowed("recordCarrierTransfer") && <Button variant={side ? "secondary" : "primary"}
      aria-label={t(w.transfer)} onClick={() => change({ new: "1", handover: null, parcel: null })}>
      <span className="hidden min-[390px]:inline">{t(w.transfer)}</span>
      <span className="min-[390px]:hidden">{t(w.carrierTransfer)}</span>
    </Button>}
    bar={<ResponsiveFilter label={t(w.status)} value={filter} onChange={status => change({ status, handover: null, parcel: null })}
      options={[{ value: "open", label: t(w.pending) }, { value: "short", label: t(w.shortages) },
        { value: "submitted", label: t(w.waiting) }, { value: "matched", label: t(w.matched) }]} />}>
    <GroupedList label={t(w.closeDay)} groups={groups}
      empty={<EmptyState title={t(filter === "matched" ? w.none : w.noHandovers)} />} />
  </Workspace>;
}

function carrierEntries(p: Parcel) {
  return p.entries.filter(e => e.stage === "held" && e.by === "carrier");
}

function Transfer() {
  const { t, state, actor } = useOffice();
  const options = useParcelOptions();
  const { submit, feedback, setError, pending } = useAction();
  const [ids, setIds] = useState<string[]>([]);
  const parcels = parcelsFor(state, actor).filter(p => p.assignee?.kind === "carrier" && carrierEntries(p).length);
  const selected = parcels.filter(p => ids.includes(p.id));
  const expected = selected.flatMap(carrierEntries).reduce((sum, e) => sum + e.amountAgorot, 0);
  const lines = parcels.map(p => {
    const entries = carrierEntries(p);
    const checked = ids.includes(p.id);
    const toggle = () => setIds(checked ? ids.filter(id => id !== p.id) : [...ids, p.id]);
    return {
      key: p.id, ...parcelLine(p, { ...options, onSelect: toggle, selected: checked, check: { label: p.id, checked, onChange: toggle } }),
      note: <Ltr>{entries.map(e => e.number).join(t(w.separator))}</Ltr>,
      end: <Money agorot={entries.reduce((sum, e) => sum + e.amountAgorot, 0)} />, endNote: null,
    };
  });
  return <Workspace title={t(w.transfer)} width="reading" back={{ href: "/office/close", label: t(w.back) }}>
    {lines.length === 0 ? <EmptyState title={t(w.noCarrier)} /> :
      <form onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const receivedAgorot = parseShekels(value(data, "amount"));
        if (receivedAgorot === null) return setError(errorText.bad_amount);
        const reference = value(data, "reference");
        submit({ type: "recordCarrierTransfer", receivedAgorot, parcelIds: selected.map(p => p.id), reference }, {
          confirm: { title: w.saveTransfer, detail: <Row><Ltr>{reference}</Ltr><Money agorot={receivedAgorot} /></Row> },
          after: next => change({ new: null, status: "submitted", handover: remittancesFor(next, actor).at(-1)!.id }, true),
        });
      }}>
        <Stack>
          <SimulatedNote>{t(w.simulated)}</SimulatedNote>
          <GroupedList label={t(w.receipt)} groups={[{ key: "carrier", title: t(state.settings.carrierName), count: lines.length, lines }]} />
          <Row className="justify-between"><Text>{t(w.expected)}</Text><Money agorot={expected} /></Row>
          <Field label={t(w.received)}><MoneyInput required name="amount" /></Field>
          <Field label={t(w.reference)}><TextInput required name="reference" dir="ltr" /></Field>
          {!selected.length && <Text tone="muted">{t(w.pickReceipts)}</Text>}
          {feedback}
          <Save label={w.saveTransfer} disabled={!selected.length} secondary={pending} />
        </Stack>
      </form>}
  </Workspace>;
}
