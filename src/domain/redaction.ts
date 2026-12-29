import { active, has, inArea, seesBuyer, seesParcel, shopOf } from "./access";
import { contactKey } from "./identity";
import { localNumber } from "./phone";
import type { Actor, AppState, Buyer } from "./types";

type Contact = { phone?: string; whatsapp?: string; email?: string };

/** Single boundary for today's Buyer and saved records with more channels. */
export function withoutContacts({ name, landmark, areaId, locality, mapPin, general }: Buyer) {
  return { name: maskMessage(name), landmark: maskMessage(landmark), areaId, locality, mapPin,
    ...(general && { general }), phone: "", whatsapp: "", email: "" };
}

const decimal = /\p{Nd}/u;
const segments = new Intl.Segmenter("en", { granularity: "grapheme" });

// Unicode decimal digits are consecutive sets of ten. Some sets (such as
// mathematical digits) are adjacent, so count from the start modulo ten.
function western(d: string) {
  if (d >= "0" && d <= "9") return d;
  const point = d.codePointAt(0)!;
  let first = point;
  while (decimal.test(String.fromCodePoint(first - 1))) first--;
  return String((point - first) % 10);
}

function normalized(text: string) {
  if (!/[^\x00-\x7f]/.test(text)) return text;
  return text.normalize("NFKC").replace(/\p{Nd}/gu, western);
}

// Keep original UTF-16 spans. NFKC can expand a ligature, combine an accent
// or replace two UTF-16 units with a single digit. Never rewrite other text.
function searchable(text: string) {
  const value = normalized(text);
  if (value === text) return { value };
  const starts: number[] = [], ends: number[] = [];
  for (const { segment, index } of segments.segment(text)) {
    const size = normalized(segment).length;
    for (let i = 0; i < size; i++) {
      starts.push(index);
      ends.push(index + segment.length);
    }
  }
  return { value, starts, ends };
}

// Wide enough for a padded number. The limit keeps a long run of symbols cheap to search.
const gap = "[^\\p{L}\\p{N}]{0,40}";
const code = "(?:\\+" + gap + "|0" + gap + "0" + gap + ")?9" + gap + "(?:7" + gap + "[02]|6" + gap + "2)" + gap;
const prefix = "(?:" + code + ")?(?:0" + gap + ")?";
// Try each start, even if an earlier (unrelated) digit run overlaps a real mobile.
const mobileNumber = new RegExp("(?=(" + prefix + "5" + gap + "[69](?:" + gap + "\\d){7}))", "gu");
// Israeli and Jordanian mobiles start like many dates. Only take a whole one, with a 0, a code or no gaps.
const foreignNumber = new RegExp("(?<!\\d)(?=((?:" + code + "(?:0" + gap + ")?|0" + gap + ")(?:5" + gap + "\\d|7" + gap + "[789])" +
  "(?:" + gap + "\\d){7}|(?:5\\d|7[789])\\d{7})(?!\\d))", "gu");
// Only compared with the numbers on file, so it can be any mobile.
const savedNumber = new RegExp("(?=(" + prefix + "[57](?:" + gap + "\\d){8}))", "gu");
const tenDigits = new RegExp("(?=(\\d(?:" + gap + "\\d){9}))", "gu");
const email = /[\p{L}\p{M}\d_%+.-]+@[\p{L}\d.-]+\.[\p{L}\d-]+/gu;
const otherNumber = new RegExp("(?:\\+" + gap + ")?\\d(?:" + gap + "\\d){8,}", "gu");
// Digits with a plain explanation: a real date or time, a price, an AbuLogi number,
// or the one number right after a word like flat or order.
const day = "(?:0?[1-9]|[12]\\d|3[01])", year = "(?:19|20)\\d\\d", dash = "[-./]";
const calendar = new RegExp("(?<!\\d)(?:" + [year + dash + day + dash + day, day + dash + day + dash + year,
  "(?:[01]?\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d)?"].join("|") + ")(?!\\d)", "g");
const references = [
  /(\b(?:ABU|INV)-)(\d+(?:-\d+){0,2})(?!-?\d)/gi,
  /((?:₪|ILS|USD)\s*)(\d{1,3}(?:,\d{3})+(?:\.\d\d?)?|\d{1,6}(?:\.\d\d?)?)(?!\d)/gi,
  /((?:\b(?:invoice|building|flat|unit|order|receipt|reference|ref)|رقم الفاتورة|مبنى)[\s:#-]*)(\d+)(?!\d)/gi,
];
const blank = (text: string) => "x".repeat(text.length);
/** The start of a phone, a mobile anywhere inside, or a phone that starts at one of its groups. */
function holdsPhone(number: string) {
  const groups = number.split("-").map(group => group.replace(/\D/g, ""));
  return /^(?:0|97[02])/.test(number) || /5[69]\d{7}/.test(groups.join("")) ||
    groups.some((_, i) => /^(?:(?:0|97[02]|962)\d{8}|(?:5\d|7[789])\d{7}$)/.test(groups.slice(i).join("")));
}
function unexplained(text: string) {
  return references.reduce((left, reference) => left.replace(reference, (all: string, word: string, number: string) =>
    holdsPhone(number) ? all : word + blank(number)), text.replace(calendar, blank));
}

type Hidden = { phones?: Set<string>; literals?: RegExp; codes?: Set<string> };

function redact(text: string, hidden?: Hidden) {
  const { value, starts, ends } = searchable(text);
  const ranges: [number, number][] = [];
  function mark(match: RegExpMatchArray, matched = match[0]) {
    const i = match.index!;
    const end = i + matched.length;
    ranges.push([starts?.[i] ?? i, ends?.[end - 1] ?? end]);
  }
  const addresses = hidden ? hidden.literals : email;
  if (addresses) for (const found of value.matchAll(addresses)) mark(found);
  if (hidden?.codes) {
    for (const found of value.matchAll(tenDigits)) {
      if (hidden.codes.has(found[1].replace(/\D/g, ""))) mark(found, found[1]);
    }
  }
  if (hidden?.phones?.size && value.length >= 9 && /[57]/.test(value)) {
    for (const found of value.matchAll(savedNumber)) {
      if (hidden.phones.has("0" + found[1].replace(/\D/g, "").slice(-9))) mark(found, found[1]);
    }
  }
  if (!hidden && value.length >= 9 && /\d/.test(value)) {
    let rest = unexplained(value);
    // Part of a mobile may look like a date or a price. For the others, every digit must be left over.
    for (const [numbers, whole] of [[mobileNumber, false], [foreignNumber, true]] as const) {
      let end = 0;
      for (const found of value.matchAll(numbers)) {
        const index = found.index!, number = found[1];
        const left = rest.slice(index, index + number.length);
        if (index < end || (whole ? left !== number : !/\d/.test(left))) continue;
        mark(found, number);
        end = index + number.length;
        rest = rest.slice(0, index) + blank(number) + rest.slice(end);
      }
    }
    for (const found of rest.matchAll(otherNumber)) mark(found);
  }
  if (!ranges.length) return text;
  let result = "", start = 0;
  for (const [from, to] of ranges.sort((a, b) => a[0] - b[0])) {
    if (from >= start) result += text.slice(start, from) + "…";
    start = Math.max(start, to);
  }
  return result + text.slice(start);
}

export function maskMessage(text: string) {
  if (!/[^\x00-\x7f]/.test(text) && (text.length < 5 || !/[\d@]/.test(text))) return text;
  return redact(text);
}

// Redact a pasted code before a command can copy it into history, a notice
// or printed directions. Only check the sender's own codes.
export function maskOwnCodes(s: AppState, actor: Actor, text: string) {
  if (!s.callCodes || text.length < 10) return text;
  const codes = new Set<string>();
  for (const pair of Object.values(s.callCodes)) {
    if (actor.kind === "buyer" && pair.buyerToken === actor.token) codes.add(pair.buyer);
    if (actor.kind === "user" && pair.driverId === actor.userId) codes.add(pair.driver);
  }
  return codes.size ? redact(text, { codes }) : text;
}

// Copy only branches containing a private value. Keep business contacts,
// timestamps and references intact when hiding names or notes supplied by users.
export function hideCopies<T>(value: T, contacts: Contact[]): T {
  const phones = new Set<string>();
  const literals = new Set<string>();
  for (const c of contacts) {
    for (const field of [c.phone, c.whatsapp, c.email]) {
      if (!field) continue;
      if (/^0(?:5[0-689]|7[789])\d{7}$/.test(field)) {
        phones.add(field);
        continue;
      }
      const plain = normalized(field);
      const local = plain.includes("@") ? null : localNumber(plain.replace(/[^\p{L}\p{N}+]/gu, ""));
      if (local) phones.add(local);
      else literals.add(plain);
    }
  }
  if (!phones.size && !literals.size) return value;
  let exact: RegExp | undefined;
  const emailsOnly = [...literals].every(v => v.includes("@"));
  // History and notifications repeat dates, names and addresses. Reuse
  // results only within this read, under this reader's contact permissions.
  const checked = new Map<string, string>();
  function clean(item: unknown): unknown {
    if (typeof item === "string") {
      const unicode = /[^\x00-\x7f]/.test(item);
      if (!unicode && emailsOnly && !item.includes("@") &&
          (!phones.size || item.length < 9 || !/[57]/.test(item))) return item;
      const prior = checked.get(item);
      if (prior !== undefined) return prior;
      const mayContainEmail = literals.size && (!emailsOnly || item.includes("@") || unicode && normalized(item).includes("@"));
      if (!mayContainEmail && !phones.size) return item;
      if (mayContainEmail) {
        exact ??= new RegExp([...literals].map(s => {
          const digits = s.replace(/[^\p{L}\p{N}]/gu, "");
          if (/^\d{9,15}$/.test(digits)) return "(?:\\+" + gap + ")?" + digits.split("").join(gap);
          return s.replace(/[.*+?^$()|[\]{}\\]/g, "\\$&");
        }).join("|"), "giu");
      }
      const result = redact(item, { phones, literals: mayContainEmail ? exact : undefined });
      checked.set(item, result);
      return result;
    }
    if (!item || typeof item !== "object") return item;
    if (Array.isArray(item)) {
      let copy;
      for (let i = 0; i < item.length; i++) {
        const v = clean(item[i]);
        if (v !== item[i]) (copy ??= item.slice())[i] = v;
      }
      return copy ?? item;
    }
    const original = item as Record<string, unknown>;
    let copy;
    for (const k of Object.keys(original)) {
      const v = clean(original[k]);
      if (v !== original[k]) (copy ??= { ...original })[k] = v;
    }
    return copy ?? item;
  }
  return clean(value) as T;
}

export function privateText<T>(state: AppState, actor: Actor, value: T): T {
  if (Array.isArray(value) && !value.length) return value;
  const user = active(state, actor);
  if (has(user, "owner", "admin")) return value;
  const hidden: Contact[] = [];
  const shown = new Set<string | undefined>();
  const show = (c: Contact) => shown.add(c.phone).add(c.whatsapp).add(c.email);
  const shops = new Set([user && shopOf(state, user)?.id]);
  for (const p of state.parcels) {
    if (user && seesBuyer(state, user, p)) show(p.buyer);
    else hidden.push(p.buyer);
    if (user && seesParcel(state, user, p)) shops.add(p.shopId);
  }
  for (const d of state.users) {
    if (!has(d, "driver")) continue;
    if (user && (user.id === d.id || (d.status === "active" && (has(user, "finance") ||
      (has(user, "dispatcher") && (!d.areaIds?.length || d.areaIds.some(id => inArea(user, id)))))))) {
      show(d);
    } else hidden.push(d);
  }
  for (const shop of state.shops) {
    if (!shops.has(shop.id) && !has(user, "finance", "payout_approver")) hidden.push(shop);
  }
  // Old notifications can contain a phone, WhatsApp number or email that has since been edited.
  const old = new Set(state.messages.map(({ to }) => to.kind === "driver" || to.kind === "buyer" ? to.address : undefined));
  for (const field of shown) old.delete(field);
  const keys = new Set(old.size ? Array.from(shown, contactKey) : []);
  for (const address of old) {
    const key = contactKey(address);
    if (key && !keys.has(key)) hidden.push(key.includes("@") ? { email: key } : { phone: key });
  }
  return hideCopies(value, hidden);
}
