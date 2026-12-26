"use client";

import { Money, PhoneLink, useParcelOptions } from "@/components";
import { screens } from "@/components/strings";
import type { Parcel } from "@/domain";
import { questionId } from "@/domain/conversations";
import { buyerProfileFor, shopProfileFor, type Profile } from "@/domain/people";
import { dispatchLine } from "@/features/dispatch/shared";
import { change, useOffice } from "@/features/office/common";
import { ShopForm } from "@/features/office/ShopsScreen";
import { errorText, failureOwner, failureReason, formatDay, issueTopic, useLang, userStatus } from "@/i18n";
import { Avatar, Button, EmptyState, GroupedList, Ltr, Row, Stack, Tag, Text, Workspace, type LineGroup } from "@/ui";
import { Icon } from "@/ui/icons";
import { parcelLink } from "./links";
import { words } from "./strings";

type Target = { shopId: string } | { parcelId: string };

export function ProfileScreen(target: Target) {
  const { t, say, state, actor, now, allowed, params, panel } = useOffice();
  const dispatch = allowed("assignParcels");
  const profile = "shopId" in target ? shopProfileFor(state, actor, target.shopId, now)
    : buyerProfileFor(state, actor, target.parcelId, now);
  const back = "parcelId" in target ? { href: parcelLink(target.parcelId, dispatch), label: t(screens.parcel) }
    : allowed("saveShop") ? { href: "/office/shops", label: t(screens.shops) }
    : { href: "/dispatch/parcels", label: t(screens.parcels) };
  if (!profile) return <Workspace title={back.label} back={back}><EmptyState title={t(errorText.not_found)} /></Workspace>;

  const name = profile.kind === "shop" ? t(profile.shop.name) : say(profile.buyer.name);
  const place = profile.kind === "shop" ? t(profile.shop.address) : t(profile.buyer.locality);
  const phone = profile.kind === "shop" ? profile.shop.phone : profile.buyer.phone;
  const editable = profile.kind === "shop" && profile.editable;
  const close = () => change({ edit: null }, true);
  const side = editable && params.has("edit")
    ? panel(profile.shop.id, name, <ShopForm shop={profile.shop} close={close} />, close) : undefined;
  return <Workspace title={name} back={back} side={side} actions={editable && !side &&
    <Button variant="secondary" onClick={() => change({ edit: "1" })}>{t(words.edit)}</Button>}>
    <Stack className="p-4" gap={3}>
      <Row className="justify-between">
        <Row gap={2}>
          <Avatar name={name} size="large" />
          <Stack gap={1}>
            <Text strong>{t(failureOwner[profile.kind])} · {place}</Text>
            {profile.kind === "shop" && <Text tone="muted"><bdi>{say(profile.shop.contactName)}</bdi></Text>}
          </Stack>
          {profile.kind === "shop" && profile.shop.status === "suspended" && <Tag tone="warn">{t(userStatus.suspended)}</Tag>}
        </Row>
        <PhoneLink phone={phone} />
      </Row>
      {profile.kind === "shop" && profile.owedAgorot !== undefined &&
        <Row gap={2}>
          <Text tone="muted">{t(profile.owedAgorot < 0 ? words.deduction : words.waiting)}</Text>
          <Money agorot={Math.abs(profile.owedAgorot)} />
        </Row>}
      {profile.kind === "buyer" && <Stack gap={1}>
        <Row gap={2}>
          <Text tone="muted">{t(words.first)}</Text>
          <Text strong>{profile.delivered ? t(words.count, { first: profile.firstTry, total: profile.delivered }) : profile.firstTry}</Text>
        </Row>
        {!!profile.landmarks.length && <Row gap={2}>
          <Text tone="muted">{t(words.landmarks)}</Text>
          <bdi>{profile.landmarks.map(say).join(" · ")}</bdi>
        </Row>}
      </Stack>}
    </Stack>
    <Activity profile={profile} dispatch={dispatch} />
  </Workspace>;
}

function Activity({ profile, dispatch }: { profile: Profile; dispatch: boolean }) {
  const { lang, t, say } = useLang();
  const options = useParcelOptions();
  const line = (p: Parcel) => dispatchLine(p, {
    ...options, late: profile.late.has(p.id), href: parcelLink(p.id, dispatch),
  });
  const groups: LineGroup[] = [];
  if (profile.open.length) groups.push({
    key: "open", title: t(words.open), count: profile.open.length, lines: profile.open.map(line),
  });
  const pending = [
    ...profile.questions.map(i => ({
      key: i.id, href: "/messages?message=" + encodeURIComponent(questionId(i.id)),
      icon: <Icon name="message" />, title: <bdi>{say(i.note)}</bdi>, note: t(issueTopic[i.topic]),
      end: <Ltr>{i.parcelId}</Ltr>,
    })),
    ...profile.requests.map(request => ({
      key: request.kind + request.parcelId, href: parcelLink(request.parcelId, dispatch), icon: <Icon name="clock" />,
      title: request.day ? t(words.reschedule, { day: formatDay(request.day, lang) })
        : request.kind === "refused" ? t(failureReason.buyer_refused) : t(words.return),
      end: <Ltr>{request.parcelId}</Ltr>,
    })),
  ];
  if (pending.length) groups.push({ key: "questions", title: t(words.questions), count: pending.length, lines: pending });
  if (profile.past.length) groups.push({
    key: "past", title: t(words.past), count: profile.past.length, startsClosed: true, lines: profile.past.map(line),
  });
  return <>
    {!profile.open.length && <Text as="p" className="px-4 pb-4" tone="muted">{t(words.none)}</Text>}
    <GroupedList label={t(screens.parcels)} groups={groups} />
  </>;
}
