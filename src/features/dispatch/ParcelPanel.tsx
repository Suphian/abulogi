"use client";

import { useState, type ReactNode } from "react";
import {
  ContactLinks, FragileMark, MapLink, Money, NextStepText, ParcelStatusPill, type Contact,
} from "@/components";
import { PackagePhoto, PackagePhotoTrack } from "@/components/PackagePhoto";
import { updateText } from "@/components/ParcelTrack";
import { placeLine, placeMap, placeText } from "@/components/PickupPlace";
import { paymentWords } from "@/components/strings";
import { driversFor, exceptionsFor, shopsFor, type LatLng, type Parcel } from "@/domain";
import { contactText } from "@/domain/identity";
import { buyerPayment } from "@/domain/money";
import { pickupOf } from "@/domain/pickups";
import { buyerUrl, shopUrl } from "@/features/people/links";
import { formatRelative, runTiming, useLang } from "@/i18n";
import { Button, Dialog, Divider, Facts, IconButton, Line, Ltr, Menu, Pill, Row, Section, Stack, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { driverKey } from "./model";
import { actions, useParcelAction, visibleActions } from "./ParcelActions";
import { actionFacts, holderName, lastDriverUpdate, mainAction, panelActionLabel, parcelTime } from "./panel";
import { Failure, OpenParcel, useDispatch } from "./shared";
import { panelWords as w, s } from "./strings";

function ParcelSummary({ parcel, late }: { parcel: Parcel; late: boolean }) {
  const { t, say } = useLang();
  return (
    <PackagePhoto parcel={parcel}>
      <Stack gap={1}>
        <Text as="h2" strong size="lead"><bdi>{say(parcel.contents) || t(w.notSet)}</bdi></Text>
        <Row gap={1}>
          <ParcelStatusPill status={parcel.status} />
          {late && <Pill tone="warn">{t(runTiming.late)}</Pill>}
          {parcel.fragile && <FragileMark />}
        </Row>
      </Stack>
    </PackagePhoto>
  );
}

const paymentLabels = { ...paymentWords, unpaid: w.unpaid, nothing_due: w.nothing_due, waived: w.waived };

function BuyerPayment({ parcel }: { parcel: Parcel }) {
  const { t } = useLang();
  const payment = buyerPayment(parcel);
  const status = payment.status;
  const tone = status === "paid" || status === "paid_to_shop" ? "good" : status === "part_paid" ? "warn" : "neutral";
  return <>
    <Pill tone={tone}>{t(paymentLabels[status])}</Pill>
    {payment.amount != null && <> <Money agorot={payment.amount} /></>}
    {status === "part_paid" && <> {t(w.of)} <Money agorot={payment.total} /></>}
  </>;
}

function ParcelFacts({ view, children }: { view: ParcelView; children?: ReactNode }) {
  const { state, now, t, lang } = useDispatch();
  const { parcel: p, shop, drivers } = view;
  const latest = lastDriverUpdate(p, now);
  const sender = latest && latest.by !== driverKey(p.assignee) && drivers.find(d => d.id === latest.by);
  return (
    <Section compact title={t(w.details)}>
      <Facts items={[
        { key: "holder", label: t(s.holder), value: holderName(p, shop ? t(shop.name) : "", drivers, state.settings, lang) },
        { key: "next", label: t(s.nextStep), value: <NextStepText parcel={p} /> },
        { key: "time", label: t(w.delivery), value: parcelTime(p, now, lang) },
        { key: "update", label: t(s.latest), value: latest?.update
          ? <>{sender && <>{t(sender.name)} · </>}{updateText(latest.update, lang)}
            <span className="hidden sm:inline"> · </span>
            <time className="block sm:inline-block" dateTime={latest.at}>{formatRelative(latest.at, now, lang, "short")}</time></>
          : t(w.none) },
        { key: "payment", label: t(w.payment), value: <BuyerPayment parcel={p} /> },
      ]} />
      {children}
    </Section>
  );
}

function Person({ label, name, place, contact = {}, map, href, onSelect }: {
  label: string; name: string; place?: string; contact?: Contact; href?: string; onSelect?: () => void;
  map?: { pin?: LatLng; place: string };
}) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const title = t(w.contact, { name });
  const reachable = !!contactText(contact);
  return (
    <>
      <Line stacked icon={<Text tone="muted">{label}</Text>}
        title={<bdi>{name}</bdi>} note={place && <bdi>{place}</bdi>}
        href={href} onSelect={onSelect}
        action={reachable && <IconButton icon={<Icon name="message" />} label={title}
          aria-haspopup="dialog" onClick={() => setOpen(true)} />} />
      {open && reachable && <Dialog open title={title} closeLabel={t(s.close)} onClose={() => setOpen(false)}>
        <Stack gap={2}>
          <ContactLinks contact={contact} chat />
          {map && <MapLink {...map} />}
        </Stack>
      </Dialog>}
    </>
  );
}

export function useParcelView(p: Parcel) {
  const { state, actor, now, allowed, t } = useDispatch();
  const form = useParcelAction();
  const shop = shopsFor(state, actor).find(shop => shop.id === p.shopId);
  const drivers = driversFor(state, actor);
  const paused = !!state.areas.find(area => area.id === p.buyer.areaId)?.paused;
  const exceptions = exceptionsFor(state, actor, now).filter(item => item.parcel.id === p.id);
  const available = visibleActions(p, allowed, paused);
  const main = mainAction(p, exceptions, available, allowed("resolveIssue"));
  const late = exceptions.some(item => item.kind === "late");
  const resume = paused && p.hold?.reason === "area_paused" && allowed("resumeArea");
  const action = resume ? "liftHold" : main?.action;
  const other = available.filter(a => a !== action).map(key => ({
    key, title: t(panelActionLabel(key) ?? actions[key]), onChoose: () => form.open(p, key),
  }));
  return { parcel: p, shop, drivers, action, item: main?.item, other, late, resume, ...form };
}

type ParcelView = ReturnType<typeof useParcelView>;

export function ParcelPanel({ parcel, onDriver }: { parcel: Parcel; onDriver?: (key: string) => void }) {
  const { t } = useLang();
  const view = useParcelView(parcel);
  return (
    <Stack gap={3} className="p-4 pt-2 pb-6">
      <Row gap={1} className="justify-between ps-10 -me-2 lg:ps-9 lg:me-0">
        <Text as="h2" strong>{t(s.parcel)} <Ltr>{parcel.id}</Ltr></Text>
        <Row gap={1}>
          <OpenParcel parcel={parcel} />
          {view.other.length > 0 && <Menu label={t(s.moreActions)} trigger={<Icon name="more" />} items={view.other} />}
        </Row>
      </Row>
      <ParcelSections view={view} onDriver={onDriver} />
    </Stack>
  );
}

/** The page expands the contact rows and keeps the menu actions below Details. */
export function ParcelSections({ view, onDriver, buyerDetails, shopDetails, children }: {
  view: ParcelView; onDriver?: (key: string) => void;
  buyerDetails?: ReactNode; shopDetails?: ReactNode; children?: ReactNode;
}) {
  const { state, t, lang, say } = useDispatch();
  const { parcel: p, shop, drivers, action, item, late, resume, open, error, dialog } = view;
  const issue = item?.issue;
  const resolve = issue && (issue.kind === "help" ? w.answer : w.closeClaim);
  const { buyer } = p;
  const place = [t(buyer.locality), say(buyer.landmark)].filter(Boolean).join(" · ");
  const origin = p.history.findLast(event => event.place &&
    (event.holder?.kind === "driver" || event.holder?.kind === "carrier" || event.holder?.kind === "hub"))?.place;
  const stop = pickupOf(state, p);
  const route = p.holder.kind === "shop" ? t(w.pickupAt, { place: placeLine(stop, t) })
    : origin ? t(w.from, { place: t(origin) }) : undefined;
  const key = driverKey(p.assignee);
  const driver = drivers.find(d => d.id === key);
  const assigned = driver || p.assignee?.kind === "carrier";
  return (
    <>
      <ParcelSummary parcel={p} late={late} />
      {action && <>
        <Divider />
        <Section compact title={t(w.action)}>
          <Facts items={actionFacts(p, action, item, t(shop?.name ?? s.shop), drivers, { state, lang, say })} />
          {resume ? <Button full href="/dispatch?panel=areas">{t(s.resumeFirst)}</Button>
            : <Button full onClick={() => open(p, action, issue)}>
              {t(resolve ?? panelActionLabel(action) ?? actions[action])}
            </Button>}
        </Section>
      </>}
      <Failure error={error} />
      <Divider />
      <ParcelFacts view={view}>{children}</ParcelFacts>
      <Divider />
      <Section compact title={t(w.people)}>
        <Stack gap={0}>
          <Person label={t(s.driver)} name={assigned ? t(driver?.name ?? state.settings.carrierName) : t(w.unassigned)}
            contact={driver && { phone: driver.phone, whatsapp: driver.whatsapp }} place={assigned ? route : undefined}
            href={assigned && !onDriver ? "/dispatch?driver=" + encodeURIComponent(key) : undefined}
            onSelect={assigned && onDriver ? () => onDriver(key) : undefined} />
          <Person label={t(s.buyer)} name={say(buyer.name) || t(w.notSet)} href={buyerUrl(p.id)} contact={buyer}
            place={buyerDetails ? undefined : place} map={{ pin: buyer.mapPin, place }} />
          {buyerDetails}
          <Person label={t(s.shop)} name={t(shop?.name ?? w.notSet)} href={shop && shopUrl(shop.id)}
            contact={shop} place={shopDetails ? undefined : placeText(stop, { t, say })} map={placeMap(stop, { t, say })} />
          {shopDetails}
        </Stack>
      </Section>
      <Divider />
      <Section compact title={t(s.tracking)}>
        <PackagePhotoTrack parcel={p} />
      </Section>
      {dialog}
    </>
  );
}
