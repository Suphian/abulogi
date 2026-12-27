"use client";

import {
  Disclosure, HolderText, MapLink, Money, MoneyTimeline, NextStepText, ParcelTrack, PhoneLink,
  ShopStatusPill, When, WindowText,
} from "@/components";
import { issuesFor, nextStep, trackFor, type Parcel } from "@/domain";
import { failureOwner, failureReason, formatDay, holdReason, issueTopic, parcelSize, paymentMethod, useLang } from "@/i18n";
import { Divider, Facts, Ltr, Row, SignatureView, Stack, Text } from "@/ui";
import { ParcelActions } from "./ParcelActions";
import { parcelAmounts } from "./presentation";
import { useShop } from "./shop";
import { words } from "./strings";

type Props = { parcel: Parcel; panel?: boolean };

export function ShipmentDetails({ parcel, panel }: Props) {
  const { state, actor } = useShop();
  const { t, say } = useLang();
  const { buyer, proof, id } = parcel;
  const area = state.areas.find(item => item.id === buyer.areaId);
  const issues = issuesFor(state, actor).filter(issue => issue.parcelId === id);
  const { fee, net, back } = parcelAmounts(parcel);

  return (
    <Stack gap={4} className={panel ? "p-4 pb-8" : undefined}>
      {panel && <Text as="h2" strong className="hidden lg:block lg:ps-9"><Ltr>{id}</Ltr></Text>}
      <Row gap={2} className="justify-between">
        <Text strong size="lead"><bdi>{say(parcel.contents)}</bdi></Text>
        <ShopStatusPill parcel={parcel} />
      </Row>
      <ProgressFacts parcel={parcel} />
      <ParcelActions parcel={parcel} panel={panel} />
      <Row className="justify-between" gap={2}>
        <Text strong><bdi>{say(buyer.name)}</bdi></Text>
        <PhoneLink phone={buyer.phone} />
      </Row>
      <Divider />
      <ParcelTrack events={trackFor(state, actor, id)} parcelStatus={parcel.status} />
      <Divider />
      <Stack gap={1}>
        {proof && parcel.status === "delivered" && (
          <Disclosure title={t(words.proof)}>
            <Facts items={[
              { key: "signed", label: t(words.signed), value: <bdi>{say(proof.signedBy)}</bdi> },
              { key: "when", label: t(words.when), value: <When at={proof.at} /> },
            ]} />
            {proof.signaturePath ? (
              <div className="max-w-48">
                <SignatureView path={proof.signaturePath} label={t(words.signature)} />
              </div>
            ) : <Text tone="muted">{t(words.noSignature)}</Text>}
          </Disclosure>
        )}
        <Disclosure title={t(words.details)}>
          <Facts items={[
            { key: "area", label: t(words.areaId), value: [area && t(area.name), t(buyer.locality)]
              .filter((part, i, parts) => part && parts.indexOf(part) === i).join(" · ") },
            { key: "landmark", label: t(words.landmark), value: <bdi>{say(buyer.landmark)}</bdi> },
            ...(buyer.mapPin ? [{ key: "pin", label: t(words.mapPin), value: <MapLink pin={buyer.mapPin} /> }] : []),
            { key: "size", label: t(words.size), value: t(parcelSize[parcel.size]) },
            ...(parcel.stock ? [
              { key: "product", label: t(words.stockSku), value: <Ltr>{parcel.stock.sku}</Ltr> },
              { key: "units", label: t(words.stockQuantity), value: parcel.stock.quantity },
            ] : []),
            { key: "invoice", label: t(words.invoice), value: <Ltr>{parcel.invoiceNumber}</Ltr> },
          ]} />
        </Disclosure>
        <Disclosure title={t(words.payments)}>
          <Facts items={[
            { key: "amount", label: t(words.amountDueAgorot), value: parcel.payment === "prepaid"
              ? t(words.prepaid) : <Money agorot={parcel.amountDueAgorot} /> },
            ...(parcel.prepaidAgorot !== undefined ? [{ key: "prepaid", label: t(words.prepaidAgorot),
              value: <Money agorot={parcel.prepaidAgorot} /> }] : []),
            { key: "fee", label: t(back ? words.returnFee : words.fee), value: <Money agorot={fee} /> },
            { key: "net", label: t(net < 0 ? words.netDeduction : words.receive),
              value: <Text strong><Money agorot={Math.abs(net)} /></Text> },
          ]} />
          <MoneyTimeline parcel={parcel} showTitle={false} />
          {parcel.entries.length > 0 && <Facts items={parcel.entries.map(entry => ({
            key: entry.id, label: t(entry.kind === "refund" ? words.refund : paymentMethod[entry.method]),
            value: <Ltr>{entry.number}</Ltr>,
          }))} />}
        </Disclosure>
        {issues.length > 0 && (
          <Disclosure title={t(words.requests)}>
            {issues.map(issue => (
              <Stack gap={1} key={issue.id}>
                <Row gap={2} className="justify-between">
                  <Text strong>{t(issueTopic[issue.topic])}</Text>
                  <Text tone="muted">{t(words[issue.status])}</Text>
                </Row>
                <Text dir="auto">{say(issue.note)}</Text>
                {issue.resolution && <Text dir="auto">{say(issue.resolution)}</Text>}
                <Text tone="muted"><When at={issue.openedAt} /></Text>
              </Stack>
            ))}
          </Disclosure>
        )}
      </Stack>
    </Stack>
  );
}

function ProgressFacts({ parcel }: Props) {
  const { t, lang, say } = useLang();
  const { hold, buyerReply, returnedTo, returnRequest } = parcel;
  const attempt = parcel.status === "attempt_failed" && parcel.attempts.at(-1);
  const active = nextStep(parcel) !== "none";
  return (
    <Facts items={[
      { key: "holder", label: t(words.holder), value: <HolderText parcel={parcel} shop /> },
      ...(active ? [{ key: "next", label: t(words.next), value: <NextStepText parcel={parcel} /> }] : []),
      ...(active || parcel.window ? [
        { key: "window", label: t(words.window), value: <WindowText window={parcel.window} /> },
      ] : []),
      ...(hold && hold.reason !== "buyer_refused" ? [
        { key: "hold", label: t(words.reason), value: t(holdReason[hold.reason]) },
      ] : []),
      ...(attempt ? [
        { key: "failure", label: t(words.reason), value: t(failureReason[attempt.reason]) },
        { key: "owner", label: t(words.followUp), value: t(failureOwner[attempt.owner]) },
      ] : []),
      ...(buyerReply.state === "refused" ? [
        { key: "refused", label: t(words.refused), value: <bdi>{say(buyerReply.reason)}</bdi> },
      ] : []),
      ...(buyerReply.state === "reschedule_requested" ? [
        { key: "preferred", label: t(words.preferred), value: formatDay(buyerReply.preferredDay, lang) },
      ] : []),
      ...(returnRequest ? [
        { key: "asked", label: t(words.returnAsked), value: <bdi>{say(returnRequest.reason)}</bdi> },
      ] : []),
      ...(returnedTo ? [
        { key: "received", label: t(words.receivedBy), value: <bdi>{say(returnedTo.name)}</bdi> },
        { key: "when", label: t(words.when), value: <When at={returnedTo.at} /> },
      ] : []),
    ]} />
  );
}
