"use client";

import { sayText } from "@/domain/demoText";
import { useActor, useAppState, useCurrentUser, useNow } from "@/data";
import {
  balanceOf, dayOf, driversFor, shopsFor, type DayBoard, type Lang,
  type Parcel, type ParcelStatus, type Shop, type Text2, type User,
} from "@/domain";
import {
  failureReason, formatDay, holdReason, parcelStatus, runTiming, shopLabelText, translate, useLang,
} from "@/i18n";
import { Avatar, EmptyAvatar, Ltr, StateIcon, Tag, type LineProps, type StateShape } from "@/ui";
import { Money } from "./format";
import { screens, words } from "./strings";

const shapes: Record<ParcelStatus, StateShape> = {
  submitted: "dashed", confirmed: "empty", picked_up: "moving", out_for_delivery: "moving",
  delivered: "done", attempt_failed: "stopped", returning: "back", returned: "closed", cancelled: "closed",
};

function stateIcon(parcel: Parcel, lang: Lang) {
  const hub = parcel.status === "picked_up" && parcel.holder.kind === "hub";
  const shape = parcel.hold ? "stopped" : hub ? "third" : shapes[parcel.status];
  const label = parcel.hold ? shopLabelText.on_hold : hub ? screens.hub : parcelStatus[parcel.status];
  return <StateIcon shape={shape} label={label[lang]} />;
}

export function ParcelStateIcon({ parcel }: { parcel: Parcel }) {
  return stateIcon(parcel, useLang().lang);
}

// The same person keeps the same hue in either language and in every view.
export function driverAvatar(user: Pick<User, "id" | "name">, lang: Lang, size: "large" | "small" = "small") {
  const hues = [1, 2, 3, 4, 5, 6] as const;
  const number = user.id.match(/-(\d+)$/)?.[1];
  const hue = number ? Math.max(0, Number(number) - 1) % hues.length
    : Array.from(user.id).reduce((n, char) => (n + char.charCodeAt(0)) % hues.length, 0);
  return <Avatar name={user.name[lang]} hue={hues[hue]} size={size} />;
}

export type ParcelLineOptions = Pick<LineProps, "href" | "onSelect" | "check" | "selected" | "action"> & {
  lang: Lang;
  now: Date;
  shops?: readonly Pick<Shop, "id" | "name">[];
  drivers?: readonly Pick<User, "id" | "name">[];
  late?: boolean;
  shop?: boolean;
};

/** Call once above a list, then pass the result to each parcelLine. */
export function useParcelOptions(): ParcelLineOptions {
  const state = useAppState();
  const actor = useActor();
  const self = useCurrentUser();
  const { lang } = useLang();
  const now = useNow();
  const drivers = driversFor(state, actor);
  return {
    now, lang, drivers: self?.roles.includes("driver") && !drivers.length ? [self] : drivers,
    shops: shopsFor(state, actor),
    shop: self?.roles.includes("merchant"),
  };
}

export function duration(minutes: number, lang: Lang) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [
    hours && translate(words.durationHours, lang, { count: hours }),
    (rest || !hours) && translate(words.durationMinutes, lang, { count: rest }),
  ].filter(Boolean).join(" ");
}

function lineWindow(parcel: Parcel, now: Date, lang: Lang) {
  const last = parcel.attempts.at(-1);
  if (parcel.status === "attempt_failed" && last) return failureReason[last.reason][lang];
  const window = parcel.window;
  if (!window) return words.windowPending[lang];
  const day = dayOf(now);
  const offset = Date.parse(window.day) - Date.parse(day);
  if (offset === 86_400_000) return words.tomorrow[lang];
  if (offset !== 0) return formatDay(window.day, lang);
  const short = (time: string) => time.replace(/:00$/, "");
  return <Ltr>{short(window.from)}–{short(window.to)}</Ltr>;
}

/** Pass only permission-scoped reads. The row is independent of any particular workspace. */
export function parcelLine(parcel: Parcel, options: ParcelLineOptions): LineProps {
  const { lang, now, shops, drivers, late, shop, ...interaction } = options;
  const tags = [];
  if (late) tags.push(<Tag key="late" tone="warn">{runTiming.late[lang]}</Tag>);
  if (parcel.holder.kind === "hub") {
    const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(parcel.holderSince)) / 60_000));
    tags.push(<Tag key="hub">{translate(words.atHubFor, lang, { time: duration(minutes, lang) })}</Tag>);
  }
  if (parcel.hold) tags.push(<Tag key="hold" tone="bad">{holdReason[parcel.hold.reason][lang]}</Tag>);

  const assigned = parcel.assignee;
  const driver = assigned?.kind === "driver" && drivers?.find(d => d.id === assigned.userId);
  const { balanceAgorot, waivedAgorot } = balanceOf(parcel);
  const closed = ["returning", "returned", "cancelled"].includes(parcel.status);
  const settled = parcel.money === "refunded" ? words.refunded : waivedAgorot ? words.waived : words.paid;
  return {
    ...interaction,
    icon: stateIcon(parcel, lang),
    id: <Ltr>{parcel.id}</Ltr>,
    title: <bdi>{sayText(parcel.contents, lang)}</bdi>,
    note: shops?.find(s => s.id === parcel.shopId)?.name[lang],
    tags: tags.length ? tags : undefined,
    meta: [{ key: "town", value: parcel.buyer.locality[lang], width: 78, phone: true }],
    endNote: lineWindow(parcel, now, lang),
    end: closed ? words.unknown[lang] : balanceAgorot ? <Money agorot={balanceAgorot} /> : settled[lang],
    person: shop ? undefined : driver ? driverAvatar(driver, lang)
      : assigned?.kind === "carrier" ? <Avatar name={words.carrier[lang]} />
      : <EmptyAvatar label={words.noDriver[lang]} />,
  };
}

type ParcelGroup = {
  key: string; title: Text2; shape: StateShape; parcels: Parcel[];
};

/** Collected parcels are already moving, even before their first hub scan. */
export function parcelGroups(board: DayBoard): ParcelGroup[] {
  const groups: ParcelGroup[] = [
    { key: "toCheck", title: words.toCheck, shape: "dashed", parcels: board.toCheck },
    { key: "onTheWay", title: runTiming.on_time, shape: "moving", parcels: [...board.onTheWay, ...board.collected] },
    { key: "atHub", title: screens.hub, shape: "third", parcels: board.atHub.map(row => row.parcel) },
    { key: "toPickUp", title: words.toPickUp, shape: "empty", parcels: board.toPickUp },
    { key: "problems", title: screens.exceptions, shape: "stopped", parcels: board.problems },
    { key: "delivered", title: words.delivered, shape: "done", parcels: board.delivered },
  ];
  return board.toCheck.length ? groups : groups.slice(1);
}
