import { active, assigned, currentBuyerIssue, currentDriver, has, managesArea, shopOf } from "./access";
import { scopeCustomers } from "./customers";
import { whereabouts, type Whereabouts } from "./whereabouts";
import { balanceOf, stopCollection } from "./money";
import { coordinates } from "./rules";
import { sentTracking, type TrackingState } from "./trackingMessage";
import { chatsFor, scopeChats } from "./chat";
import { conversationsFor } from "./conversations";
import { driverChatsFor, firstName, type ScreenState } from "./driverChat";
import {
  auditFor, driverLocationsFor, driversFor, issuesFor, parcelsFor, payoutsFor, remittancesFor, shopsFor, usersFor,
} from "./reads";
import { hideCopies, privateText, withoutContacts } from "./redaction";
import { codeFor, type RelaySnapshot } from "./relay";
import { SCHEMA_VERSION, type Actor, type AppState, type Id, type Parcel, type User } from "./types";

export { withoutContacts } from "./redaction";

type Snapshot = RelaySnapshot & TrackingState & ScreenState & { buyerWhereabouts?: Whereabouts; currentIssues?: Id[] };

/** Paper may change hands. Only print the delivery details. */
export function paperBuyer(p: Parcel) {
  const safe = hideCopies(withoutContacts(p.buyer), [p.buyer]);
  return { name: safe.name, landmark: safe.landmark, locality: safe.locality };
}

/** Easier to read out and type than ten digits in a row. */
export const codeText = (code: string) => code.slice(0, 5) + " " + code.slice(5);

export function manifestRow(p: Parcel) {
  const { id, stopOrder, window, status } = p;
  const buyer = paperBuyer(p);
  // Paper has no map to tap. A pin-only address needs its coordinates.
  if (!buyer.landmark && p.buyer.mapPin) buyer.landmark = coordinates(p.buyer.mapPin);
  return { id, stopOrder, window, status, amountDueAgorot: stopCollection(p), hold: !!p.hold, buyer };
}

const blank = { en: "", ar: "" };

function empty(): AppState {
  return {
    schemaVersion: SCHEMA_VERSION, nextParcelNumber: 0,
    settings: {
      companyName: blank, supportPhone: "", openFrom: "", openTo: "", workDays: [], carrierName: blank,
      sizeSurchargeAgorot: { small: 0, medium: 0, large: 0 }, returnFeeAgorot: 0, maxAmountDueAgorot: 0,
      payoutDueDays: 0, allowPartPayment: false, serviceFeeBps: 0,
    },
    users: [], shops: [], areas: [], parcels: [], issues: [], remittances: [], payouts: [],
    driverLocations: [], messages: [], audit: [], chats: [], feedback: [], customers: [],
  };
}

/** Before signing in: the towns to pick from and the support line. */
function publicState(s: AppState): AppState {
  const result = empty();
  result.settings.supportPhone = s.settings.supportPhone;
  result.areas = s.areas.map(({ id, name, localities, center, active }) => ({ id, name, localities, center, active,
    feeAgorot: 0, dailyCapacity: 0, cutoff: "", paused: null }));
  return result;
}

function driverCard({ id, name, vehicle }: User): User {
  return { id, name: firstName(name), roles: ["driver"], status: "active", sessions: [],
    vehicle: vehicle && { kind: vehicle.kind, name: vehicle.name, plate: vehicle.plate } };
}

// Keep only inputs to tracking, replies, chat and the card. No private logs,
// payment references, other stops or previous drivers travel with the link.
function customerParcel(p: Parcel, driver?: User): Parcel {
  const { id, shopId, createdAt, weightGrams, size, payment, amountDueAgorot, status, window,
    buyerToken, buyerReply, balanceWaived, hold } = p;
  return {
    id, shopId, createdAt, weightGrams, size, payment, amountDueAgorot, status, window,
    money: balanceOf(p).balanceAgorot ? "to_collect" : "closed",
    buyerToken, buyerReply, buyer: withoutContacts(p.buyer), invoiceNumber: "", submitKey: "",
    trackingNumber: p.trackingNumber, feeAgorot: p.feeAgorot, serviceFeeBps: 0, serviceFeeAgorot: 0,
    returnFeeAgorot: 0, attempts: [], retryUsed: false, returnRequest: null,
    hold: hold && { reason: hold.reason, at: hold.at, by: "" },
    assignee: driver || p.assignee?.kind === "carrier" ? p.assignee : null, stopOrder: null,
    holder: p.holder.kind === "driver" && p.holder.userId !== driver?.id ? { kind: "shop" } : p.holder,
    holderSince: p.holderSince,
    balanceWaived: balanceWaived && { amountAgorot: balanceWaived.amountAgorot, at: balanceWaived.at, by: "", reason: "" },
    entries: p.entries.map(({ id, kind, at, amountAgorot, method }) => ({
      id, kind, at, amountAgorot, method, by: "", number: "", paper: false, stage: "held",
    })),
    history: p.history.filter(e => e.track === "parcel" && e.type !== "photo_added")
      .map(({ id, track, type, at, place, update }) => ({ id, track, type, at, place, update, by: "" })),
  };
}

function customerState(s: AppState, actor: Extract<Actor, { kind: "buyer" }>, now: Date): Snapshot {
  const { token } = actor;
  const p = token && s.parcels.find(p => p.buyerToken === token);
  if (!p) return publicState(s);
  const shop = s.shops.find(x => x.id === p.shopId);
  const driver = currentDriver(s, p);
  const feedback = s.feedback?.filter(f => f.token === token) ?? [];
  const requests = new Set(feedback.flatMap(f => [...f.complaints, ...f.support ?? []]));
  const result: Snapshot = empty();
  result.settings.supportPhone = s.settings.supportPhone;
  result.buyerWhereabouts = whereabouts(s, p.id, "live", now) ?? undefined;
  const code = codeFor(s, actor, p);
  result.parcels = [customerParcel(p, driver)];
  if (shop) result.shops = [{ id: shop.id, name: shop.name, status: shop.status, phone: "", contactName: "",
    address: blank, payoutAccount: { bank: "", last4: "", updatedAt: "" } }];
  if (driver) result.users = [driverCard(driver)];
  result.chats = scopeChats(s, actor);
  result.driverChats = p.status === "submitted" ? [] : driverChatsFor(s, actor);
  result.feedback = feedback;
  result.issues = s.issues.filter(i => i.parcelId === p.id && i.openedBy === "buyer" && requests.has(i.id))
    .map(i => ({ ...i, resolvedBy: undefined }));
  result.messages = s.messages.filter(m => m.to.kind === "buyer" && m.parcelId === p.id && m.link === "/b/" + token)
    .map(m => ({ ...m, to: { kind: "buyer", name: "", address: "" } }));
  const safe = privateText(s, actor, result);
  safe.myCalls = { actor, codes: code ? { [p.id]: code } : {} };
  return safe;
}

// Names and role membership support team chat. Only authorized account and
// driver reads contribute contact details, vehicles or device sessions.
function directory(s: AppState, actor: Actor, parcels: Parcel[], issues: AppState["issues"]): User[] {
  const allowed = new Map([...driversFor(s, actor), ...usersFor(s, actor)].map(u => [u.id, u]));
  const contacts = new Set(chatsFor(s, actor).flatMap(({ key }) =>
    key.startsWith("user:") || key.startsWith("request:") ? [key.slice(key.indexOf(":") + 1)] : []));
  const drivers = new Set<Id>();
  for (const p of parcels) {
    if (p.assignee?.kind === "driver") drivers.add(p.assignee.userId);
    for (const photo of p.photos ?? []) contacts.add(photo.by);
  }
  for (const issue of issues) contacts.add(issue.openedBy);
  return s.users.flatMap(({ id, name, roles, status, areaIds, shopId, vehicle }) => {
    const person = allowed.get(id);
    if (person) return [person];
    if (!contacts.has(id) && !drivers.has(id)) return [];
    return [{ id, name, roles, status, areaIds, shopId, sessions: [], vehicle: drivers.has(id) ? vehicle : undefined }];
  });
}

/** Commands always run against the private original, never this screen snapshot.
 * Build an allowlist so new persisted fields, especially codes, stay private by default. */
export function scopeContacts(s: AppState, actor: Actor | null, now = new Date(0)): Snapshot {
  if (!actor) return publicState(s);
  if (actor.kind === "buyer") return customerState(s, actor, now);
  const user = active(s, actor);
  if (!user) return publicState(s);

  const own = shopOf(s, user);
  const parcels = parcelsFor(s, actor);
  const managed = new Set(parcels.filter(p => managesArea(user, p.buyer.areaId)).map(p => p.id));
  const byId = new Map(parcels.map(p => [p.id, p]));
  const codes: Record<Id, string> = {};
  if (has(user, "driver")) for (const p of s.parcels) {
    if (!assigned(p, user.id)) continue;
    const code = codeFor(s, actor, p);
    if (code) codes[p.id] = code;
  }

  // Conversation reads redact private links, stale contacts and multi-area assignments.
  // Preserve the source order for notifications that depend on the latest message.
  const messages = new Map(conversationsFor(s, actor).flatMap(c => c.entries.flatMap(e =>
    e.type === "message" ? [[e.id, e.message] as const] : [])));
  const locations = driverLocationsFor(s, actor);
  const issues = issuesFor(s, actor);
  const currentIssues = issues.filter(i => currentBuyerIssue(s, i)).map(i => i.id);
  const view: Snapshot = {
    schemaVersion: s.schemaVersion, nextParcelNumber: s.nextParcelNumber,
    settings: own || has(user, "owner", "admin", "finance", "payout_approver", "dispatcher")
      ? s.settings : { ...s.settings, serviceFeeBps: 0 },
    areas: s.areas, users: directory(s, actor, parcels, issues), shops: shopsFor(s, actor),
    customers: scopeCustomers(s, actor).customers, parcels, issues,
    sentTracking: own && sentTracking(s, own.id),
    shiftCarry: s.shiftCarry?.flatMap(c => {
      const parcelIds = c.parcelIds.filter(id => managed.has(id));
      return parcelIds.length ? [{ ...c, parcelIds }] : [];
    }),
    balanceFollowUps: has(user, "finance", "owner") ? s.balanceFollowUps : undefined,
    returnInspections: s.returnInspections?.filter(i => own && byId.get(i.parcelId)?.shopId === own.id),
    audit: auditFor(s, actor), remittances: remittancesFor(s, actor), payouts: payoutsFor(s, actor),
    driverLocations: s.driverLocations.filter(l => l.userId === user.id || locations.includes(l)),
    myCalls: { actor, codes }, chats: scopeChats(s, actor), driverChats: driverChatsFor(s, actor),
    messages: s.messages.flatMap(m => messages.get(m.id) ?? []),
    // Reports count ratings but never need the corresponding private link.
    feedback: has(user, "owner") ? s.feedback?.map(({ stars, ratedAt }) =>
      ({ stars, ratedAt, token: "", complaints: [] })) : undefined,
    currentIssues,
  };
  const safe = privateText(s, actor, view);
  // An unrelated order can use the shop's own verified number. Redact copies
  // in free text, but keep the shop's settings available to its merchant.
  if (!own) return safe;
  return { ...safe, shops: safe.shops.map(row => row.id === own.id
    ? { ...row, phone: own.phone, whatsapp: own.whatsapp } : row) };
}
