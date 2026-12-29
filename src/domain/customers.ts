import { active, shopOf } from "./access";
import { buyerContact } from "./contact";
import { fail, required, type Context, type Handlers } from "./context";
import { sayText } from "./demoText";
import { contactKey, emailFor } from "./identity";
import { fullNumber, mobile, phoneMatches, whatsappFor } from "./phone";
import { validPoint } from "./rules";
import type { Actor, AppState, Buyer, Customer, Id, Parcel } from "./types";

/** What a customer and a parcel's buyer have in common. */
export type ContactDetails = Omit<Customer, "id" | "shopId" | "parcelIds" | "createdAt" | "updatedAt">;

/** The one place that maps a buyer to a customer and back. Add a new shared field here. */
export function contactOf(
  { name, phone, whatsapp, email, areaId, locality, landmark, mapPin }: ContactDetails,
): ContactDetails {
  return { name, phone, whatsapp, email, areaId, locality, landmark, mapPin };
}

// ---------- Is it the same person? ----------

/** Marks, similar letters and either set of Arabic digits should not hide a match. */
export function plain(text: string) {
  return text.normalize("NFKD").replace(/[\p{M}\u0640\u200e\u200f\u2066-\u2069]/gu, "").toLowerCase()
    .replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) % 16))
    .replaceAll("ٱ", "ا").replace(/[ىی]/g, "ي").replaceAll("ة", "ه").replaceAll("ک", "ك")
    .replace(/\s+/g, " ").trim();
}

// Sample names and places appear in either language.
function same(a = "", b = "") {
  return plain(sayText(a.trim(), "ar")) === plain(sayText(b.trim(), "ar"));
}

// Most people have only a phone. Skipping the blanks keeps a large import quick.
function keys({ phone, whatsapp, email }: ContactDetails) {
  return { phone: phone && contactKey(phone), whatsapp: whatsapp && contactKey(whatsapp), email: email && contactKey(email) };
}

/** The contact in `typed` that shows it is the saved person: the phone, then WhatsApp, then email.
 * Two people can share a WhatsApp or an email, so with different numbers the name has to agree too. */
export function matchedBy(typed: ContactDetails, saved: ContactDetails) {
  const a = keys(typed), b = keys(saved);
  if (a.phone && a.phone === b.phone) return "phone";
  const named = same(typed.name, saved.name);
  if (a.phone && b.phone && !named) return;
  if (a.phone && a.phone === b.whatsapp) return "phone";
  if (a.whatsapp && (a.whatsapp === b.whatsapp || a.whatsapp === b.phone)) return "whatsapp";
  const numbers = (a.phone || a.whatsapp) && (b.phone || b.whatsapp);
  if (a.email && a.email === b.email && (named || !numbers)) return "email";
}

/** The saved customer a parcel is for. Without a shared contact, someone chosen by hand still counts
 * while the name stays: they may just have a new number. */
export function customerFor(customers: readonly Customer[], buyer: ContactDetails, ...chosen: (Id | undefined)[]) {
  const matches = customers.map(customer => ({ customer, by: matchedBy(buyer, customer) }));
  for (const channel of ["phone", "whatsapp", "email"]) {
    const found = matches.filter(match => match.by === channel);
    if (found.length) return (found.find(match => same(match.customer.name, buyer.name)) ?? found[0]).customer;
  }
  return customers.find(customer => chosen.includes(customer.id) && same(customer.name, buyer.name));
}

function moved(saved: ContactDetails, { areaId, locality, landmark, mapPin }: ContactDetails) {
  return (!!areaId && areaId !== saved.areaId) ||
    (!!locality?.en && (locality.en !== saved.locality?.en || locality.ar !== saved.locality.ar)) ||
    (!!landmark?.trim() && !same(landmark, saved.landmark)) ||
    (!!mapPin && (mapPin.lat !== saved.mapPin?.lat || mapPin.lng !== saved.mapPin.lng));
}

/** The contacts the way buyerContact stores them, without the ones that are not complete yet. */
function contacts({ phone = "", whatsapp = "", email = "" }: ContactDetails) {
  const local = mobile(phone) ?? undefined;
  const chat = whatsappFor({ phone, whatsapp }) ?? undefined;
  return { phone: local, whatsapp: local && chat === fullNumber(local) ? undefined : chat, email: emailFor(email) ?? undefined };
}

/** The saved details with what this parcel says instead, or null if it says nothing new.
 * Something left blank is not a change. A place is replaced whole, so an old pin never stays with a new town. */
export function updated(saved: ContactDetails, typed: ContactDetails): ContactDetails | null {
  const next = contactOf(saved);
  const { phone, whatsapp, email } = contacts(typed);
  if (typed.name.trim() && !same(typed.name, saved.name)) next.name = typed.name.trim();
  // An old number can also be saved as WhatsApp, for its other code. It leaves with the number.
  if (phone && phone !== saved.phone && contactKey(saved.whatsapp) === saved.phone) next.whatsapp = undefined;
  Object.assign(next, contacts({
    ...next, phone: phone ?? next.phone, whatsapp: whatsapp ?? next.whatsapp, email: email ?? next.email,
  }));
  if (moved(saved, typed)) {
    const { areaId, locality, landmark, mapPin } = typed;
    Object.assign(next, { areaId, locality, landmark: landmark?.trim(), mapPin });
  }
  const changed = (Object.keys(next) as (keyof ContactDetails)[]).some(key => next[key] !== saved[key]);
  return changed ? next : null;
}

/** Whether the new details would replace a saved one. Filling in what was missing needs no decision. */
export function conflicts(saved: ContactDetails, typed: ContactDetails) {
  const next = updated(saved, typed);
  if (!next) return false;
  // One number for both is stored as the phone, so compare the number WhatsApp opens.
  const after = { ...next, whatsapp: whatsappFor(next) };
  return (Object.keys(next) as (keyof ContactDetails)[])
    .some(key => saved[key] && JSON.stringify(after[key]) !== JSON.stringify(saved[key]));
}

// ---------- Changing the list ----------

// Someone who is saved again gets their earlier parcels back.
function claimParcels(state: AppState, customer: Customer) {
  const filed = new Set(state.customers?.filter(c => c.shopId === customer.shopId).flatMap(c => c.parcelIds));
  for (const p of state.parcels) {
    if (p.shopId === customer.shopId && !filed.has(p.id) && matchedBy(p.buyer, customer)) customer.parcelIds.push(p.id);
  }
}

function add(ctx: Context, shopId: Id, details: ContactDetails) {
  const customer: Customer = { ...details, id: ctx.env.newId(), shopId, parcelIds: [], createdAt: ctx.at, updatedAt: ctx.at };
  (ctx.state.customers ??= []).push(customer);
  claimParcels(ctx.state, customer);
  return customer;
}

function change(ctx: Context, customer: Customer, details: ContactDetails) {
  Object.assign(customer, details, { updatedAt: ctx.at });
  claimParcels(ctx.state, customer);
}

/** Files a valid parcel under its customer. A new person is saved and a missing detail is filled in
 * without asking. A saved detail is replaced only when the merchant asked for it, for this same customer. */
export function fileParcel(
  ctx: Context, p: Parcel, choice: { customerId?: Id; updateCustomer?: Id }, before?: Buyer,
) {
  const mine = (ctx.state.customers ?? []).filter(c => c.shopId === p.shopId);
  const filed = mine.find(c => c.parcelIds.includes(p.id));
  let customer = customerFor(mine, p.buyer, choice.customerId, filed?.id);
  if (customer) {
    const details = updated(customer, p.buyer);
    const news = !before || !!updated(before, p.buyer);
    const asked = choice.updateCustomer === customer.id;
    if (details && (asked || (news && !conflicts(customer, p.buyer)))) change(ctx, customer, details);
  } else {
    // An edit that is still about someone who was removed must not bring them back.
    if (before && !filed && (matchedBy(p.buyer, before) || same(p.buyer.name, before.name))) return;
    customer = add(ctx, p.shopId, contactOf(p.buyer));
  }
  if (filed && filed !== customer) filed.parcelIds = filed.parcelIds.filter(id => id !== p.id);
  if (!customer.parcelIds.includes(p.id)) customer.parcelIds.push(p.id);
}

function checked(state: AppState, input: ContactDetails) {
  const { areaId, locality, landmark, mapPin } = input;
  const details = { name: required(input.name, "name"), ...buyerContact(input) };
  if (areaId) {
    if (!state.areas.some(a => a.id === areaId)) fail("area_unavailable", "areaId");
    required(locality?.en, "locality");
    required(locality?.ar, "locality");
  }
  if (mapPin && !validPoint(mapPin)) fail("missing_field", "mapPin");
  return contactOf({ ...details, ...(areaId && { areaId, locality }), landmark: landmark?.trim() || undefined, mapPin });
}

export const customers = {
  saveCustomer(ctx, { customer: { id, ...input } }) {
    const shopId = shopOf(ctx.state, ctx.user)?.id ?? fail("not_allowed");
    const mine = (ctx.state.customers ?? []).filter(c => c.shopId === shopId);
    const saved = id ? mine.find(c => c.id === id) ?? fail("not_found") : undefined;
    const details = checked(ctx.state, input);
    const twin = customerFor(mine.filter(c => c !== saved), details);
    if (twin) fail("customer_saved", matchedBy(details, twin));
    if (saved) change(ctx, saved, details);
    else add(ctx, shopId, details);
    ctx.audit("shop", shopId);
  },
  removeCustomer(ctx, { customerId }) {
    const shopId = shopOf(ctx.state, ctx.user)?.id ?? fail("not_allowed");
    const list = ctx.state.customers ?? [];
    const index = list.findIndex(c => c.id === customerId && c.shopId === shopId);
    if (index < 0) fail("not_found");
    list.splice(index, 1);
    ctx.audit("shop", shopId);
  },
} satisfies Partial<Handlers>;

/** Data from before customers were saved has parcels but no list. Every tab must build the same one. */
export function withCustomers(state: AppState): AppState {
  if (state.customers || !state.parcels.length) return state;
  const list: Customer[] = [];
  for (const p of [...state.parcels].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const saved = customerFor(list.filter(c => c.shopId === p.shopId), p.buyer);
    if (saved) {
      Object.assign(saved, updated(saved, p.buyer), { updatedAt: p.createdAt });
      saved.parcelIds.push(p.id);
    } else {
      list.push({ ...contactOf(p.buyer), id: "customer-" + p.id, shopId: p.shopId, parcelIds: [p.id],
        createdAt: p.createdAt, updatedAt: p.createdAt });
    }
  }
  return { ...state, customers: list };
}

// ---------- Reading the list ----------

/** A list belongs to one shop. Everyone else's screens get no customers at all. */
export function scopeCustomers(state: AppState, actor: Actor | null): AppState {
  if (!state.customers) return state;
  const user = actor && active(state, actor);
  const shopId = user && shopOf(state, user)?.id;
  return { ...state, customers: state.customers.filter(c => !!shopId && c.shopId === shopId) };
}

/** Prepares the list once, so each keystroke only compares text. Short text has to start a word.
 * Names that start with the text come first, then the order of the list. */
export function customerSearch(list: readonly Customer[]) {
  const rows = list.map(customer => {
    const names = [...new Set([sayText(customer.name, "en"), sayText(customer.name, "ar")].map(plain))];
    const email = plain(customer.email ?? "");
    const words = [...names.flatMap(name => name.split(" ")), email]
      .flatMap(word => word.startsWith("ال") ? [word, word.slice(2)] : [word]);
    // "عبدالله" and "عبد الله" are the same name.
    return { customer, names, words, inside: [...names.map(name => name.replaceAll(" ", "")), email] };
  });
  function rank({ customer, words, inside }: typeof rows[number], text: string) {
    if (words.some(word => word.startsWith(text)) || phoneMatches(text, customer.phone, customer.whatsapp)) return 2;
    return text.length > 2 && inside.some(value => value.includes(text)) ? 1 : 0;
  }
  return (query: string, limit?: number) => {
    const text = plain(query);
    if (!text) return list.slice(0, limit);
    // A number may be typed with spaces. In any other text, each word has to match.
    const parts = /\p{L}/u.test(text) ? text.split(" ") : [text];
    return rows.map(row => ({ customer: row.customer, rank: row.names.some(name => name.startsWith(text)) ? 3
      : Math.min(...parts.map(part => rank(row, part))) }))
      .filter(row => row.rank).sort((a, b) => b.rank - a.rank).slice(0, limit).map(row => row.customer);
  };
}
