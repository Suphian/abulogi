import { active, assigned, can, dispatchScope, has, shopOf } from "./access";
import { fail, required, type Context, type Handlers } from "./context";
import { driver } from "./driver";
import { addUpdate, checkUpdate, driverChatsFor, pairsFor, requestLocation, tellRecipient, type DriverChat } from "./driverChat";
import { maskMessage, privateText } from "./redaction";
import type { Actor, AppState, DriverUpdate, Parcel, Text2, User } from "./types";

type Contact = {
  key: string;
  kind: "team" | "driver" | "merchant" | "customer" | "support" | "request";
  name?: Text2 | string;
  parcelId?: string;
};

const staff = (u: User) => has(u, "owner", "dispatcher", "admin", "finance", "payout_approver");
const agent = (u: User) => has(u, "owner") || (has(u, "dispatcher") && !u.areaIds?.length);

// Internal thread identifiers never leave the domain. In particular, changing
// a buyer link starts a fresh conversation even if the parcel ID stays the same.
function contacts(state: AppState, actor: Actor) {
  const result: (Contact & { thread: string; sender: string })[] = [];
  if (!can(state, actor, "sendChat")) return result;
  if (actor.kind === "buyer") {
    const p = state.parcels.find(p => p.buyerToken === actor.token);
    const shop = state.shops.find(s => s.id === p?.shopId && s.status === "active");
    if (p && shop) result.push({ key: "shop", kind: "merchant", name: shop.name, parcelId: p.id,
      thread: "buyer:" + p.buyerToken, sender: "buyer" });
    return result;
  }
  const me = active(state, actor)!;
  const own = shopOf(state, me);
  if (!agent(me)) result.push({ key: "support", kind: "support", thread: "support:" + me.id, sender: me.id });
  for (const p of state.parcels) {
    if (own?.id === p.shopId && (p.buyerToken || "myCalls" in state)) result.push({
      key: "customer:" + p.id, kind: "customer", name: p.buyer.name, parcelId: p.id,
      thread: "buyer:" + p.buyerToken, sender: "shop",
    });
  }
  for (const person of state.users) {
    if (person.id === me.id || person.status !== "active") continue;
    const other = shopOf(state, person);
    const prefix = "myCalls" in state ? "request:" : "support:";
    if (agent(me) && state.chats?.some(m => m.thread === prefix + person.id)) {
      result.push({ key: "request:" + person.id, kind: "request", name: person.name,
        thread: "support:" + person.id, sender: "support" });
    }
    const team = (staff(me) && staff(person)) || (own && own.id === other?.id);
    const shared = team || state.parcels.some(p =>
      (own?.id === p.shopId || dispatchScope(me, p.buyer.areaId)) && has(person, "driver") && assigned(p, person.id)
      || (other?.id === p.shopId || dispatchScope(person, p.buyer.areaId)) && has(me, "driver") && assigned(p, me.id)
      || own?.id === p.shopId && dispatchScope(person, p.buyer.areaId)
      || other?.id === p.shopId && dispatchScope(me, p.buyer.areaId));
    if (shared) result.push({ key: "user:" + person.id, name: person.name,
      kind: team || staff(person) ? "team" : other ? "merchant" : "driver",
      thread: JSON.stringify([me.id, person.id].sort()), sender: me.id });
  }
  return result;
}

// Replace token-bearing thread ids with this reader's public contact keys.
function chatMessages(state: AppState, list: ReturnType<typeof contacts>) {
  if (!state.chats?.length) return [];
  const keys = new Map(list.map(c => ["myCalls" in state ? c.key : c.thread, c.key]));
  return state.chats.flatMap(m => {
    const thread = keys.get(m.thread);
    return thread ? [{ ...m, thread, text: maskMessage(m.text) }] : [];
  });
}

export function scopeChats(state: AppState, actor: Actor) {
  return state.chats?.length ? chatMessages(state, contacts(state, actor)) : [];
}

export type Chat = Omit<Contact, "kind"> & Pick<DriverChat, "messages" | "location"> & Partial<Pick<DriverChat, "closed" | "unread">> &
  { kind: Contact["kind"] | DriverChat["kind"] };

export function chatsFor(state: AppState, actor: Actor): Chat[] {
  const list = contacts(state, actor);
  const log = chatMessages(state, list);
  const chats: Chat[] = list.map(({ key, kind, name, parcelId, sender }) => {
    const messages = log.filter(m => m.thread === key)
      .map(({ id, text, at, sender: from }) => ({ id, text, at, mine: from === sender }));
    return { key, kind, name, parcelId, messages };
  });
  return privateText(state, actor, [...chats, ...driverChatsFor(state, actor)]
    .sort((a, b) => (b.messages.at(-1)?.at ?? "").localeCompare(a.messages.at(-1)?.at ?? "")));
}

function reach(ctx: Context, key: string) {
  const actor: Actor = "roles" in ctx.actor ? { kind: "user", userId: ctx.actor.id }
    : { kind: "buyer", token: ctx.actor.buyerToken };
  const pair = pairsFor(ctx.state, actor).find(c => c.key === key);
  return pair ?? contacts(ctx.state, actor).find(c => c.key === key) ?? fail("not_allowed");
}

function answer(ctx: Context, p: Parcel, update: DriverUpdate) {
  checkUpdate(update);
  const moving = p.status === "picked_up" || p.status === "out_for_delivery";
  if (!moving) tellRecipient(ctx, p);
  if (!addUpdate(ctx, p, update)) ctx.ignored = true;
  else if (moving) {
    // On the road it's a real update, so tracking and dispatch get it too.
    driver.sendDriverUpdate(ctx, { type: "sendDriverUpdate", parcelIds: [p.id], update });
    // They may have it already. The person who asked still gets the answer.
    ctx.ignored = false;
  }
}

export const sendChat: Handlers["sendChat"] = (ctx, command) => {
  const target = reach(ctx, command.contact);
  if ("closed" in target && target.closed) return fail("wrong_status");
  ctx.audit("roles" in ctx.actor ? "user" : "parcel", ctx.actor.id);
  const stop = target.kind === "recipient" ? ctx.parcel(target.parcelId) : null;
  if (command.requestLocation) return stop ? requestLocation(ctx, stop) : fail("not_allowed");
  if (command.update) return stop ? answer(ctx, stop, command.update) : fail("not_allowed");
  const text = required(command.text, "text");
  if (text.length > 1000) return fail("missing_field", "text");
  if (stop) tellRecipient(ctx, stop);
  (ctx.state.chats ??= []).push({ id: ctx.env.newId(), thread: target.thread,
    sender: target.sender, text: maskMessage(text), at: ctx.at });
};

export const readChat: Handlers["readChat"] = (ctx, { contact }) => {
  const { thread, sender } = reach(ctx, contact);
  const unread = (ctx.state.chats ?? []).filter(m => m.thread === thread && m.sender !== sender && !m.seen);
  for (const message of unread) message.seen = ctx.at;
  if (!unread.length) ctx.ignored = true;
};
