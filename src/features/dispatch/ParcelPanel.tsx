"use client";

import {
  Disclosure, HolderText, MapLink, NextStepText, ParcelStateIcon, ParcelTrack, PersonLinks, WindowText,
  parcelLine, useParcelOptions,
} from "@/components";
import { updateText } from "@/components/ParcelTrack";
import { driverAvatar, duration } from "@/components/parcelLine";
import {
  dayOf, driversFor, exceptionsFor, nextStep, shopsFor, trackFor, type NextStep, type Parcel,
} from "@/domain";
import { formatRelative, runTiming } from "@/i18n";
import { Avatar, Button, Divider, Facts, Line, Ltr, Menu, Row, Stack, Tag, Text } from "@/ui";
import { Icon } from "@/ui/icons";
import { problem } from "./ExceptionsScreen";
import { driverKey } from "./model";
import { actions, useParcelAction, visibleActions } from "./ParcelActions";
import { firstTrouble, mainAction } from "./panel";
import { Failure, OpenParcel, useDispatch } from "./shared";
import { s } from "./strings";

// Steps the driver or the carrier takes. Everything else waits for dispatch.
const theirs: NextStep[] = ["pick_up", "to_hub", "start_delivery", "deliver", "hand_back"];

/** One parcel beside a list or the map: what it is, where it is, whether it
 * is on time and the one thing to do next. The rest is on the parcel's page. */
export function ParcelPanel({ parcel: p, onDriver }: { parcel: Parcel; onDriver?: (key: string) => void }) {
  const { state, actor, t, lang, now, allowed } = useDispatch();
  const { dialog, error, open } = useParcelAction();
  const options = useParcelOptions();
  const shop = shopsFor(state, actor).find(shop => shop.id === p.shopId);
  const driver = driversFor(state, actor).find(d => d.id === driverKey(p.assignee));
  const paused = !!state.areas.find(area => area.id === p.buyer.areaId)?.paused;
  const exceptions = exceptionsFor(state, actor, now).filter(item => item.parcel.id === p.id);
  const available = visibleActions(p, allowed, paused);
  const main = mainAction(p, exceptions, available, allowed("resolveIssue"));
  const other = available.filter(action => action !== main?.action);
  const late = exceptions.some(item => item.kind === "late");
  const trouble = firstTrouble(p, exceptions);
  const reason = trouble && problem(trouble);
  const update = p.history.findLast(e => e.update);
  const said = update?.update && dayOf(new Date(update.at)) === dayOf(now) ? update : undefined;
  const step = nextStep(p);
  const carrier = p.assignee?.kind === "carrier";
  const hubMinutes = p.holder.kind === "hub"
    ? Math.max(0, Math.floor((now.getTime() - Date.parse(p.holderSince)) / 60_000)) : null;
  const { buyer } = p;
  const resume = paused && p.hold?.reason === "area_paused";
  // The same rule as the No driver filter: open, checked, and nobody to carry it.
  const free = !p.assignee && step !== "none" && p.status !== "submitted";

  return (
    <>
      <Stack gap={4} className="p-4 lg:pt-2">
        {/* A phone shows the code in the page header, so the contents lead this row there. */}
        <Row gap={2} className="justify-between lg:ps-9">
          <Text strong className="hidden lg:inline"><Ltr>{p.id}</Ltr></Text>
          <Text as="h3" strong size="lead" className="min-w-0 flex-1 lg:hidden"><bdi>{p.contents}</bdi></Text>
          <Row gap={1}>
            <OpenParcel parcel={p} />
            {other.length > 0 && <Menu label={t(s.moreActions)} trigger={<Icon name="more" />}
              items={other.map(action => ({ key: action, title: t(actions[action]), onChoose: () => open(p, action) }))} />}
          </Row>
        </Row>
        <Stack gap={2}>
          <Text as="h3" strong size="lead" className="hidden lg:block"><bdi>{p.contents}</bdi></Text>
          <Row gap={2}>
            <ParcelStateIcon parcel={p} />
            <Text strong><HolderText parcel={p} /></Text>
            {free && <Tag>{t(s.noDriver)}</Tag>}
            {late && <Tag tone="warn">{t(runTiming.late)}</Tag>}
            {reason && reason.reason !== runTiming.late && <Tag tone="bad">{t(reason.reason)}</Tag>}
            {hubMinutes !== null && <Tag>{duration(hubMinutes, lang)}</Tag>}
          </Row>
          {reason?.detail && <Text><bdi>{reason.detail}</bdi></Text>}
          {said?.update && (
            <Text tone="muted">{updateText(said.update, lang)} · {formatRelative(said.at, now, lang, "short")}</Text>
          )}
        </Stack>
        {resume ? <Button variant="primary" full href="/dispatch?panel=areas">{t(s.resumeFirst)}</Button>
          : main && <Button variant="primary" full onClick={() => open(p, main.action, main.item?.issue)}>
            {t(actions[main.action])}
          </Button>}
        <Failure error={error} />
      </Stack>
      <Divider />
      {(driver || carrier) && (
        <Line stacked icon={driver ? driverAvatar(driver, lang) : <Avatar name={t(state.settings.carrierName)} />}
          title={driver ? t(driver.name) : t(state.settings.carrierName)}
          note={theirs.includes(step) ? <NextStepText parcel={p} /> : t(driver ? s.driver : s.carrier)}
          onSelect={onDriver && (() => onDriver(driverKey(p.assignee)))}
          action={driver?.phone ? <PersonLinks phone={driver.phone} /> : undefined} />
      )}
      <Line stacked icon={<Icon name="user" />} title={<bdi>{buyer.name}</bdi>}
        note={<>{t(buyer.locality)} · <bdi>{buyer.landmark}</bdi></>}
        action={<Row gap={1}>
          <PersonLinks phone={buyer.phone} />
          <MapLink compact pin={buyer.mapPin} place={[t(buyer.locality), buyer.landmark].join(", ")} />
        </Row>} />
      {shop && <Line stacked icon={<Icon name="shop" />} title={t(shop.name)} note={t(shop.address)}
        action={<PersonLinks phone={shop.phone} />} />}
      <Stack gap={2} className="p-4">
        <Facts items={[
          { key: "window", label: t(s.window), value: <WindowText window={p.window} /> },
          { key: "collect", label: t(s.collect), value: parcelLine(p, options).end },
        ]} />
        <Disclosure title={t(s.tracking)}>
          <ParcelTrack events={trackFor(state, actor, p.id)} parcelStatus={p.status} />
        </Disclosure>
      </Stack>
      {dialog}
    </>
  );
}
