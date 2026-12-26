import { mobile } from "./rules";
import type { User } from "./types";

export function emailFor(value: string) {
  const email = value.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function identityFor(value: string) {
  return emailFor(value) ?? mobile(value);
}

// Never select an arbitrary account if older demo data has a shared contact.
export function personFor(users: User[], identity: string) {
  const matches = users.filter(user => identity.includes("@")
    ? user.email && emailFor(user.email) === identity
    : user.phone && mobile(user.phone) === identity);
  return matches.length === 1 ? matches[0] : undefined;
}
