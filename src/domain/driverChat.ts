import { active, assigned, can, has } from "./access";
import { fail, type Context } from "./context";
import { deliveryLocation, driverKey, driverThread as threadOf } from "./deliveryPin";
import { buyerForDriver } from "./reads";
import { maskMessage } from "./redaction";
import { isOpen } from "./rules";
import type { Actor, AppState, DriverUpdate, Id, IsoTime, LatLng, Parcel, Text2, User, Vehicle } from "./types";

/** One side of the chat between a recipient and the driver who has their parcel.
 *  It is all their screens need. No phone, last name, staff ID or private link. */
export interface DriverChat {
  /** For sendChat and readChat. It changes with the driver, so a message typed for one never goes to the next. */
  key: string;
  /** Who is on the other side. */
  kind: "driver" | "recipient";
  parcelId: Id;
  /** The driver's first name, or the recipient's name while the job needs it. */
  name?: Text2 | string;
  /** The driver's. */
  vehicle?: Vehicle;
  /** Can be read, not answered. */
  closed: boolean;
  unread: number;
  /** The live destination, separate from the markers in the conversation history. */
  location?: { town: Text2; start: LatLng; pin?: LatLng };
  messages: {
    id: Id; text: string; at: IsoTime; update?: DriverUpdate; mine: boolean;
    locationRequested?: boolean; locationShared?: boolean;
  }[];
}

/** The copy of the data behind one person's screens. Fill in `driverChats` from the
 *  full data before taking out accounts, private links and other people's messages. */
export type ScreenState = AppState & { driverChats?: DriverChat[] };

// A driver who cancels the pickup is out. One whose shop cancels the shipment can still read what was said.
const drives = (p: Parcel, driverId: string) =>
  (p.status !== "submitted" && assigned(p, driverId)) || (p.status === "cancelled" && p.lastDriver === driverId);

// They may write until the parcel is delivered, returned or cancelled.
const closed = (p: Parcel, driver: User) => !isOpen(p) || driver.status !== "active" || !has(driver, "driver");

// Abd al-Rahman and Abu Omar are first names. Half of one would be wrong.
const first = /^(?:(?:abd|abd[ue]l)\s+(?:[ae]l\s+)?|(?:abu|umm?|عبد|[أا]بو|[أا]م)\s+)?\S+/i;
export function firstName({ en, ar }: Text2): Text2 {
  const cut = (name: string) => name.trim().match(first)?.[0] ?? "";
  return { en: cut(en), ar: cut(ar) };
}

type Pair = Omit<DriverChat, "unread" | "messages"> & { thread: string; sender: string };

/** Who may write to whom, from the full data. Commands go by this and never by a copy. */
export function pairsFor(state: AppState, actor: Actor): Pair[] {
  if (!can(state, actor, "sendChat")) return [];
  if (actor.kind === "buyer") {
    const p = state.parcels.find(p => p.buyerToken === actor.token)!;
    const driver = state.users.find(u => drives(p, u.id));
    if (!driver) return [];
    const { name, vehicle } = driver;
    return [{ key: driverKey(state, p, driver.id), kind: "driver", parcelId: p.id, name: firstName(name),
      ...(p.buyer.general && { location: deliveryLocation(state, p) }),
      vehicle: vehicle && { kind: vehicle.kind, name: vehicle.name, plate: vehicle.plate },
      closed: closed(p, driver), thread: threadOf(p, driver.id), sender: "buyer" }];
  }
  const me = active(state, actor)!;
  return state.parcels.filter(p => p.buyerToken && drives(p, me.id)).map(p => ({
    key: "recipient:" + p.id, kind: "recipient", parcelId: p.id, name: buyerForDriver(p, me.id).name || undefined,
    ...(p.buyer.general && { location: deliveryLocation(state, p) }),
    closed: closed(p, me), thread: threadOf(p, me.id), sender: me.id,
  }));
}

/** The one place screens read these chats from, and the driver on the recipient's card.
 *  Older chats could hold a phone number, so they are cleaned again here. */
export function driverChatsFor(state: ScreenState, actor: Actor): DriverChat[] {
  return state.driverChats ?? pairsFor(state, actor).map(({ thread, sender, ...pair }) => {
    const log = state.chats?.filter(m => m.thread === thread) ?? [];
    return { ...pair, unread: log.filter(m => m.sender !== sender && !m.seen).length,
      messages: log.map(({ id, text, at, update, sender: from, locationRequested, deliveryPin }) =>
        ({ id, text: maskMessage(text), at, update, mine: from === sender, ...(locationRequested && { locationRequested }),
          ...(deliveryPin && { locationShared: true }) })) };
  }).filter(c => !c.closed || c.messages.length);
}

export function checkUpdate({ kind, minutesLate }: DriverUpdate) {
  if (kind === "running_late" && ![15, 30, 60].includes(minutesLate ?? 0)) fail("missing_field", "minutesLate");
}

// Everything below runs as the driver.
const chat = (ctx: Context, p: Parcel) => ctx.state.chats?.filter(m => m.thread === threadOf(p, ctx.by)) ?? [];
const justNow = (ctx: Context, at: string) => !!at && Date.parse(ctx.at) - Date.parse(at) < 120_000;

export function requestLocation(ctx: Context, p: Parcel) {
  const location = deliveryLocation(ctx.state, p);
  if (!location || location.pin) fail("wrong_status");
  if (chat(ctx, p).some(m => m.locationRequested && justNow(ctx, m.at))) {
    ctx.ignored = true;
    return;
  }
  tellRecipient(ctx, p);
  (ctx.state.chats ??= []).push({ id: ctx.env.newId(), thread: threadOf(p, ctx.by),
    sender: ctx.by, text: "", at: ctx.at, locationRequested: true });
}

/** Saves a ready-made update by kind, so each side reads it in their own language. False for a second tap. */
export function addUpdate(ctx: Context, p: Parcel, { kind, minutesLate }: DriverUpdate) {
  if (chat(ctx, p).some(m => justNow(ctx, m.at) && m.update?.kind === kind && m.update.minutesLate === minutesLate)) return false;
  (ctx.state.chats ??= []).push({ id: ctx.env.newId(), thread: threadOf(p, ctx.by), sender: ctx.by,
    text: "", update: { kind, minutesLate }, at: ctx.at });
  return true;
}

/** An update to the whole route also answers those who wrote. The others see it in tracking. */
export function shareUpdate(ctx: Context, p: Parcel, update: DriverUpdate) {
  if (chat(ctx, p).length) addUpdate(ctx, p, update);
}

/** The recipient may have closed the page. One simulated notice is enough until they
 *  come back, and none is needed while they are in the chat. It never quotes the chat. */
export function tellRecipient(ctx: Context, p: Parcel) {
  const here = chat(ctx, p).reduce((last, m) => {
    const at = m.sender === "buyer" ? m.at : m.seen ?? "";
    return at > last ? at : last;
  }, "");
  const told = ctx.state.messages.some(m => m.template === "driver_message_buyer" &&
    m.link === "/b/" + p.buyerToken && m.at > here);
  if (!told && !justNow(ctx, here)) ctx.notify(p, "driver_message_buyer", "buyer");
}
