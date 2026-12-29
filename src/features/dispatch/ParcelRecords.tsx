"use client";

import type { ReactNode } from "react";
import { Money, MoneyStatusPill, Weight, When } from "@/components";
import { updateText } from "@/components/ParcelTrack";
import { words } from "@/components/strings";
import { balanceOf, driversFor, issuesFor, usersFor, type Issue, type Parcel, type ParcelEvent, type Shop, type Text2 } from "@/domain";
import { openedByShop } from "@/domain/access";
import { words as driverWords } from "@/features/driver/strings";
import { w as officeWords } from "@/features/office/strings";
import { words as shopWords } from "@/features/shop/strings";
import {
  carryWords, entryStage, failureOwner, failureReason, holdReason, issueTopic, ledgerKind, parcelEventType, parcelSize,
  paymentMethod, role, shopLabelText, useLang, vehicleList,
} from "@/i18n";
import { Button, Divider, Facts, Ltr, Row, Section, SignatureView, type FactsProps } from "@/ui";
import { p as parcelWords } from "./parcels/strings";
import { useDispatch } from "./shared";
import { panelWords as w, s } from "./strings";

function Records({ title, records }: { title: Text2; records: { key: string; items: FactsProps["items"] }[] }) {
  const { t } = useLang();
  if (!records.length) return null;
  return <>
    <Divider />
    <Section compact title={t(title)}>
      <ol role="list">
        {records.map(({ key, items }, index) => (
          <li key={key}>
            {index > 0 && <Divider className="my-3" />}
            <Facts items={items} />
          </li>
        ))}
      </ol>
    </Section>
  </>;
}

export function ParcelRecords({ parcel: p, shop, activeIssue, onResolve }: {
  parcel: Parcel; shop?: Shop; activeIssue?: Issue; onResolve: (issue: Issue) => void;
}) {
  const { t, lang, state, actor, say, allowed } = useDispatch();
  const issues = issuesFor(state, actor).filter(i => i.parcelId === p.id && i.id !== activeIssue?.id);
  const names = new Map([...usersFor(state, actor), ...driversFor(state, actor)].map(u => [u.id, t(u.name)]));
  names.set("buyer", t(s.buyer));
  names.set("carrier", t(state.settings.carrierName));
  // Dispatch may see the event without access to the staff account.
  const fallback = (by: string) => by.startsWith("u-shop-") ? t(s.shop)
    : by === "u-finance" ? t(role.finance) : by === "u-approver" ? t(role.payout_approver) : by;
  const row = (label: Text2, value: ReactNode) => ({ key: label.en, label: t(label), value });
  const from = (by: string) => row(s.from, <bdi>{names.get(by) ?? fallback(by)}</bdi>);
  const time = (at: string) => row(s.time, <When at={at} />);
  const amount = (label: Text2, agorot: number) => row(label, <Money agorot={agorot} />);
  const message = (note: string) => row(w.message, <bdi>{say(note)}</bdi>);
  const { paidAgorot, refundedAgorot, waivedAgorot, balanceAgorot } = balanceOf(p);
  const history = p.history.filter(e => e.track === "parcel").sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const calls = history.filter(e => e.type === "contacted");
  const events = history.filter(e => e.type !== "contacted");
  const payments = p.history.filter(e => e.track === "money").sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  function eventRecord(event: ParcelEvent) {
    const items = [row(s.type, t(parcelEventType[event.type])), from(event.by)];
    if (event.place) items.push(row(s.place, t(event.place)));
    if (event.update) items.push(row(w.message, updateText(event.update, lang)));
    if (event.amountAgorot != null) items.push(amount(s.amount, event.amountAgorot));
    if (event.note) items.push(row(s.note, <bdi>{say(event.note)}</bdi>));
    items.push(time(event.at));
    return { key: event.id, items };
  }

  return (
    <>
      <Records title={w.order} records={[{ key: "order", items: [
        row(s.invoice, <Ltr>{p.invoiceNumber}</Ltr>), row(s.size, t(parcelSize[p.size])),
        row(s.weight, <Weight grams={p.weightGrams} />),
        ...(p.vehicles ? [row(carryWords.vehicle, vehicleList(p.vehicles, lang))] : []),
        amount(s.fee, p.feeAgorot), ...(p.returnFeeAgorot ? [amount(s.returnFee, p.returnFeeAgorot)] : []),
      ] }]} />
      <Records title={s.issues} records={issues.map(issue => ({
        key: issue.id,
        items: [
          row(s.type, t(s[issue.kind])), row(s.topic, t(issueTopic[issue.topic])),
          row(s.from, t(openedByShop(state, p, issue) ? shop?.name ?? s.shop : failureOwner.dispatch)),
          message(issue.note), time(issue.openedAt),
          row(parcelWords.status, <Row gap={2}>
            {t(shopWords[issue.status])}
            {issue.status === "open" && allowed("resolveIssue") &&
              <Button variant="quiet" onClick={() => onResolve(issue)}>{t(issue.kind === "help" ? w.answer : w.closeClaim)}</Button>}
          </Row>),
          ...(issue.resolution ? [row(s.resolution, <bdi>{say(issue.resolution)}</bdi>)] : []),
        ],
      }))} />
      {p.hold && <Records title={shopLabelText.on_hold} records={[{ key: "hold", items: [
        row(s.reason, t(holdReason[p.hold.reason])), from(p.hold.by),
        ...(p.hold.note ? [row(s.note, <bdi>{say(p.hold.note)}</bdi>)] : []), time(p.hold.at),
      ] }]} />}
      {p.returnRequest && <Records title={s.returnRequested} records={[{ key: "request", items: [
        from(p.returnRequest.by), row(s.reason, <bdi>{say(p.returnRequest.reason)}</bdi>), time(p.returnRequest.at),
      ] }]} />}
      <Records title={s.attempts} records={p.attempts.map(attempt => ({ key: attempt.at, items: [
        row(s.reason, t(failureReason[attempt.reason])), from(attempt.by), row(driverWords.owner, t(failureOwner[attempt.owner])),
        ...(attempt.note ? [row(s.note, <bdi>{say(attempt.note)}</bdi>)] : []), time(attempt.at),
      ] }))} />
      <Records title={s.calls} records={calls.map(call => {
        // logContact prefixes the caller's words with the recipient key.
        const [who, ...rest] = (call.note ?? "").split(" ");
        const known = who === "buyer" || who === "shop";
        const note = known ? rest.join(" ") : call.note;
        return { key: call.id, items: [
          from(call.by), ...(known ? [row(s.to, t(s[who]))] : []), ...(note ? [message(note)] : []), time(call.at),
        ] };
      })} />
      {p.proof && <Records title={s.proof} records={[{ key: "proof", items: [
        row(s.signed, <bdi>{say(p.proof.signedBy)}</bdi>), time(p.proof.at),
        ...(p.proof.signaturePath ? [row(s.signature,
          <SignatureView path={p.proof.signaturePath} label={t(s.signature)} />)] : []),
      ] }]} />}
      {p.returnedTo && <Records title={parcelEventType.returned} records={[{ key: "return", items: [
        row(driverWords.receivedBy, <bdi>{say(p.returnedTo.name)}</bdi>), time(p.returnedTo.at),
      ] }]} />}
      <Records title={words.moneyTrack} records={[{ key: "balance", items: [
        row(parcelWords.status, <MoneyStatusPill status={p.money} />),
        ...(paidAgorot ? [amount(words.paid, paidAgorot)] : []),
        ...(refundedAgorot ? [amount(words.refunded, refundedAgorot)] : []),
        ...(waivedAgorot ? [amount(words.waived, waivedAgorot)] : []),
        amount(words.balance, balanceAgorot),
      ] }, ...payments.map(eventRecord)]} />
      <Records title={officeWords.receipt} records={p.entries.map(entry => ({ key: entry.id, items: [
        row(s.type, t(ledgerKind[entry.kind])),
        row(entry.kind === "payment" ? officeWords.receiptNumber : officeWords.refundNumber, <Ltr>{entry.number}</Ltr>),
        amount(s.amount, entry.amountAgorot), row(officeWords.how, t(paymentMethod[entry.method])),
        row(parcelWords.status, t(entryStage[entry.stage])), time(entry.at),
      ] }))} />
      <Records title={s.history} records={events.map(eventRecord)} />
    </>
  );
}
