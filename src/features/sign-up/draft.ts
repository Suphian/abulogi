import { signUpKey, storedItem } from "@/data/storage";
import type { Area, NewAccount, PickupPlace, VehicleKind } from "@/domain";
import { identityFor } from "@/domain/identity";
import { mobile } from "@/domain/phone";
import { validPoint } from "@/domain/rules";
import { vehicleKinds } from "@/domain/vehicles";
import { pickupAddress } from "@/features/shop/places/choice";
import { placesWords } from "@/features/shop/places/strings";

export type Step = "who" | "phone" | "code" | "shop" | "vehicle" | "areas";
export type FirstPlace = Partial<Pick<PickupPlace, "locality" | "landmark" | "at">>;

/** Everything typed so far. It stays in this browser until the account exists. */
export interface Draft {
  kind?: NewAccount["kind"];
  phone?: string;
  /** Typed at sign-in, so the new account keeps it. */
  email?: string;
  /** Contacts a code confirmed, and when that stops counting. */
  confirmed?: Record<string, number>;
  name?: string;
  shopName?: string;
  /** Drafts from before pins have a `pickup` instead. Its point was only the middle of a town. */
  place?: FirstPlace;
  vehicle?: VehicleKind;
  areaIds?: string[];
  /** This phone has an account already. The sign-in page fills it in. */
  known?: string;
}

const hour = 60 * 60_000;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validPlace(value: unknown): value is FirstPlace {
  if (!record(value)) return false;
  const { locality, landmark, at } = value;
  return (locality === undefined || (record(locality) && typeof locality.en === "string" && typeof locality.ar === "string")) &&
    (landmark === undefined || typeof landmark === "string") &&
    (at === undefined || (record(at) && validPoint(at as { lat: number; lng: number })));
}

function valid(value: unknown): value is Draft {
  if (!record(value)) return false;
  const { kind, areaIds, confirmed, place } = value;
  return (kind === undefined || kind === "merchant" || kind === "driver") &&
    ["phone", "email", "name", "shopName", "vehicle", "known"].every(key => ["undefined", "string"].includes(typeof value[key])) &&
    (areaIds === undefined || (Array.isArray(areaIds) && areaIds.every(id => typeof id === "string"))) &&
    (confirmed === undefined || (record(confirmed) && Object.values(confirmed).every(Number.isFinite))) &&
    (place === undefined || validPlace(place));
}

const drafts = storedItem(() => window.localStorage, signUpKey, valid);

/** Resolve the pin again when saving, including after reopening an old draft. */
export function pickupFor({ place }: Draft, areas: readonly Area[]) {
  const at = place?.at;
  const { locality, error } = pickupAddress(areas, at);
  if (error) return { field: "at", message: error };
  return { name: placesWords.store, locality, landmark: "", at };
}

export const readDraft = (): Draft => drafts.read() ?? {};
export const writeDraft = (draft: Draft) => drafts.write(draft);
export const clearDraft = () => drafts.write(null);

export function isConfirmed(draft: Draft, contact: string | null | undefined, now: number) {
  return !!contact && (draft.confirmed?.[contact] ?? 0) > now;
}

export function confirm(draft: Draft, contact: string, now: number): Draft {
  return { ...draft, confirmed: { ...draft.confirmed, [contact]: now + hour } };
}

/** Sign-in shows it once. */
export function forgetKnown() {
  const draft = { ...readDraft() };
  delete draft.known;
  writeDraft(draft);
  return draft;
}

/** An unknown phone or email that was confirmed at sign-in. A phone keeps the country code it was typed with. */
export function keepContact(typed: string) {
  const identity = identityFor(typed);
  if (!identity) return;
  const contact = identity.includes("@") ? { email: identity } : { phone: typed };
  writeDraft(confirm({ ...forgetKnown(), ...contact }, identity, Date.now()));
}

function steps(draft: Draft): Step[] {
  return ["who", "phone", "code", ...(draft.kind === "driver" ? ["vehicle", "areas"] as const : ["shop"] as const)];
}

const phoneConfirmed = (draft: Draft, now: number) => isConfirmed(draft, mobile(draft.phone ?? ""), now);

/** The step in the address, unless an earlier question is still open. */
export function openStep(draft: Draft, asked: string | null, now: number, sent: boolean): Step {
  const confirmed = phoneConfirmed(draft, now);
  const answered: Partial<Record<Step, boolean>> = {
    who: !!draft.kind, phone: confirmed || sent, code: confirmed,
    vehicle: !!draft.name?.trim() && vehicleKinds.some(kind => kind === draft.vehicle),
  };
  const all = steps(draft);
  const open = all.findIndex(step => !answered[step]);
  const index = all.findIndex(step => step === asked);
  return index < 0 || index > open || (asked === "code" && confirmed) ? all[open] : all[index];
}

/** A confirmed phone is not asked for, or checked, a second time. */
export function stepAfter(draft: Draft, step: Step, now: number) {
  const all = steps(draft);
  const confirmed = phoneConfirmed(draft, now);
  return all.slice(all.indexOf(step) + 1).find(next => !confirmed || (next !== "phone" && next !== "code"))!;
}

export function stepBefore(draft: Draft, step: Step) {
  const all = steps(draft);
  return all.slice(0, all.indexOf(step)).findLast(previous => previous !== "code");
}
