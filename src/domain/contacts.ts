import { active, assigned, currentDriver, dispatchScope, has, managesArea, seesBuyer, shopOf } from "./access";
import { balanceOf } from "./money";
import { scopeChats } from "./chat";
import { conversationsFor } from "./conversations";
import { driverChatsFor, firstName, type ScreenState } from "./driverChat";
import {
  auditFor, driverLocationsFor, driversFor, forDriver, issuesFor, payoutsFor, shopsFor, stopsAheadFor, usersFor,
} from "./reads";
import { hideCopies, privateText, withoutContacts } from "./redaction";
import { callPair, codeFor, demoLine, type Relay, type RelaySnapshot } from "./relay";
import { SCHEMA_VERSION, type Actor, type AppState, type Id, type Parcel, type User } from "./types";

export { withoutContacts } from "./redaction";

/** One person's copy of the data. `runCalls` holds drivers' own codes, for the run lists dispatch prints. */
type Snapshot = RelaySnapshot & ScreenState & { runCalls?: Record<Id, string> };

/** Paper may change hands. Only print the delivery details. */
export function paperBuyer(p: Parcel) {
  const safe = hideCopies(withoutContacts(p.buyer), [p.buyer]);
  return { name: safe.name, landmark: safe.landmark, locality: safe.locality };
}

/** Easier to read out and type than ten digits in a row. */
export const codeText = (code: string) => code.slice(0, 5) + " " + code.slice(5);

// Whoever plans the run may give the driver their own line and code, never the recipient's number or code.
function runCall(state: Snapshot, actor: Actor, id: Id): Relay | undefined {
  const user = active(state, actor);
  const p = state.parcels.find(p => p.id === id);
  if (!user || !p || !dispatchScope(user, p.buyer.areaId)) return;
  const code = state.runCalls ? state.runCalls[id] : callPair(state, p)?.driver;
  return code ? { number: demoLine, code } : undefined;
}

export function manifestRow(state: AppState, actor: Actor, p: Parcel) {
  const { id, stopOrder, window, status } = p;
  const amountDueAgorot = balanceOf(p).balanceAgorot;
  return { id, stopOrder, window, status, amountDueAgorot, hold: !!p.hold, buyer: paperBuyer(p),
    call: runCall(state, actor, id) };
}

// Keep the sharing rule here so a later time or distance limit applies to every customer.
export function mayFollow(state: AppState, parcel: Parcel, now: Date) {
  void now;
  return parcel.status === "out_for_delivery" && !!currentDriver(state, parcel);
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
    driverLocations: [], messages: [], audit: [], chats: [], feedback: [],
  };
}

/** Before signing in: the towns to pick from and the support line. */
function publicState(s: AppState): AppState {
  const result = empty();
  result.settings.supportPhone = s.settings.supportPhone;
  result.areas = s.areas.map(({ id, name, localities, center, active }) => ({ id, name, localities, center, active,
    feeAgorot: 0, costAgorot: 0, dailyCapacity: 0, cutoff: "", paused: null }));
  return result;
}

function driverCard({ id, name, vehicle }: User): User {
  return { id, name: firstName(name), roles: ["driver"], status: "active", sessions: [],
    vehicle: vehicle && { kind: vehicle.kind, name: vehicle.name, plate: vehicle.plate } };
}

// Keep only inputs to tracking, replies, chat and the card. No private logs,
// payment references, other stops or previous drivers travel with the link.
function customerParcel(p: Parcel, driver?: User): Parcel {
  const { id, shopId, createdAt, contents, size, payment, amountDueAgorot, status, money, window,
    buyerToken, buyerReply, balanceWaived, hold } = p;
  return {
    id, shopId, createdAt, contents, size, payment, amountDueAgorot, status, money, window,
    buyerToken, buyerReply, buyer: withoutContacts(p.buyer), invoiceNumber: "", submitKey: "",
    feeAgorot: 0, serviceFeeAgorot: 0, returnFeeAgorot: 0, attempts: [], retryUsed: false, returnRequest: null,
    hold: hold && { reason: hold.reason, at: hold.at, by: "" },
    assignee: driver ? { kind: "driver", userId: driver.id } : null, stopOrder: null,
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
  const location = driver && mayFollow(s, p, now) && s.driverLocations.find(l => l.userId === driver.id);
  const feedback = s.feedback?.filter(f => f.token === token) ?? [];
  const requests = new Set(feedback.flatMap(f => [...f.complaints, ...f.support ?? []]));
  const result: Snapshot = empty();
  result.settings.supportPhone = s.settings.supportPhone;
  result.buyerStopsAhead = stopsAheadFor(s, p);
  const code = codeFor(s, actor, p);
  result.parcels = [customerParcel(p, driver)];
  if (shop) result.shops = [{ id: shop.id, name: shop.name, status: shop.status, phone: "", contactName: "",
    address: blank, payoutAccount: { bank: "", last4: "", updatedAt: "" } }];
  if (driver) result.users = [driverCard(driver)];
  if (location) {
    const { userId, lat, lng, at, source } = location;
    result.driverLocations = [{ userId, lat, lng, at, source }];
  }
  result.chats = scopeChats(s, actor);
  result.driverChats = driverChatsFor(s, actor);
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
function directory(s: AppState, actor: Actor): User[] {
  const allowed = new Map([...driversFor(s, actor), ...usersFor(s, actor)].map(u => [u.id, u]));
  return s.users.map(({ id, name, roles, status, areaIds, shopId }) => allowed.get(id) ??
    { id, name, roles, status, areaIds, shopId, sessions: [] });
}

function runCalls(s: AppState, user: User) {
  const codes: Record<Id, string> = {};
  for (const p of s.parcels) {
    const pair = dispatchScope(user, p.buyer.areaId) && callPair(s, p);
    if (pair) codes[p.id] = pair.driver;
  }
  return codes;
}

/** Commands always run against the private original, never this screen snapshot. */
export function scopeContacts(s: AppState, actor: Actor | null, now = new Date(0)): Snapshot {
  if (!actor) return publicState(s);
  if (actor.kind === "buyer") return customerState(s, actor, now);
  const user = active(s, actor);
  if (!user) return publicState(s);
  const drives = has(user, "driver");
  const unrestricted = has(user, "owner", "admin");
  // Chats with recipients come from the full data. The copy no longer has the links they are kept under.
  const shared: Snapshot = { ...s, driverChats: privateText(s, actor, driverChatsFor(s, actor)) };
  delete shared.callCodes;
  delete shared.myCalls;
  if (has(user, "owner", "dispatcher")) shared.runCalls = runCalls(s, user);
  if (unrestricted && !drives && !s.chats?.length) return shared;
  const codes: Record<string, string> = {};
  const parcels: Parcel[] = [];
  const managed = new Set<string>(), links = new Set<string>();
  const stops: Parcel[] = [];
  for (const p of s.parcels) {
    const mine = drives && assigned(p, user.id);
    const code = mine && codeFor(s, actor, p);
    if (code) codes[p.id] = code;
    if (seesBuyer(s, user, p)) {
      if (managesArea(user, p.buyer.areaId)) {
        managed.add(p.id);
        links.add(p.buyerToken);
        parcels.push(p);
      } else parcels.push({ ...p, buyerToken: "" });
    } else if (mine || (drives && (p.entries.some(e => e.by === user.id) || p.history.some(e => e.by === user.id)))) {
      // Keep original payment stages for shift totals.
      stops.push({ ...forDriver(p, user.id), entries: p.entries.map(e => ({ ...e, note: undefined })) });
    }
  }
  const messages = conversationsFor(s, actor).flatMap(c => c.entries.flatMap(e => e.type === "message" ? [e.message] : []));
  const own = shopOf(s, user);
  const locations = driverLocationsFor(s, actor);
  const privateStops = privateText(s, actor, stops);
  const visible = new Map([...parcels, ...privateStops].map(p => [p.id, p]));
  return {
    ...shared, myCalls: { actor, codes }, parcels: s.parcels.flatMap(p => visible.get(p.id) ?? []),
    users: directory(s, actor), shops: shopsFor(s, actor), chats: scopeChats(s, actor), messages,
    shiftCarry: s.shiftCarry?.flatMap(c => {
      const parcelIds = c.parcelIds.filter(id => managed.has(id));
      return parcelIds.length ? [{ ...c, parcelIds }] : [];
    }),
    balanceFollowUps: has(user, "finance", "owner") ? s.balanceFollowUps : undefined,
    returnInspections: s.returnInspections?.filter(i => own?.id && visible.get(i.parcelId)?.shopId === own.id),
    audit: auditFor(s, actor), issues: issuesFor(s, actor), feedback: s.feedback?.filter(f => links.has(f.token)),
    remittances: s.remittances.filter(r => unrestricted || has(user, "finance") ||
      (drives && r.source.kind === "driver" && r.source.userId === user.id)),
    payouts: payoutsFor(s, actor),
    driverLocations: s.driverLocations.filter(l => l.userId === user.id || locations.includes(l)),
  };
}
