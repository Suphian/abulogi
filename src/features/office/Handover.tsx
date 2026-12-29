"use client";

import { Money, parcelLine, SimulatedNote, useParcelOptions, When } from "@/components";
import { driversFor, parcelsFor, remittancesFor, type Remittance } from "@/domain";
import { canSettleFees } from "@/domain/money";
import { paymentMethod } from "@/i18n";
import { Button, Facts, Field, GroupedList, Ltr, Row, Stack, StateIcon, Text, TextArea, type LineProps } from "@/ui";
import { Icon } from "@/ui/icons";
import { change, Missing, Save, useAction, useOffice } from "./common";
import { value } from "./helpers";
import { w } from "./strings";

function useSource() {
  const { state, actor, t, users } = useOffice();
  const people = [...driversFor(state, actor), ...users];
  return (source: Remittance["source"]) => {
    if (source.kind === "carrier") return t(state.settings.carrierName);
    const driver = people.find(d => d.id === source.userId);
    return driver ? t(driver.name) : source.userId;
  };
}

export function useHandoverLine() {
  const { t, params } = useOffice();
  const source = useSource();
  return (item: Remittance, onSelect: () => void, place?: "shortAgorot" | "waitingForMatchAgorot" | "driverOwedAgorot"): LineProps & { key: string } => {
    const short = item.status === "short";
    const difference = item.expectedAgorot - item.receivedAgorot;
    const amount = place === "shortAgorot" ? difference :
      place === "driverOwedAgorot" ? item.driverOwedAgorot ?? 0 :
      place === "waitingForMatchAgorot" ? (short ? item.receivedAgorot : item.expectedAgorot) + (item.keptAgorot ?? 0) : item.receivedAgorot;
    return {
      key: item.id, icon: <StateIcon shape={short ? "stopped" : item.status === "matched" ? "done" : "empty"} />,
      title: source(item.source), note: item.method === "electronic" ? t(paymentMethod.electronic) : item.reference ? <Ltr>{item.reference}</Ltr> : <When at={item.createdAt} />,
      endNote: short ? <Text tone="bad">{t(difference > 0 ? w.shortage : w.extra)}
        {place !== "shortAgorot" && <> <Money agorot={Math.abs(difference)} /></>}</Text> :
        item.reference && <Ltr>{item.day}</Ltr>,
      meta: !place && amount !== item.expectedAgorot ? [{ key: "expected", value: <>{t(w.expected)} <Money agorot={item.expectedAgorot} /></>, width: 148 }] : [],
      end: <Money agorot={amount} />, onSelect, selected: params.get("handover") === item.id,
    };
  };
}

export function HandoverDetails({ item, editable }: { item?: Remittance; editable?: boolean }) {
  const { t, state, actor, allowed, say } = useOffice();
  const { submit, feedback, pending, done } = useAction();
  const options = useParcelOptions();
  const source = useSource();
  if (!item) return <Missing />;
  const difference = item.expectedAgorot - item.receivedAgorot;
  const remittanceId = item.id;
  const carrier = item.source.kind === "carrier";
  const markPaid = carrier ? w.markCarrierPaid : w.markPaid;
  const owed = carrier ? w.owedCarrier : w.owedDriver;
  const paid = carrier ? w.paidCarrier : w.paidDriver;
  const ready = canSettleFees(item, remittancesFor(state, actor));
  const lines = parcelsFor(state, actor).flatMap(p => p.entries.filter(e => item.entryIds.includes(e.id)).map(e => ({
    ...parcelLine(p, { ...options, onSelect: () => change({ parcel: p.id }) }), key: e.id,
    title: <><Ltr>{p.id}</Ltr> <Ltr>{e.number}</Ltr></>, note: t(paymentMethod[e.method]),
    end: <Money agorot={e.amountAgorot} />, endNote: null,
  })));
  return <>
    <Row className="justify-between"><Text strong>{source(item.source)}{item.method && <> · {t(paymentMethod[item.method])}</>}</Text><When at={item.createdAt} /></Row>
    {item.reference && <SimulatedNote>{t(w.simulated)} <Ltr>{item.reference}</Ltr></SimulatedNote>}
    <Facts items={[
      ...(carrier && !item.entryIds.length ? [{ key: "return", label: t(w.returnFee),
        value: <Ltr>{item.parcelIds[0]}</Ltr> }] : []),
      ...(item.keptAgorot ? [{ key: "kept", label: t(w.kept), value: <Money agorot={item.keptAgorot} /> }] : []),
      ...(item.driverOwedAgorot ? [{ key: "owed", label: t(item.driverPaid ? paid : owed),
        value: <Money agorot={item.driverOwedAgorot} /> }] : []),
      { key: "expected", label: t(w.expected), value: <Money agorot={item.expectedAgorot} /> },
      { key: "received", label: t(w.received), value: <Money agorot={item.receivedAgorot} /> },
      ...(difference ? [{ key: "difference", label: t(difference > 0 ? w.shortage : w.extra),
        value: <Text tone={item.status === "matched" ? "muted" : "bad"}><Money agorot={Math.abs(difference)} /></Text> }] : []),
    ]} />
    {!!item.driverOwedAgorot && item.status === "matched" && <>
      <SimulatedNote>{t(w.simulated)} {item.driverPaid && <When at={item.driverPaid.at} />}</SimulatedNote>
      {!item.driverPaid && !ready && <Text tone="muted">{t(w.matchBank)}</Text>}
      {ready && allowed("markDriverPaid") &&
        <Button onClick={() => submit({ type: "markDriverPaid", remittanceId }, {
          confirm: { title: markPaid, detail: <Money agorot={item.driverOwedAgorot!} /> },
        })}>{t(markPaid)}</Button>}
    </>}
    {item.note && <Text><bdi>{say(item.note)}</bdi></Text>}
    {item.status === "matched" && <Row><Icon name="verified" play={done} /><Text tone="good">{t(w.matched)}</Text>
      {item.matchedAt && <When at={item.matchedAt} />}</Row>}
    {item.resolution && <Text><bdi>{say(item.resolution.note)}</bdi></Text>}
    {editable && allowed("matchRemittance") && item.status === "submitted" &&
      <Button onClick={() => submit({ type: "matchRemittance", remittanceId })}>{t(difference ? w.flag : w.match)}</Button>}
    {editable && allowed("resolveShortage") && item.status === "short" &&
      <form onSubmit={event => {
        event.preventDefault();
        submit({ type: "resolveShortage", remittanceId, note: value(new FormData(event.currentTarget), "note") }, {
          confirm: { title: difference > 0 ? w.resolve : w.resolveExtra, detail: <Money agorot={Math.abs(difference)} /> },
        });
      }}>
        <Stack><Field label={t(w.note)}><TextArea required name="note" /></Field>
          <Save label={difference > 0 ? w.resolve : w.resolveExtra} secondary={pending} />
        </Stack>
      </form>}
    {!editable && allowed("matchRemittance") && item.status !== "matched" &&
      <Button variant="secondary" href={"/office/close?handover=" + encodeURIComponent(item.id)}>{t(w.closeDay)}</Button>}
    {feedback}
    <GroupedList label={t(w.receipt)} groups={[{
      key: "receipts", title: t(w.receipt), count: lines.length, lines, startsClosed: item.status === "matched",
    }]} />
  </>;
}
