"use client";

import { useState } from "react";
import {
  HolderText, HoldPill, MapLink, Money, NextStepText, ParcelStatusPill, ParcelTrack, PhoneLink, When, WindowText,
} from "@/components";
import { updateText } from "@/components/ParcelTrack";
import { driversFor, exceptionsFor, issuesFor, parcelFor, shopsFor, trackFor, type Parcel } from "@/domain";
import { failureOwner, failureReason, formatDay, issueTopic, parcelSize, paymentType, runTiming, useLang } from "@/i18n";
import {
  Button, Divider, EmptyState, Facts, Grid, Ltr, Menu, Row, Section, Stack, Tag, Text, TextInput, Workspace, useToast,
} from "@/ui";
import { Icon } from "@/ui/icons";
import { actions, useParcelAction, visibleActions } from "./ParcelActions";
import { ParcelRecords } from "./ParcelRecords";
import { Failure, OpenParcel, useDispatch } from "./shared";
import { driverKey } from "./model";
import { s } from "./strings";

export function ParcelScreen({ id }: { id: string }) {
  const { state, actor, t } = useDispatch();
  const parcel = parcelFor(state, actor, id);
  return (
    <Workspace width="reading" title={<Ltr>{id}</Ltr>} back={{ href: "/dispatch/parcels", label: t(s.parcels) }}>
      {parcel ? <ParcelDetails key={id} parcel={parcel} /> : <EmptyState title={t(s.missing)} />}
    </Workspace>
  );
}

export function ParcelDetails({ parcel: p, panel = false }: { parcel: Parcel; panel?: boolean }) {
  const { state, actor, t, lang, now, allowed } = useDispatch();
  const { dialog, error, open } = useParcelAction();
  const shop = shopsFor(state, actor).find(shop => shop.id === p.shopId);
  const driver = driversFor(state, actor).find(d => d.id === driverKey(p.assignee));
  const issues = issuesFor(state, actor).filter(issue => issue.parcelId === p.id);
  const paused = !!state.areas.find(area => area.id === p.buyer.areaId)?.paused;
  const late = exceptionsFor(state, actor, now).some(item => item.kind === "late" && item.parcel.id === p.id);
  const update = p.history.findLast(e => e.update);
  const available = visibleActions(p, allowed, paused);
  const main = available.find(a => a === "liftHold" || a === "confirmParcel" || a === "scheduleRetry")
    ?? (p.returnRequest && available.includes("startReturn") ? "startReturn" : undefined)
    ?? (available.includes("assignParcels") ? "assignParcels" : available[0]);
  const other = available.filter(action => action !== main);
  const reply = p.buyerReply;
  const buyer = p.buyer;
  const assigned = driver ? t(driver.name) : p.assignee?.kind === "carrier" ? t(state.settings.carrierName) : t(s.noDriver);

  return (
    <Stack gap={5} className={panel ? "p-4" : undefined}>
      {panel && <Row className="justify-end"><Ltr className="hidden lg:inline">{p.id}</Ltr><OpenParcel parcel={p} /></Row>}
      <Stack gap={2}>
        <Row>
          <Text strong size="lead"><bdi>{p.contents}</bdi></Text>
          <ParcelStatusPill status={p.status} />
          <HoldPill hold={p.hold} />
          {late && <Tag tone="warn">{t(runTiming.late)}</Tag>}
        </Row>
        {p.hold?.note && <bdi>{p.hold.note}</bdi>}
        {p.hold?.reason === "area_paused" && paused &&
          <Button variant="quiet" href="/dispatch?panel=areas">{t(s.resumeFirst)}</Button>}
        {p.returnRequest && <Text>{t(s.returnRequested)} · <bdi>{p.returnRequest.reason}</bdi></Text>}
        {p.attempts.map(attempt => (
          <Row gap={2} key={attempt.at}>
            <Text tone="bad">{t(failureReason[attempt.reason])}</Text>
            <Text>{t(failureOwner[attempt.owner])}</Text><bdi>{attempt.note}</bdi>
            <When at={attempt.at} />
          </Row>
        ))}
        <Facts items={[
          { key: "holder", label: t(s.holder), value: <HolderText parcel={p} /> },
          { key: "next", label: t(s.nextStep), value: <NextStepText parcel={p} /> },
          { key: "window", label: t(s.window), value: <WindowText window={p.window} /> },
          { key: "driver", label: t(s.driver), value: assigned },
          ...(update?.update ? [{ key: "latest", label: t(s.latest), value:
            <>{updateText(update.update, lang)} · <When at={update.at} relative /></> }] : []),
          { key: "due", label: t(paymentType[p.payment]), value: <Money agorot={p.amountDueAgorot} /> },
        ]} />
        <Row gap={2} className="mt-2">
          {main && <Button variant={panel ? "secondary" : "primary"} onClick={() => open(p, main)}>{t(actions[main])}</Button>}
          {other.slice(0, panel ? 1 : other.length).map(action => (
            <Button key={action} variant="secondary" onClick={() => open(p, action)}>{t(actions[action])}</Button>
          ))}
          {panel && other.length > 1 && <Menu label={t(s.more)} trigger={<Icon name="more" />}
            items={other.slice(1).map(action => ({ key: action, title: t(actions[action]), onChoose: () => open(p, action) }))} />}
        </Row>
        <Failure error={error} />
      </Stack>
      <Divider />
      <Grid gap={5} min={270}>
        <Stack gap={2}>
          <Text strong>{t(s.buyer)} · <bdi>{buyer.name}</bdi></Text>
          <Text>{t(buyer.locality)} · <bdi>{buyer.landmark}</bdi></Text>
          <Row gap={2}>
            <PhoneLink phone={buyer.phone} />
            <MapLink pin={buyer.mapPin} place={[t(buyer.locality), buyer.landmark].join(", ")} />
          </Row>
          <Text tone="muted">{t(s.reply)}</Text>
          <Row gap={2}>
            {reply.state === "waiting" ? t(s.waiting) : reply.state === "confirmed" ? t(s.confirmed)
              : reply.state === "refused" ? <>{t(failureReason.buyer_refused)} · <bdi>{reply.reason}</bdi></>
              : <>{t(s.reschedule)} · {formatDay(reply.preferredDay, lang)} <bdi>{reply.note}</bdi></>}
            {reply.state !== "waiting" && <When at={reply.at} />}
          </Row>
          {p.buyerToken && <BuyerLink token={p.buyerToken} />}
        </Stack>
        {shop && (
          <Stack gap={2}>
            <Text strong>{t(s.shop)} · {t(shop.name)}</Text>
            <Text><bdi>{shop.contactName}</bdi> · {t(shop.address)}</Text>
            <Row gap={2}><PhoneLink phone={shop.phone} /><MapLink pin={shop.at} place={t(shop.address)} /></Row>
            <Facts items={[
              { key: "invoice", label: t(s.invoice), value: <Ltr>{p.invoiceNumber}</Ltr> },
              { key: "size", label: t(s.size), value: t(parcelSize[p.size]) },
              { key: "fee", label: t(s.fee), value: <Money agorot={p.feeAgorot} /> },
              ...(p.returnFeeAgorot ? [{ key: "return", label: t(s.returnFee), value: <Money agorot={p.returnFeeAgorot} /> }] : []),
            ]} />
          </Stack>
        )}
      </Grid>
      {issues.length > 0 && <Section title={t(s.issues)}>
        {issues.map(issue => (
          <Stack key={issue.id} gap={1}>
            <Row>
              <Text strong>{t(s[issue.kind])} · {t(issueTopic[issue.topic])}</Text>
              <When at={issue.openedAt} />
              {issue.status === "open" && allowed("resolveIssue") &&
                <Button variant="secondary" onClick={() => open(p, "resolveIssue", issue)}>{t(s.resolve)}</Button>}
            </Row>
            <bdi>{issue.note}</bdi>
            {issue.resolution && <Text tone="good">{t(s.resolution)} · <bdi>{issue.resolution}</bdi></Text>}
          </Stack>
        ))}
      </Section>}
      <Divider />
      <ParcelTrack events={trackFor(state, actor, p.id)} parcelStatus={p.status} />
      <ParcelRecords parcel={p} />
      {dialog}
    </Stack>
  );
}

function BuyerLink({ token }: { token: string }) {
  const { t } = useLang();
  const toast = useToast();
  const href = "/b/" + encodeURIComponent(token);
  const [manual, setManual] = useState(false);
  const url = new URL(href, window.location.origin).href;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast(t(s.copied), "good");
    } catch {
      setManual(true);
    }
  }
  return (
    <Stack gap={1}>
      <Text tone="muted">{t(s.privateLink)}</Text>
      <TextInput value={url} readOnly dir="ltr" aria-label={t(s.privateLink)} onFocus={e => e.target.select()} />
      <Row gap={1}>
        <Button href={href} target="_blank" rel="noopener noreferrer" variant="secondary">{t(s.buyerPage)}</Button>
        <Button variant="quiet" onClick={copy}>{t(s.copy)}</Button>
      </Row>
      {manual && <Text role="status" tone="muted">{t(s.manualCopy)}</Text>}
    </Stack>
  );
}
