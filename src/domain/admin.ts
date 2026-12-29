import { emailFor } from "./identity";
import { assigned, has } from "./access";
import { accountNumbers } from "./contact";
import { fail, required, type Context, type Handlers } from "./context";
import { goOffline } from "./online";
import { isAmount, isTime, mobile, validPoint } from "./rules";
import { checkPayoutAccount } from "./signup";
import type { Role, Text2, User } from "./types";
import { checkedVehicle, releaseMisfit } from "./vehicles";

function target(ctx: Context, id: string) {
  ctx.audit("user", id);
  return ctx.state.users.find(u => u.id === id) ?? fail("not_found");
}

function sessionOwner(ctx: Context, id: string) {
  if (id !== ctx.by && !has(ctx.user, "owner", "admin")) fail("not_found");
  return target(ctx, id);
}

function protectOwner(ctx: Context, u: User) {
  if (u.status === "active" && has(u, "owner") &&
    !ctx.state.users.some(other => other !== u && other.status === "active" && has(other, "owner"))) {
    fail("last_owner");
  }
}

function grants(ctx: Context, roles: Role[], shopId?: string, areaIds?: string[], current?: User) {
  if (!roles.length) fail("missing_field", "roles");
  if (roles.includes("owner") && !has(current, "owner") && !has(ctx.user, "owner")) fail("not_allowed");
  if (roles.includes("merchant") && !ctx.state.shops.some(s => s.id === shopId)) fail("not_found", "shopId");
  if (areaIds?.some(id => !ctx.state.areas.some(a => a.id === id))) fail("not_found", "areaIds");
  return { roles: [...new Set(roles)], shopId: roles.includes("merchant") ? shopId : undefined, areaIds };
}

function sendInvite(ctx: Context, u: User) {
  u.invitedAt = ctx.at;
  u.inviteExpiresAt = new Date(Date.parse(ctx.at) + 7 * 86400000).toISOString();
  ctx.audit("user", u.id);
  ctx.send("invite", { kind: "user", name: u.name.en, address: u.phone || u.email! },
    { expiresAt: u.inviteExpiresAt, roles: u.roles.join(", ") }, { channel: u.phone ? "sms" : "email" });
}

function name(value: Text2) {
  required(value?.en, "name");
  required(value?.ar, "name");
}

/** For the history. The shop's entry is split on spaces, so this has none. */
function numbers(person?: Pick<User, "phone" | "whatsapp">) {
  return [person?.phone, person?.whatsapp].filter(Boolean).join("/");
}

/** A phone's position must not outlive the sign-in that shared it. The screen
 * can't clean up after itself: by then its session is gone. */
function endSessions(ctx: Context, u: User, sessionId?: string) {
  u.sessions = sessionId ? u.sessions.filter(s => s.id !== sessionId) : [];
  goOffline(u);
  ctx.state.driverLocations = ctx.state.driverLocations.filter(l => l.userId !== u.id || l.source !== "phone");
}

export const admin = {
  inviteUser(ctx, c) {
    name(c.name);
    const access = grants(ctx, c.roles, c.shopId, c.areaIds);
    const contact = accountNumbers(required(c.phone, "phone"), c.whatsapp);
    const email = emailFor(required(c.email, "email")) ?? fail("bad_email", "email");
    if (ctx.state.users.some(u => u.phone && mobile(u.phone) === contact.phone)) fail("contact_taken", "phone");
    if (ctx.state.users.some(u => u.email && emailFor(u.email) === email)) fail("contact_taken", "email");
    if (c.maxStops !== undefined && !isAmount(c.maxStops)) fail("bad_amount", "maxStops");
    const user: User = { ...access, id: ctx.env.newId(), name: c.name, status: "invited",
      ...contact, email, maxStops: c.maxStops, sessions: [],
      vehicle: c.vehicle && c.roles.includes("driver") ? checkedVehicle(c.vehicle) : undefined };
    ctx.state.users.push(user);
    sendInvite(ctx, user);
  },
  resendInvite(ctx, { userId }) {
    const u = target(ctx, userId);
    if (u.status !== "invited") fail("wrong_status");
    sendInvite(ctx, u);
  },
  acceptInvite(ctx, { userId }) {
    const u = target(ctx, userId);
    if (u.status !== "invited") fail("wrong_status");
    if (!u.inviteExpiresAt || Date.parse(u.inviteExpiresAt) <= Date.parse(ctx.at)) fail("invite_expired");
    u.status = "active";
    delete u.inviteExpiresAt;
  },
  changeRoles(ctx, { userId, roles, shopId, areaIds }) {
    if (userId === ctx.by) fail("own_access");
    const u = target(ctx, userId);
    if (u.status === "pending" || u.status === "declined") fail("wrong_status");
    if (!roles.includes("owner")) protectOwner(ctx, u);
    const access = grants(ctx, roles, shopId ?? u.shopId, areaIds ?? u.areaIds, u);
    const description = (a: Pick<User, "roles" | "areaIds" | "shopId">) =>
      [...a.roles, a.shopId, ...(a.areaIds ?? [])].filter(Boolean).join(", ");
    ctx.audit("user", userId, description(u), description(access));
    Object.assign(u, access);
    endSessions(ctx, u);
    if (!has(u, "driver")) ctx.state.driverLocations = ctx.state.driverLocations.filter(l => l.userId !== u.id);
  },
  changePhone(ctx, { userId, phone, whatsapp, verifiedWith }) {
    const u = target(ctx, userId);
    required(verifiedWith, "verifiedWith");
    const next = accountNumbers(phone, whatsapp);
    if (ctx.state.users.some(other => other !== u && other.phone && mobile(other.phone) === next.phone)) fail("contact_taken", "phone");
    ctx.audit("user", userId, numbers(u), numbers(next));
    // A new sign-in number ends every session. A new WhatsApp number does not.
    if (mobile(u.phone ?? "") !== next.phone) endSessions(ctx, u);
    Object.assign(u, next);
  },
  setVehicle(ctx, { userId, vehicle }) {
    const u = target(ctx, userId);
    if (!has(u, "driver")) fail("wrong_status");
    const next = vehicle && checkedVehicle(vehicle);
    ctx.audit("user", userId, u.vehicle?.kind, next?.kind);
    u.vehicle = next;
    for (const p of ctx.state.parcels) if (assigned(p, userId)) releaseMisfit(ctx, p);
  },
  suspendUser(ctx, { userId }) {
    if (userId === ctx.by) fail("own_access");
    const u = target(ctx, userId);
    protectOwner(ctx, u);
    if (u.status !== "active") fail("wrong_status");
    u.status = "suspended";
    u.sessions = [];
    goOffline(u);
    ctx.state.driverLocations = ctx.state.driverLocations.filter(l => l.userId !== userId);
  },
  reactivateUser(ctx, { userId }) {
    if (userId === ctx.by) fail("own_access");
    const u = target(ctx, userId);
    if (u.status !== "suspended") fail("wrong_status");
    u.status = "active";
  },
  signOutDevice(ctx, { userId, sessionId }) {
    const u = sessionOwner(ctx, userId);
    if (!u.sessions.some(s => s.id === sessionId)) fail("not_found");
    endSessions(ctx, u, sessionId);
  },
  signOutEverywhere(ctx, { userId }) { endSessions(ctx, sessionOwner(ctx, userId)); },
  saveShop(ctx, { shop }) {
    const current = ctx.state.shops.find(s => s.id === shop.id);
    if (shop.id && !current) fail("not_found");
    name(shop.name);
    if (shop.at && !validPoint(shop.at)) fail("missing_field", "at");
    const id = current?.id ?? ctx.env.newId();
    const { bank, last4 } = shop.payoutAccount;
    const old = current?.payoutAccount;
    // A shop that signed up itself may not have any yet. Once given, they stay.
    if (bank || last4 || !old || old.last4) checkPayoutAccount(bank, last4);
    const updatedAt = old && old.bank === bank && old.last4 === last4 ? old.updatedAt : ctx.at;
    // The shop keeps its own list of pickup places.
    const next = { ...shop, ...accountNumbers(shop.phone, shop.whatsapp), id, payoutAccount: { bank, last4, updatedAt },
      pickupPlaces: current?.pickupPlaces };
    ctx.audit("shop", id, old ? [numbers(current), old.bank, old.last4].filter(Boolean).join(" ") : "",
      [numbers(next), bank, last4].filter(Boolean).join(" "));
    if (current) {
      const moved = current.address.en !== next.address.en || current.address.ar !== next.address.ar ||
        ("at" in next && (current.at?.lat !== next.at?.lat || current.at?.lng !== next.at?.lng));
      Object.assign(current, next);
      // Only waiting shipments still using the shop's address follow this correction.
      if (moved) for (const p of ctx.state.parcels) {
        if (p.shopId === id && p.status === "submitted" && !p.pickup) ctx.event(p, "pickup_changed");
      }
    } else ctx.state.shops.push(next);
  },
  saveArea(ctx, { area }) {
    const current = ctx.state.areas.find(a => a.id === area.id);
    if (area.id && !current) fail("not_found");
    name(area.name);
    if (!isTime(area.cutoff)) fail("missing_field", "cutoff");
    if (!validPoint(area.center)) fail("missing_field", "center");
    if (!isAmount(area.feeAgorot) || !area.feeAgorot) fail("bad_amount", "feeAgorot");
    if (!isAmount(area.dailyCapacity)) fail("bad_amount", "dailyCapacity");
    const id = current?.id ?? ctx.env.newId();
    const price = (a: typeof area) => [a.feeAgorot, a.dailyCapacity, a.cutoff, a.active].join(" ");
    ctx.audit("area", id, current ? price(current) : "", price(area));
    const next = { ...area, id, paused: current?.paused ?? null };
    if (current) Object.assign(current, next);
    else ctx.state.areas.push(next);
  },
  saveSettings(ctx, { settings }) {
    if (!isTime(settings.openFrom) || !isTime(settings.openTo) || settings.openFrom >= settings.openTo) {
      fail("missing_field", "openFrom");
    }
    if (!isAmount(settings.serviceFeeBps) || settings.serviceFeeBps > 10000) fail("bad_amount", "serviceFeeBps");
    if (![settings.maxAmountDueAgorot, settings.returnFeeAgorot, settings.payoutDueDays,
      ...Object.values(settings.sizeSurchargeAgorot)].every(isAmount)) fail("bad_amount");
    const old = ctx.state.settings;
    const keys = (Object.keys(settings) as (keyof typeof settings)[])
      .filter(k => JSON.stringify(settings[k]) !== JSON.stringify(old[k]));
    const changes = (s: typeof settings) => keys.map(k => k + "=" + JSON.stringify(s[k])).join(", ").slice(0, 240);
    ctx.audit("settings", "company", changes(old), changes(settings));
    ctx.state.settings = settings;
  },
} satisfies Partial<Handlers>;
