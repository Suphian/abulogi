import { shopOf } from "./access";
import { accountNumbers } from "./contact";
import { fail, required, type Context, type Handlers } from "./context";
import { emailFor } from "./identity";
import { mobile, validPoint } from "./rules";
import type { Actor, Env, Id, Shop, User } from "./types";
import { checkedVehicle } from "./vehicles";

export function hasPayoutAccount(shop: Shop) {
  return !!shop.payoutAccount.last4;
}

export function checkPayoutAccount(bank: string, last4: string) {
  required(bank, "bank");
  if (!/^\d{4}$/.test(last4)) fail("missing_field", "last4");
}

/** The account a visitor asks for. It doesn't exist until signUp adds it. */
export function newcomer({ phone, email }: Extract<Actor, { kind: "visitor" }>, env: Env): User {
  return { id: env.newId(), name: { en: "", ar: "" }, roles: [], status: "pending", phone, email, sessions: [] };
}

function applicant(ctx: Context, id: Id) {
  ctx.audit("user", id);
  return ctx.state.users.find(u => u.id === id) ?? fail("not_found");
}

export const signup = {
  // Built field by field. The kind of account decides the role, so nobody can ask for another one.
  signUp(ctx, { name, account }) {
    const { users, shops, areas } = ctx.state;
    const { id } = ctx.user;
    const numbers = accountNumbers(ctx.user.phone ?? "");
    const email = ctx.user.email === undefined ? undefined : emailFor(ctx.user.email) ?? fail("bad_email", "email");
    if (users.some(u => u.phone && mobile(u.phone) === numbers.phone)) fail("contact_taken", "phone");
    if (email && users.some(u => u.email && emailFor(u.email) === email)) fail("contact_taken", "email");
    const person = required(name, "name");
    const user = { id, name: { en: person, ar: person }, ...numbers, ...(email && { email }), sessions: [] };

    if (account.kind === "merchant") {
      const shopName = required(account.shopName, "shopName");
      const { address, at } = account.pickup;
      const shop: Shop = {
        id: ctx.env.newId(), name: { en: shopName, ar: shopName }, contactName: person, ...numbers,
        address: { en: required(address.en, "pickup"), ar: required(address.ar, "pickup") },
        ...(at && { at: validPoint(at) ? at : fail("missing_field", "pickup") }),
        status: "active", payoutAccount: { bank: "", last4: "", updatedAt: "" },
      };
      shops.push(shop);
      users.push({ ...user, roles: ["merchant"], status: "active", shopId: shop.id });
    } else if (account.kind === "driver") {
      const vehicle = checkedVehicle({ kind: account.vehicle });
      // No areas would mean all of them.
      const areaIds = [...new Set(account.areaIds)];
      if (!areaIds.length) fail("missing_field", "areaIds");
      if (areaIds.some(areaId => !areas.some(a => a.id === areaId && a.active))) fail("not_found", "areaIds");
      users.push({ ...user, roles: ["driver"], status: "pending", areaIds, vehicle });
    } else fail("not_allowed");
    ctx.audit("user", id);
  },
  approveDriver(ctx, { userId }) {
    const u = applicant(ctx, userId);
    if (u.status !== "pending" && u.status !== "declined") fail("wrong_status");
    u.status = "active";
  },
  declineDriver(ctx, { userId }) {
    const u = applicant(ctx, userId);
    if (u.status !== "pending") fail("wrong_status");
    u.status = "declined";
  },
  // Staff verify a change of account. The shop may only fill in what is missing.
  addPayoutAccount(ctx, { bank, last4 }) {
    const shop = shopOf(ctx.state, ctx.user) ?? fail("not_found");
    if (hasPayoutAccount(shop)) fail("wrong_status");
    checkPayoutAccount(bank, last4);
    shop.payoutAccount = { bank: bank.trim(), last4, updatedAt: ctx.at };
    ctx.audit("shop", shop.id, "", bank.trim() + " " + last4);
  },
} satisfies Partial<Handlers>;
