"use client";

import {
  ContactLinks, Disclosure, FragileMark, HolderText, MapLink, Money, MoneyTimeline, NextStepText, PriceSummary,
  ShopStatusPill, Weight, When, WindowText,
} from "@/components";
import { PackagePhoto, PackagePhotoTrack } from "@/components/PackagePhoto";
import { updateText } from "@/components/ParcelTrack";
import { placeLabel, placeLine } from "@/components/PickupPlace";
import { paymentWords, words as common } from "@/components/strings";
import { useNow, useRun } from "@/data";
import { balanceOf, boardStatusFor, dayOf, isEditable, itemDue, issuesFor, nextStep, type BoardStatus, type Parcel } from "@/domain";
import { buyerPayment } from "@/domain/money";
import { canChangePickup, pickupOf } from "@/domain/pickups";
import { lateSince } from "@/domain/rules";
import { TrackingNumber } from "@/features/tracking/TrackingNumber";
import {
  carryWords, failureOwner, failureReason, formatBox, formatDay, holdReason, issueTopic, parcelSize, paymentMethod, runTiming,
  useLang, vehicleList,
} from "@/i18n";
import { Divider, Facts, Ltr, Pill, Row, Section, SignatureView, Stack, Text } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { ParcelActions, ReturnedActions } from "./ParcelActions";
import { BoardInfo, PickupStatus } from "./PickupStatus";
import { pickupChoice } from "./places/choice";
import { PickupMenu } from "./places/PickupMenu";
import { placesWords } from "./places/strings";
import { parcelAmounts } from "./presentation";
import { ShipmentMap } from "./ShipmentMap";
import { useShop } from "./shop";
import { words } from "./strings";

type Props = { parcel: Parcel; panel?: boolean };

export function ShipmentDetails({ parcel, panel }: Props) {
  const { t, lang, say } = useLang();
  const now = useNow();
  const desktop = useDesktop();
  const { state, actor } = useShop();
  const board = boardStatusFor(state, actor, parcel.id, now);
  const pickup = isEditable(parcel) && !parcel.hold ? board : null;
  const { buyer } = parcel;
  const address = [t(buyer.locality), say(buyer.landmark)].filter(Boolean);

  const status = (
    <Row gap={1}>
      <ShopStatusPill parcel={parcel} board={pickup} heading={!desktop} />
      {lateSince(parcel, now) && <Pill tone="warn">{t(runTiming.late)}</Pill>}
      {parcel.fragile && <FragileMark />}
    </Row>
  );
  const contacts = (
    <Row gap={2} className="justify-between">
      {desktop && <Stack gap={0}>
        <Text strong><bdi>{say(buyer.name)}</bdi></Text>
        {!panel && <Text tone="muted"><bdi>{address.join(" · ")}</bdi></Text>}
      </Stack>}
      <Row gap={2}>
        <ContactLinks contact={buyer} />
        {!panel && <MapLink pin={buyer.mapPin} place={address.join(", ")}>{t(words.openMap)}</MapLink>}
      </Row>
    </Row>
  );

  if (!desktop) return (
    <Stack gap={4} className={panel ? "p-4 pb-8" : undefined}>
      {panel && <Row className="justify-end"><ParcelActions parcel={parcel} compact /></Row>}
      <Stack gap={4} className="ui-shipment-summary">
        <Stack gap={2}>
          {status}
          {pickup && <PickupStatus board={pickup} parcel={parcel} compact />}
        </Stack>
        <ProgressFacts parcel={parcel} onBoard={!!pickup} board={board} compact />
        <Divider />
        <Disclosure title={<><bdi>{say(buyer.name)}</bdi> · <bdi>{t(buyer.locality)}</bdi>
          <Text as="span" tone="muted" className="block pt-1">{formatBox(parcel, lang)}</Text>
        </>}>
          {contacts}
        </Disclosure>
      </Stack>
      {parcel.status === "returned" && <ReturnedActions parcel={parcel} />}
      <Stack gap={2}>
        <PackagePhotoTrack parcel={parcel} compactTitle={t(words.tracking)} />
        <Disclosure title={t(words.shareTracking)}><TrackingNumber parcelId={parcel.id} /></Disclosure>
      </Stack>
      <ShipmentRecords parcel={parcel} panel={panel} />
      {!panel && <ShipmentMap parcel={parcel} />}
    </Stack>
  );

  return (
    <div className={panel ? "grid grid-cols-1 gap-4 p-4 pb-8" : "grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-x-9"}>
      <Stack gap={3}>
        {panel && <Text as="h2" strong className="hidden lg:block lg:ps-9"><Ltr>{parcel.id}</Ltr></Text>}
        {status}
        {pickup && <PickupStatus board={pickup} parcel={parcel} />}
        <Text as="h2" strong size={panel ? "lead" : "title"}>{formatBox(parcel, lang)}</Text>
        <Section compact>
          <ProgressFacts parcel={parcel} onBoard={!!pickup} board={board} />
        </Section>
      </Stack>
      {!panel && <ShipmentMap parcel={parcel} />}
      <Stack gap={3} className="lg:col-start-1">
        {!panel && <Divider className="hidden lg:block" />}
        {contacts}
        <ParcelActions parcel={parcel} panel={panel} />
      </Stack>
      <Stack gap={2}>
        <Divider />
        <Text as="h2" strong size="lead" className="pt-1">{t(words.tracking)}</Text>
        <TrackingNumber parcelId={parcel.id} />
        <PackagePhotoTrack parcel={parcel} />
      </Stack>
      <ShipmentRecords parcel={parcel} panel={panel} />
    </div>
  );
}

function ShipmentRecords({ parcel, panel }: Props) {
  const { state, actor } = useShop();
  const { t, lang, say } = useLang();
  const desktop = useDesktop();
  const { buyer, proof, id } = parcel;
  const area = state.areas.find(item => item.id === buyer.areaId);
  const issues = issuesFor(state, actor).filter(issue => issue.parcelId === id);
  const balance = balanceOf(parcel);
  const { fee, service, net, back } = parcelAmounts(parcel);

  return (
    <div className="min-w-0">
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
            ...(!desktop && (!isEditable(parcel) || parcel.hold) ? [
              { key: "place", label: t(placeLabel(parcel)), value: <bdi>{placeLine(pickupOf(state, parcel), t)}</bdi> },
            ] : []),
            { key: "area", label: t(words.areaId), value: [area && t(area.name), t(buyer.locality)]
              .filter((part, i, parts) => part && parts.indexOf(part) === i).join(" · ") },
            ...(buyer.landmark ? [{ key: "landmark", label: t(words.landmark), value: <bdi>{say(buyer.landmark)}</bdi> }] : []),
            ...(panel && buyer.mapPin ? [{ key: "pin", label: t(words.mapPin), value: <MapLink pin={buyer.mapPin} /> }] : []),
            { key: "size", label: t(words.size), value: t(parcelSize[parcel.size]) },
            { key: "weight", label: t(words.weight), value: <Weight grams={parcel.weightGrams} /> },
            ...(parcel.vehicles ? [{ key: "vehicle", label: t(carryWords.vehicle), value: vehicleList(parcel.vehicles, lang) }] : []),
            { key: "invoice", label: t(words.invoice), value: <Ltr>{parcel.invoiceNumber}</Ltr> },
          ]} />
          {!panel && <PackagePhoto parcel={parcel} />}
        </Disclosure>
        <Disclosure title={t(words.payments)}>
          {parcel.prepaidAgorot !== undefined && <Facts items={[
            { key: "prepaid", label: t(words.prepaidAgorot), value: <Money agorot={parcel.prepaidAgorot} /> },
          ]} />}
          {parcel.status !== "delivered" && balance.balanceAgorot > 0 ? (
            <PriceSummary itemAgorot={itemDue(parcel)} feeAgorot={parcel.feeAgorot} prepaid={parcel.payment === "prepaid"}
              settings={{ ...state.settings, serviceFeeBps: parcel.serviceFeeBps }} />
          ) : <Facts items={[
            { key: "amount", label: t(parcel.status === "delivered" ? words.collected : words.door),
              value: <Money agorot={parcel.status === "delivered" ? balance.paidAgorot : balance.balanceAgorot} /> },
            ...(balance.refundedAgorot ? [{ key: "refund", label: t(words.refund),
              value: <Money agorot={-balance.refundedAgorot} /> }] : []),
            { key: "fee", label: t(back ? words.returnFee : words.driverShare), value: <Money agorot={fee} /> },
            { key: "service", label: t(words.service), value: <Money agorot={service} /> },
            { key: "net", label: t(words.receive), value: <Text strong><Money agorot={net} /></Text> },
          ]} />}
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
    </div>
  );
}

const paymentLabels = { ...paymentWords, nothing_due: words.nothingDue, waived: common.waived };

function ProgressFacts({ parcel, onBoard, board, compact }: Props & { onBoard: boolean; board: BoardStatus | null; compact?: boolean }) {
  const { t, lang, say } = useLang();
  const { state, allowed } = useShop();
  const run = useRun();
  const now = useNow();
  const place = pickupOf(state, parcel);
  const { hold, buyerReply, returnedTo, returnRequest } = parcel;
  const attempt = parcel.status === "attempt_failed" && parcel.attempts.at(-1);
  const active = nextStep(parcel) !== "none";
  const today = dayOf(now);
  const latest = active && parcel.history.findLast(event => event.update && dayOf(new Date(event.at)) === today);
  const payment = buyerPayment(parcel);
  const paymentRow = payment.status === "unpaid" || payment.status === "part_paid"
    ? { label: t(payment.status === "unpaid" ? compact ? words.dueAtDoor : words.door : common.balance),
        value: <Money agorot={balanceOf(parcel).balanceAgorot} /> }
    : { label: t(words.buyerPayment), value: <>{t(paymentLabels[payment.status])}
        {payment.amount != null && <> <Money agorot={payment.amount} /></>}</> };
  return (
    <Facts items={[
      ...(!compact || (!onBoard && !(parcel.holder.kind === "driver" && board?.driver))
        ? [{ key: "holder", label: t(words.holder), value: <HolderText parcel={parcel} shop /> }] : []),
      ...(!compact || onBoard ? [{ key: "place", label: t(placeLabel(parcel)), value: canChangePickup(parcel) && allowed("changePickup")
        ? <div className="-my-2.5 -ms-2"><PickupMenu place={place} onChange={value => {
          run({ type: "changePickup", parcelId: parcel.id, pickup: pickupChoice(value)! }, { success: placesWords.changed });
        }} /></div> : <bdi>{placeLine(place, t)}</bdi> }] : []),
      ...(!onBoard && board?.driver ? [
        { key: "driver", label: t(common.driver), value: <BoardInfo board={board} /> },
      ] : []),
      ...(active && !onBoard ? [{ key: "next", label: t(words.next), value: <NextStepText parcel={parcel} /> }] : []),
      ...(parcel.deliveredAt ? [
        { key: "delivered", label: t(words.delivered), value: <When at={parcel.deliveredAt} /> },
      ] : active && parcel.status !== "returning" && (!onBoard || parcel.window) ? [
        { key: "window", label: t(words.window), value: <WindowText window={parcel.window} /> },
      ] : []),
      ...(latest && latest.update ? [
        { key: "update", label: t(words.driverUpdate), value: <>{updateText(latest.update, lang)}
          <Text tone="muted" className="block sm:inline-block sm:ms-2"><When at={latest.at} relative /></Text></> },
      ] : []),
      ...(compact || !onBoard || payment.status !== "unpaid" ? [{ key: "payment", ...paymentRow }] : []),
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
