"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  FragileMark, HolderText, MapLink, Money, ParcelStateIcon, PhoneLink, When, WindowText,
} from "@/components";
import { PackagePhoto } from "@/components/PackagePhoto";
import { placeLine, placeLabel, PlaceLook, placeMap } from "@/components/PickupPlace";
import { useActor, useAppState, useCurrentUser, useNow, useRun } from "@/data";
import { pickupCancellation } from "@/domain/dispatch";
import { driverEarnings } from "@/domain/reads";
import { dayOf, pickupOf, shopsFor, type Parcel } from "@/domain";
import { errorText, failureOwner, failureReason, holdReason, parcelSize, parcelStatus, useLang } from "@/i18n";
import { Button, Dialog, Divider, Facts, Ltr, Notice, PhoneNumber, QrCode, Row, Stack, Text, Workspace } from "@/ui";
import { Icon } from "@/ui/icons";
import { MissingStop, usePermission, useStop } from "./driver";
import { Failure } from "./Failure";
import { StopAction } from "./Move";
import { destination, outstanding, ownParcel } from "./route";
import { words } from "./strings";
import { Updates } from "./Updates";

export function StopScreen({ id }: { id: string }) {
  const { t } = useLang();
  const parcel = useStop(id);
  return (
    <Workspace width="reading" title={t(words.stop)} back={{ href: "/driver", label: t(words.stops) }}>
      {parcel ? <StopDetail key={id} parcel={parcel} /> : <MissingStop />}
    </Workspace>
  );
}

function HandoffCode({ id }: { id: string }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  return <>
    <Button variant="secondary" icon={<Icon name="scan" />} onClick={() => setOpen(true)}>{t(words.showQr)}</Button>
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
  const { t, say } = useLang();
  const { buyer, status, hold, returnedTo } = parcel;
  const driverId = useCurrentUser()!.id;
  const assigned = ownParcel(parcel, driverId);
  const inHand = parcel.holder.kind === "driver" && parcel.holder.userId === driverId;
  const state = useAppState();
  const actor = useActor();
  const pay = driverEarnings(state, actor, dayOf(useNow())).byParcel.get(parcel.id);
  const shop = shopsFor(state, actor).find(s => s.id === parcel.shopId);
  const target = assigned && destination(parcel);
  const place = target === "shop" ? pickupOf(state, parcel) : null;
  const allowed = usePermission();
  const amount = outstanding(parcel);
  const pickup = assigned && status === "confirmed";
  const failed = status === "attempt_failed" && parcel.attempts.at(-1);
  const from = shop ? [{ key: "shop", label: t(words.shop), value: t(shop.name) }] : [];
  const facts = [
    { key: "parcel", label: t(words.parcel), value: <bdi>{say(parcel.contents)}</bdi> },
    ...(pickup && parcel.pickupAt ? [
      { key: "pickupAt", label: t(words.pickupAt), value: <When at={parcel.pickupAt} /> },
    ] : []),
    ...(place ? [...from, {
      key: "place", label: t(placeLabel(parcel)), value: <End name={placeLine(place, t)} landmark={place.landmark} />,
    }] : []),
    ...(pickup ? [
      { key: "size", label: t(words.parcelSize), value: t(parcelSize[parcel.size]) },
      { key: "buyer", label: t(words.buyer), value: <Row gap={1}>
        <bdi>{say(buyer.name)}</bdi>{buyer.phone && <PhoneNumber value={buyer.phone} />}
      </Row> },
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
  return (
    <Stack gap={4}>
      <Row gap={2}>
        <ParcelStateIcon parcel={parcel} />
        <Ltr>{parcel.id}</Ltr>
        <Text tone="muted">{t(parcelStatus[status])}</Text>
        {inHand && <HandoffCode id={parcel.id} />}
        {parcel.fragile && <FragileMark />}
      </Row>
      {hold && <Notice tone="warn" title={t(holdReason[hold.reason])}>{hold.note && say(hold.note)}</Notice>}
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
          {target === "buyer" && <Row>
            <PhoneLink phone={buyer.phone}>{t(words.call)}</PhoneLink>
            <MapLink directions pin={buyer.mapPin} place={t(buyer.locality) + " " + say(buyer.landmark)}>
              {t(words.navigate)}
            </MapLink>
          </Row>}
        </Stack>
      )}
      <Facts items={facts} />
      {place && <PlaceLook place={place} />}
      {assigned && (
        <>
          <PackagePhoto parcel={parcel} driver stage={status === "picked_up" && !parcel.retryUsed ? "pickup" : undefined} />
          <Updates parcels={[parcel]} />
          <Stack gap={2}>
            <StopAction parcel={parcel} />
            <Failure parcel={parcel} />
          </Stack>
          {status === "confirmed" && allowed("cancelPickup") && <CancelPickup parcel={parcel} />}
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
    router.replace("/driver");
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
