import { active, assigned, can, dispatchScope, has, shopOf } from "./access";
import { fail, required, type Handlers } from "./context";
import type { Actor, AppState, Text2, User } from "./types";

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
    if (own?.id === p.shopId && p.buyerToken) result.push({
      key: "customer:" + p.id, kind: "customer", name: p.buyer.name, parcelId: p.id,
      thread: "buyer:" + p.buyerToken, sender: "shop",
    });
  }
  for (const person of state.users) {
    if (person.id === me.id || person.status !== "active") continue;
    const other = shopOf(state, person);
    if (agent(me) && state.chats?.some(m => m.thread === "support:" + person.id)) {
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

export function chatsFor(state: AppState, actor: Actor) {
  return contacts(state, actor).map(({ thread, sender, ...contact }) => {
    const messages = (state.chats ?? []).filter(m => m.thread === thread)
      .map(({ id, text, at, sender: from }) => ({ id, text, at, mine: from === sender }));
    return { ...contact, messages };
  }).sort((a, b) => (b.messages.at(-1)?.at ?? "").localeCompare(a.messages.at(-1)?.at ?? ""));
}

export const sendChat: Handlers["sendChat"] = (ctx, command) => {
  const actor: Actor = "roles" in ctx.actor ? { kind: "user", userId: ctx.actor.id }
    : { kind: "buyer", token: ctx.actor.buyerToken };
  const target = contacts(ctx.state, actor).find(c => c.key === command.contact);
  if (!target) return fail("not_allowed");
  const text = required(command.text, "text");
  if (text.length > 1000) return fail("missing_field", "text");
  (ctx.state.chats ??= []).push({ id: ctx.env.newId(), thread: target.thread,
    sender: target.sender, text, at: ctx.at });
  ctx.audit(actor.kind === "buyer" ? "parcel" : "user", ctx.actor.id);
};
