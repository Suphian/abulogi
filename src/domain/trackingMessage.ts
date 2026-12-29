import { active, shopOf } from "./access";
import type { Context } from "./context";
import type { Actor, AppState, Buyer, Id, Message, Parcel } from "./types";

/** The first way to reach the recipient, out of the three a shop can give. */
export function trackingContact({ whatsapp, phone, email }: Pick<Buyer, "whatsapp" | "phone" | "email">) {
  if (whatsapp?.trim()) return { channel: "whatsapp", address: whatsapp } as const;
  if (phone?.trim()) return { channel: "sms", address: phone } as const;
  if (email?.trim()) return { channel: "email", address: email } as const;
  return null;
}

export type TrackingState = AppState & { sentTracking?: Record<Id, Message["channel"]> };

/** A shop needs the channel for its own shipment, never a copy of the private message. */
export function sentTracking(state: AppState, shopId: Id) {
  const links = new Map(state.parcels.filter(p => p.shopId === shopId).map(p => [p.id, linkFor(p)]));
  const sent: Record<Id, Message["channel"]> = {};
  for (const m of state.messages) {
    if (m.template === "tracking_buyer" && m.parcelId && m.link && links.get(m.parcelId) === m.link) {
      sent[m.parcelId] = m.channel;
    }
  }
  return sent;
}

const linkFor = (p: Parcel) => "/b/" + p.buyerToken;

function tell(ctx: Context, p: Parcel, template: Message["template"], values: Message["values"] = {}) {
  const contact = trackingContact(p.buyer);
  if (!contact) return;
  const { name } = ctx.state.shops.find(s => s.id === p.shopId)!;
  ctx.send(template, { kind: "buyer", name: p.buyer.name, address: contact.address },
    { parcelId: p.id, shop: name.en, shopAr: name.ar, tracking: p.trackingNumber,
      support: ctx.state.settings.supportPhone, ...values },
    { parcelId: p.id, channel: contact.channel, link: linkFor(p) });
}

/** A corrected phone number gets a new link, so an older message no longer counts. */
function lastSent(state: AppState, p: Parcel) {
  return state.messages.findLast(m => m.template === "tracking_buyer" && m.link === linkFor(p));
}

export function sendTracking(ctx: Context, p: Parcel) {
  tell(ctx, p, "tracking_buyer");
}

/**
 * Tells the recipient the new total after the shop changes the delivery fee. Call it once the new
 * price is on the parcel. Someone who was never sent tracking hears nothing.
 */
export function feeChanged(ctx: Context, p: Parcel) {
  if (lastSent(ctx.state, p)) tell(ctx, p, "fee_changed_buyer", { amount: String(p.amountDueAgorot) });
}

/**
 * What a shop needs to send its customer the tracking itself. It never includes the private link:
 * whoever holds that can confirm, refuse or complain as the recipient.
 */
export function trackingFor(state: TrackingState, actor: Actor, parcelId: Id) {
  const user = active(state, actor);
  const shop = user && shopOf(state, user);
  const p = state.parcels.find(p => p.id === parcelId);
  if (!shop || !p || p.shopId !== shop.id) return null;
  const { phone, whatsapp, email } = p.buyer;
  const sent = state.sentTracking ? state.sentTracking[p.id] : lastSent(state, p)?.channel;
  return { number: p.trackingNumber, sent: sent ?? null, shopName: shop.name,
    contacts: { ...(phone && { phone }), ...(whatsapp && { whatsapp }), ...(email && { email }) } };
}
