"use client";

import { useState } from "react";
import { ContactLinks, MapLink, When } from "@/components";
import { placeFacts, placeLabel, PlaceLook, placeMap } from "@/components/PickupPlace";
import { parcelFor, type Parcel, type Shop } from "@/domain";
import { pickupOf } from "@/domain/pickups";
import { words as driverWords } from "@/features/driver/strings";
import { failureReason, formatDay, useLang } from "@/i18n";
import { Button, EmptyState, Facts, Ltr, Row, Stack, Text, TextInput, Workspace, useToast } from "@/ui";
import { ParcelSections, useParcelView } from "./ParcelPanel";
import { ParcelRecords } from "./ParcelRecords";
import { useDispatch } from "./shared";
import { panelWords as w, s } from "./strings";

export function ParcelScreen({ id }: { id: string }) {
  const { state, actor, t } = useDispatch();
  const parcel = parcelFor(state, actor, id);
  return (
    <Workspace width="reading" title={<>{t(s.parcel)} <Ltr>{id}</Ltr></>} back={{ href: "/dispatch/parcels", label: t(s.parcels) }}>
      {parcel ? <ParcelDetails key={id} parcel={parcel} /> : <EmptyState title={t(s.missing)} />}
    </Workspace>
  );
}

export function ParcelDetails({ parcel }: { parcel: Parcel }) {
  const view = useParcelView(parcel);
  return (
    <Stack gap={3}>
      <ParcelSections view={view} buyerDetails={<BuyerDetails parcel={parcel} />}
        shopDetails={view.shop && <ShopDetails shop={view.shop} parcel={parcel} />}>
        {view.other.length > 0 && <Row gap={1}>
          {view.other.map(({ key, title, onChoose }) => (
            <Button key={key} variant="quiet" onClick={onChoose}>{title}</Button>
          ))}
        </Row>}
      </ParcelSections>
      <ParcelRecords parcel={parcel} shop={view.shop} activeIssue={view.item?.issue}
        onResolve={issue => view.open(parcel, "resolveIssue", issue)} />
    </Stack>
  );
}

function BuyerDetails({ parcel }: { parcel: Parcel }) {
  const { t, lang, say } = useLang();
  const { buyer, buyerReply: reply, buyerToken } = parcel;
  const address = [t(buyer.locality), say(buyer.landmark)].filter(Boolean);
  const status = reply.state === "waiting" ? s.waiting : reply.state === "confirmed" ? s.confirmed
    : reply.state === "refused" ? failureReason.buyer_refused : s.reschedule;
  return <Facts items={[
    { key: "contact", label: t(buyer.phone ? s.phone : s.contacts), value: <Row gap={2}><ContactLinks contact={buyer} /></Row> },
    { key: "address", label: t(driverWords.address), value: <bdi>{address.join(" · ")}</bdi> },
    { key: "map", label: t(s.map), value: <MapLink pin={buyer.mapPin} place={address.join(", ")} /> },
    { key: "reply", label: t(s.reply), value: t(status) },
    ...(reply.state === "refused" ? [{ key: "reason", label: t(s.reason), value: <bdi>{say(reply.reason)}</bdi> }] : []),
    ...(reply.state === "reschedule_requested" ? [
      { key: "day", label: t(w.newDay), value: formatDay(reply.preferredDay, lang) },
      ...(reply.note ? [{ key: "note", label: t(s.note), value: <bdi>{say(reply.note)}</bdi> }] : []),
    ] : []),
    ...(reply.state !== "waiting" ? [{ key: "time", label: t(s.time), value: <When at={reply.at} /> }] : []),
    ...(buyerToken ? [{ key: "page", label: t(s.buyerLink), value: <BuyerLink key={buyerToken} token={buyerToken} /> }] : []),
  ]} />;
}

function ShopDetails({ shop, parcel }: { shop: Shop; parcel: Parcel }) {
  const { state, t, say } = useDispatch();
  const place = pickupOf(state, parcel);
  return <Stack gap={2}>
    <Facts items={[
      { key: "contact", label: t(s.contactPerson), value: <bdi>{say(shop.contactName)}</bdi> },
      { key: "phone", label: t(s.phone), value: <Row gap={2}><ContactLinks contact={shop} /></Row> },
      ...placeFacts(place, { t, say }, placeLabel(parcel)),
      { key: "map", label: t(s.map), value: <MapLink {...placeMap(place, { t, say })} /> },
    ]} />
    <PlaceLook place={place} />
  </Stack>;
}

function BuyerLink({ token }: { token: string }) {
  const { t } = useLang();
  const toast = useToast();
  const href = "/b/" + encodeURIComponent(token);
  const [manual, setManual] = useState("");
  async function copy() {
    const url = new URL(href, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      toast(t(s.copied), "good");
    } catch {
      setManual(url);
    }
  }
  return (
    <Stack gap={1}>
      <Row gap={1}>
        <Button href={href} target="_blank" rel="noopener noreferrer" variant="secondary"
          aria-label={t(s.buyerPage)}>{t(s.openLink)}</Button>
        <Button variant="quiet" onClick={copy}>{t(s.copy)}</Button>
      </Row>
      <Text tone="muted" size="small">{t(s.privateLink)}</Text>
      {manual && <>
        <Text role="status" tone="muted">{t(s.manualCopy)}</Text>
        <TextInput value={manual} readOnly dir="ltr" aria-label={t(s.privateLink)} onFocus={e => e.target.select()} />
      </>}
    </Stack>
  );
}
