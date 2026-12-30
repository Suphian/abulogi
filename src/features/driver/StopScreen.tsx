"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Disclosure, FragileMark, HolderText, MapLink, Money, ParcelStateIcon, PhoneLink, When, WindowText,
} from "@/components";
import { PackagePhoto } from "@/components/PackagePhoto";
import { placeLine, placeLabel, PlaceLook, placeMap } from "@/components/PickupPlace";
import { useActor, useAppState, useCurrentUser, useNow, useRun } from "@/data";
import { pickupCancellation } from "@/domain/dispatch";
import { driverEarnings } from "@/domain/reads";
import { dayOf, pickupOf, shopsFor, type Parcel } from "@/domain";
import { errorText, failureOwner, failureReason, holdReason, formatBox, parcelStatus, useLang } from "@/i18n";
import { Button, Dialog, Divider, Facts, IconButton, Ltr, Notice, Row, Stack, Text, Workspace } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { ContactActions, recipientChat, RecipientRow } from "../contact/ContactActions";
import { DeliveryLocation } from "../contact/DeliveryLocation";
import { DeliveryLink } from "./DeliveryLink";
import { MissingStop, useDriverDay, usePermission, useStop } from "./driver";
import { Failure } from "./Failure";
import { StopAction } from "./Move";
import { destination, outstanding, ownParcel } from "./route";
import { words } from "./strings";
import { Updates } from "./Updates";

const QrCode = dynamic(() => import("@/ui/qr").then(m => m.QrCode), { ssr: false });

export function StopScreen({ id }: { id: string }) {
  const { t } = useLang();
  const day = useDriverDay();
  const parcel = useStop(id) ?? day?.run.doneToday.find(item => item.id === id);
  return (
    <Workspace width="reading" title={t(words.stop)} back={{ href: "/driver?view=deliveries", label: t(words.stops) }}>
      {parcel ? <StopDetail key={id} parcel={parcel} /> : <MissingStop />}
    </Workspace>
  );
}

function HandoffCode({ id }: { id: string }) {
  const { t } = useLang();
  const desktop = useDesktop();
  const [open, setOpen] = useState(false);
  return <>
    {desktop ? <Button variant="secondary" icon={<Icon name="scan" />} onClick={() => setOpen(true)}>{t(words.showQr)}</Button>
      : <IconButton className="ms-auto" label={t(words.showQr)} icon={<Icon name="scan" />} onClick={() => setOpen(true)} />}
    {open && <Dialog open onClose={() => setOpen(false)} closeLabel={t(words.close)} title={t(words.qr)}>
      <Stack className="items-center text-center">
        <Text strong size="title"><Ltr>{id}</Ltr></Text>
        <QrCode value={id} label={t(words.qr)} />
        <Text tone="muted">{t(words.qrHint)}</Text>
      </Stack>
    </Dialog>}
  </>;
}

/** One end of the trip. Both ends can have a landmark, so each stands under its own place. */
function End({ name, landmark }: { name: string; landmark: string }) {
  const { say } = useLang();
  return <Stack gap={1}><bdi>{name}</bdi>{landmark && <bdi>{say(landmark)}</bdi>}</Stack>;
}

export function StopDetail({ parcel }: { parcel: Parcel }) {
  const { t, say, lang } = useLang();
  const desktop = useDesktop();
  const { buyer, status, hold, returnedTo } = parcel;
  const driverId = useCurrentUser()!.id;
  const assigned = ownParcel(parcel, driverId);
  const inHand = parcel.holder.kind === "driver" && parcel.holder.userId === driverId;
  const state = useAppState();
  const actor = useActor();
  const pay = driverEarnings(state, actor, dayOf(useNow())).byParcel.get(parcel.id);
  const shop = shopsFor(state, actor).find(s => s.id === parcel.shopId);
  const chat = recipientChat(state, actor, parcel.id);
  const target = assigned && destination(parcel);
  const place = target === "shop" ? pickupOf(state, parcel) : null;
  const allowed = usePermission();
  const amount = outstanding(parcel);
  const pickup = assigned && status === "confirmed";
  const atShop = !!place;
  const checking = atShop && pickup;
  const failed = status === "attempt_failed" && parcel.attempts.at(-1);
  const from = shop && !atShop ? [{ key: "shop", label: t(words.shop), value: t(shop.name) }] : [];
  const contents = formatBox(parcel, lang);
  const facts = [
    ...(!checking ? [{ key: "parcel", label: t(words.parcel), value: contents }] : []),
    ...(pickup && parcel.pickupAt ? [
      { key: "pickupAt", label: t(words.pickupAt), value: <When at={parcel.pickupAt} /> },
    ] : []),
    ...(place ? [...from, {
      key: "place", label: t(placeLabel(parcel)), value: <End name={placeLine(place, t)} landmark={place.landmark} />,
    }] : []),
    ...(checking ? [
      { key: "parcel", label: t(words.parcel), value: contents },
      { key: "invoice", label: t(words.invoice), value: <Ltr>{parcel.invoiceNumber}</Ltr> },
    ] : []),
    ...(pickup ? [
      { key: "destination", label: t(words.pickupDestination),
        value: <End name={t(buyer.locality)} landmark={buyer.landmark} /> },
    ] : []),
    ...(pickup || target === "buyer" || (assigned && status === "delivered") ? [{
      key: "collect", label: t(pickup ? words.dueAtDelivery : status === "delivered" ? words.still : words.collect),
      value: amount ? <Text strong><Money agorot={amount} /></Text> : t(words.paid),
    }] : []),
    ...(pay !== undefined ? [{ key: "earn", label: t(words.earn), value: <Money agorot={pay} /> }] : []),
    // A pickup already shows it, and a return no longer goes to the buyer.
    ...(buyer.landmark && !pickup && !place ? [{ key: "landmark", label: t(words.landmark), value: <bdi>{say(buyer.landmark)}</bdi> }] : []),
    ...(parcel.window && !returnedTo ? [{
      key: "window", label: t(words.window), value: <WindowText window={parcel.window} />,
    }] : []),
    ...(place ? [] : from),
    { key: "holder", label: t(words.holder), value: <HolderText parcel={parcel} /> },
    ...(returnedTo ? [{ key: "received", label: t(words.receivedBy), value: <bdi>{say(returnedTo.name)}</bdi> }] : []),
    ...(failed ? [
      { key: "reason", label: t(words.reason), value: t(failureReason[failed.reason]) },
      { key: "owner", label: t(words.owner), value: t(failureOwner[failed.owner]) },
    ] : []),
  ];
  const fold = assigned && (pickup || inHand);
  // Keep the pickup address and what to match on the package together. Collection is at the next stop.
  const secondary = ({ key }: { key: string }) => key === "earn" || (key === "shop" && !place)
    || (checking && ["buyer", "destination", "collect", "window", "holder"].includes(key));
  const extraFacts = fold ? facts.filter(secondary) : [];
  const tools = <>
    {fold && place && <PlaceLook place={place} />}
    {extraFacts.length > 0 && <Facts items={extraFacts} />}
    <PackagePhoto parcel={parcel} driver stage={status === "picked_up" && !parcel.retryUsed ? "pickup" : undefined} />
    <Updates parcels={[parcel]} />
  </>;
  const cancel = pickup && allowed("cancelPickup") && <CancelPickup parcel={parcel} />;
  return (
    <Stack gap={desktop ? 4 : 3} className="ui-driver-detail">
      <Row gap={2}>
        <ParcelStateIcon parcel={parcel} />
        <Ltr>{parcel.id}</Ltr>
        <Text tone="muted">{t(parcelStatus[status])}</Text>
        {inHand && <HandoffCode id={parcel.id} />}
        {parcel.fragile && <FragileMark />}
      </Row>
      {hold && <Notice tone="warn" title={t(holdReason[hold.reason])}>{hold.note && say(hold.note)}</Notice>}
      {atShop && shop && <Text as="h2" size="title" strong><bdi>{t(shop.name)}</bdi></Text>}
      {place && shop ? (
        <Row>
          <PhoneLink phone={shop.phone}>{t(words.call)}</PhoneLink>
          <MapLink directions {...placeMap(place, { t, say })}>{t(words.navigate)}</MapLink>
        </Row>
      ) : buyer.name && (
        <Stack gap={2}>
          <Row>
            <Text as="h2" size="title" strong><bdi>{say(buyer.name)}</bdi></Text>
            <Text tone="muted">{t(buyer.locality)}</Text>
          </Row>
          <Row>
            <ContactActions chat={chat}>
              {target === "buyer" && <DeliveryLink buyer={buyer} />}
            </ContactActions>
          </Row>
        </Stack>
      )}
      {chat && (target === "shop" || !buyer.name) && <RecipientRow chat={chat} />}
      {chat?.location && <DeliveryLocation chat={chat} />}
      <Facts items={fold ? facts.filter(item => !secondary(item)) : facts} />
      {!fold && place && <PlaceLook place={place} />}
      {assigned && (
        <>
          {!fold && tools}
          <Stack gap={2}>
            <StopAction parcel={parcel} />
            <Failure parcel={parcel} />
          </Stack>
          {fold ? <Disclosure key={status} title={t(words.moreActions)}>{tools}{cancel}</Disclosure> : cancel}
        </>
      )}
    </Stack>
  );
}

function CancelPickup({ parcel }: { parcel: Parcel }) {
  const { t } = useLang();
  const router = useRouter();
  const run = useRun();
  const [pending, setPending] = useState<ReturnType<typeof pickupCancellation>>();
  const [error, setError] = useState("");
  function cancel() {
    if (!pending) return;
    const result = run(pending);
    if (!result.ok) return setError(t(errorText[result.error.code]));
    router.replace("/driver?view=deliveries");
  }
  return <>
    <Divider />
    <Button variant="quiet" onClick={() => { setError(""); setPending(pickupCancellation(parcel)); }}>{t(words.cancelPickup)}</Button>
    {pending && <Dialog open title={t(words.cancelQuestion)} onClose={() => setPending(undefined)} closeLabel={t(words.close)}>
      <Stack>
        <Row><Ltr>{parcel.id}</Ltr><Text>{t(words.backOnBoard)}</Text></Row>
        {error && <Notice tone="bad" title={error} />}
        <Button onClick={() => setPending(undefined)}>{t(words.keepPickup)}</Button>
        <Button variant="secondary" onClick={cancel}>{t(words.cancelPickup)}</Button>
      </Stack>
    </Dialog>}
  </>;
}
