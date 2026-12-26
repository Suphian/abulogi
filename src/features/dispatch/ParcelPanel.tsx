"use client";

import { useState } from "react";
import { Disclosure, MapLink, Money, PhoneLink } from "@/components";
import { PackagePhoto, PackagePhotoTrack } from "@/components/PackagePhoto";
import { updateText } from "@/components/ParcelTrack";
import { words } from "@/components/strings";
import { balanceOf, driversFor, exceptionsFor, shopsFor, type LatLng, type Parcel } from "@/domain";
import { buyerUrl, shopUrl } from "@/features/people/links";
import { formatRelative, useLang } from "@/i18n";
import { Button, Dialog, Divider, IconButton, Line, Ltr, Menu, Row, Stack, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { driverKey } from "./model";
import { actions, useParcelAction, visibleActions } from "./ParcelActions";
import { firstTrouble, lastDriverUpdate, mainAction, panelActionLabel, parcelSentence, parcelTime, problemText } from "./panel";
import { Failure, OpenParcel, useDispatch } from "./shared";
import { panelWords as w, s } from "./strings";

/** The same opening for a parcel in the side panel or on its full page. */
export function ParcelSummary({ parcel, late }: { parcel: Parcel; late: boolean }) {
  const { state, actor, say, lang, now } = useDispatch();
  const drivers = driversFor(state, actor);
  const latest = lastDriverUpdate(parcel, drivers, now, lang);
  return (
    <Stack gap={3}>
      <PackagePhoto parcel={parcel}>
        <Text as="h3" strong size="lead"><bdi>{say(parcel.contents)}</bdi></Text>
      </PackagePhoto>
      <Stack gap={1}>
        <Text strong>{parcelSentence(parcel, drivers, lang)}</Text>
        <Text tone={late ? "warn" : "muted"} strong={late}>{parcelTime(parcel, now, late, lang)}</Text>
      </Stack>
      {latest && <Stack gap={0}>
        <Text size="small" tone="muted">{latest.label}</Text>
        <Text>{updateText(latest.update, lang)} · {formatRelative(latest.at, now, lang, "short")}</Text>
      </Stack>}
    </Stack>
  );
}

export function BuyerPayment({ parcel }: { parcel: Parcel }) {
  const { t } = useLang();
  const { balanceAgorot, waivedAgorot } = balanceOf(parcel);
  if (balanceAgorot) return (
    <Text>{t(parcel.status === "delivered" ? w.owes : w.pay)} <Text strong><Money agorot={balanceAgorot} /></Text></Text>
  );
  const settled = ["cancelled", "returned", "returning"].includes(parcel.status) ? w.nothing
    : parcel.money === "refunded" ? w.refunded : waivedAgorot ? w.waived : w.paid;
  return <Text>{t(settled)}</Text>;
}

function Person({ label, name, place, phone, map, href, onSelect }: {
  label: string; name: string; place?: string; phone?: string; href?: string; onSelect?: () => void;
  map?: { pin?: LatLng; place: string };
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const contact = t(w.contact, { name });
  const number = phone?.replace(/[^+0-9]/g, "").replace(/^(?:\+|00)/, "").replace(/^0/, "970");
  return (
    <>
      <Line stacked icon={<Text tone="muted" className="w-14">{label}</Text>}
        title={<bdi>{name}</bdi>} note={place && <bdi className="text-wrap">{place}</bdi>}
        href={href} onSelect={onSelect}
        action={phone && <IconButton icon={<Icon name="message" />} label={contact}
          aria-haspopup="dialog" onClick={() => setOpen(true)} />} />
      {open && phone && <Dialog open title={contact} closeLabel={t(s.close)} onClose={() => setOpen(false)}>
        <Stack gap={2}>
          <PhoneLink phone={phone}>{t(words.call)} <Ltr>{phone}</Ltr></PhoneLink>
          <Button variant="secondary" href={`https://wa.me/${number}`} target="_blank"
            rel="noopener noreferrer" icon={<Icon name="message" />}>{t(words.whatsapp)}</Button>
          {map && <MapLink {...map} />}
        </Stack>
      </Dialog>}
    </>
  );
}

export function ParcelPanel({ parcel: p, onDriver }: { parcel: Parcel; onDriver?: (key: string) => void }) {
  const { state, actor, t, lang, now, allowed, say } = useDispatch();
  const { dialog, error, open } = useParcelAction();
  const shop = shopsFor(state, actor).find(shop => shop.id === p.shopId);
  const drivers = driversFor(state, actor);
  const driver = drivers.find(d => d.id === driverKey(p.assignee));
  const carrier = p.assignee?.kind === "carrier";
  const paused = !!state.areas.find(area => area.id === p.buyer.areaId)?.paused;
  const exceptions = exceptionsFor(state, actor, now).filter(item => item.parcel.id === p.id);
  const available = visibleActions(p, allowed, paused);
  const main = mainAction(p, exceptions, available, allowed("resolveIssue"));
  const other = available.filter(action => action !== main?.action);
  const late = exceptions.some(item => item.kind === "late");
  const trouble = firstTrouble(p, exceptions);
  const problem = trouble && problemText(trouble, t(shop?.name ?? s.shop), drivers, { state, lang, say });
  const resume = paused && p.hold?.reason === "area_paused";
  const { buyer } = p;
  const place = [t(buyer.locality), say(buyer.landmark)].filter(Boolean).join(" · ");
  const origin = p.history.findLast(event => event.place &&
    (event.holder?.kind === "driver" || event.holder?.kind === "carrier" || event.holder?.kind === "hub"))?.place;
  const route = p.holder.kind === "shop" && shop ? t(w.pickupIn, { place: t(shop.address) })
    : origin ? t(w.from, { place: t(origin) }) : undefined;

  return (
    <>
      <Stack gap={4} className="p-4 lg:pt-2">
        <Row gap={2} className="justify-end lg:justify-between lg:ps-9">
          <Text strong className="hidden lg:inline"><Ltr>{p.id}</Ltr></Text>
          <Row gap={1}>
            <OpenParcel parcel={p} />
            {other.length > 0 && <Menu label={t(s.moreActions)} trigger={<Icon name="more" />}
              items={other.map(action => ({ key: action, title: t(panelActionLabel(action) ?? actions[action]),
                onChoose: () => open(p, action) }))} />}
          </Row>
        </Row>
        <ParcelSummary parcel={p} late={late} />
        {(problem || main || resume) && <Stack gap={2}>
          {problem && <Text>
            <Text strong>{problem.label}</Text>{problem.detail && <>: <bdi>{problem.detail}</bdi></>}
          </Text>}
          {resume ? <Button full href="/dispatch?panel=areas">{t(s.resumeFirst)}</Button>
            : main && <Button full onClick={() => open(p, main.action, main.item?.issue)}>
              {t((main.action === "resolveIssue" && problem?.actionLabel) || panelActionLabel(main.action) || actions[main.action])}
            </Button>}
        </Stack>}
        <Failure error={error} />
      </Stack>
      <Divider />
      {(driver || carrier) && <Person label={t(carrier ? s.carrier : s.driver)}
        name={t(driver?.name ?? state.settings.carrierName)} phone={driver?.phone} place={route}
        onSelect={onDriver && (() => onDriver(driverKey(p.assignee)))} />}
      <Person label={t(s.buyer)} name={say(buyer.name)} href={buyerUrl(p.id)} phone={buyer.phone} place={place}
        map={{ pin: buyer.mapPin, place }} />
      {shop && <Person label={t(s.shop)} name={t(shop.name)} href={shopUrl(shop.id)} phone={shop.phone} place={t(shop.address)} />}
      <Stack gap={3} className="p-4">
        <BuyerPayment parcel={p} />
        <Disclosure title={t(s.tracking)}>
          <PackagePhotoTrack parcel={p} />
        </Disclosure>
      </Stack>
      {dialog}
    </>
  );
}
