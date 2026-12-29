import { contactFields, fullNumber, mobile } from "./phone";
import type { Buyer, User } from "./types";

type Contacts = Pick<Buyer, "phone" | "whatsapp" | "email">;

export function emailFor(value: string) {
  const email = value.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function identityFor(value: string) {
  return emailFor(value) ?? mobile(value);
}

export function peopleFor(users: User[], identity: string) {
  return users.filter(user => identity.includes("@")
    ? user.email && emailFor(user.email) === identity
    : user.phone && mobile(user.phone) === identity);
}

// Never select an arbitrary account if older demo data has a shared contact.
export function personFor(users: User[], identity: string) {
  const matches = peopleFor(users, identity);
  return matches.length === 1 ? matches[0] : undefined;
}

/** One phone, WhatsApp number or email in the form people are matched by. */
export function contactKey(value = "") {
  return mobile(value) ?? fullNumber(value) ?? emailFor(value);
}

/** Everything a buyer can be recognized by: the phone first, then WhatsApp, then email. */
export function buyerKeys({ phone, whatsapp, email }: Contacts) {
  return [phone, whatsapp, email].map(value => contactKey(value)).filter(key => key !== null);
}

/** Two parcels belong to the same buyer when this matches. Missing for unusable old data. */
export function buyerKey(buyer: Contacts): string | undefined {
  return buyerKeys(buyer)[0];
}

/** The one contact to print or list. */
export function contactText(contact: Contacts) {
  const { phone, whatsapp } = contactFields(contact);
  return phone || whatsapp || contact.email || "";
}
