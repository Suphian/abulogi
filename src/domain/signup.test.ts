import { describe, expect, it } from "vitest";
import { permissions } from "./access";
import { admin, create, dispatch, draft, driver, finance, fixture, freeze, owner, receipt, shop, user,
  approver, proof, window } from "./fixtures";
import {
  auditFor, can, driversFor, execute, ledgerCsv, manifestCsv, ownerReport, parcelsFor, payoutsFor,
  runFor, searchParcels, shopsFor, shopTotals, statementCsv, suggestPlan, usersFor,
  type Actor, type Command, type Role,
} from "./index";
import { personFor } from "./identity";
import { pickupOf, pickupPlacesFor } from "./pickups";
import { hasPayoutAccount } from "./signup";
import { vehicleKinds } from "./vehicles";

const phone = "0599000097";
const visitor: Actor = { kind: "visitor", phone };
const dura = { en: "Dura", ar: "دورا" };
type SignUp = Extract<Command, { type: "signUp" }>;
const store = { name: { en: "Store", ar: "المتجر" }, locality: dura, landmark: "", at: { lat: 31.5, lng: 35.02 } };
const merchant: SignUp = { type: "signUp", name: "Huda", account: {
  kind: "merchant", shopName: "Huda Books", pickup: store } };
const newDriver: SignUp = { type: "signUp", name: "Nabil", account: {
  kind: "driver", vehicle: "motorbike", areaIds: ["dura", "yatta"] } };
const bank: Command = { type: "addPayoutAccount", bank: "Test Bank", last4: "4321" };

function joined(command: SignUp, seeded = false) {
  const f = fixture(seeded);
  const before = f.s;
  f.run(visitor, command);
  const person = personFor(f.s.users, phone)!;
  return { f, before, person, id: person.id, get now() { return personFor(f.s.users, phone)!; } };
}

/** The seed keeps every sample shop's bank details. A new shop starts without them. */
function sold(f: ReturnType<typeof fixture>, who: string, number = "H-1") {
  f.run(who, { ...create, submitKey: number, draft: { ...draft, invoiceNumber: number } });
  const id = f.s.parcels.at(-1)!.id;
  f.run(dispatch, { type: "confirmParcel", parcelId: id, window });
  f.run(dispatch, { type: "assignParcels", parcelIds: [id], assignee: { kind: "driver", userId: driver } });
  f.run(driver, { type: "markPickedUp", parcelId: id });
  f.run(driver, { type: "startDelivery", parcelIds: [id] });
  f.run(driver, { type: "completeDelivery", parcelId: id, ...proof, receipt: { ...receipt, number } });
  f.run(driver, { type: "endShift", countedAgorot: 15000 });
  f.run(finance, { type: "matchRemittance", remittanceId: f.s.remittances.at(-1)!.id });
  return id;
}

describe("a merchant who signs up", () => {
  it("gets a shop, its pickup place and only the merchant role", () => {
    const { f, before, person } = joined(merchant);
    expect(person).toMatchObject({ name: { en: "Huda", ar: "Huda" }, roles: ["merchant"], status: "active", phone });
    const added = f.s.shops.filter(s => !before.shops.some(old => old.id === s.id));
    expect(added).toEqual([{
      id: person.shopId, name: { en: "Huda Books", ar: "Huda Books" }, contactName: "Huda", phone,
      address: dura, at: { lat: 31.5, lng: 35.02 }, pickupPlaces: [{ ...store, id: expect.any(String) }], status: "active",
      payoutAccount: { bank: "", last4: "", updatedAt: "" },
    }]);
    expect(f.s.users.length).toBe(before.users.length + 1);
  });

  it("can send a parcel at once, and dispatch still checks it", () => {
    const { f, id, person } = joined(merchant, true);
    f.run(id, create);
    const [parcel, ...others] = parcelsFor(f.s, user(id));
    expect(others).toEqual([]);
    expect(parcel).toMatchObject({ shopId: person.shopId, status: "submitted" });
    expect(parcelsFor(f.s, user(dispatch)).map(p => p.id)).toContain(parcel.id);
    f.blocked(id, { type: "confirmParcel", parcelId: parcel.id, window }, "not_allowed");
  });

  it("has one saved pickup location, chosen for the first parcel, and cannot be left without it", () => {
    const { f, id } = joined(merchant, true);
    const [place, ...others] = pickupPlacesFor(f.s, user(id));
    expect(others).toEqual([]);
    f.run(id, create);
    expect(pickupOf(f.s, parcelsFor(f.s, user(id))[0])).toEqual(place);
    f.blocked(id, { type: "removePickupPlace", placeId: place.id }, "wrong_status");
  });

  it("sees no other shop, person or money", () => {
    const { f, id, person } = joined(merchant, true);
    const me = user(id);
    expect(shopsFor(f.s, me).map(s => s.id)).toEqual([person.shopId]);
    expect(usersFor(f.s, me).map(u => u.id)).toEqual([id]);
    expect(parcelsFor(f.s, me)).toEqual([]);
    expect(payoutsFor(f.s, me)).toEqual([]);
    expect(auditFor(f.s, me)).toEqual([]);
    expect(driversFor(f.s, me)).toEqual([]);
    expect(statementCsv(f.s, me, "shop-shoes")).toBeNull();
    f.blocked(id, { type: "approvePayout", payoutId: f.s.payouts[0].id }, "not_allowed");
  });

  it("needs a shop name, a person and a pickup location a driver can find", () => {
    const f = fixture();
    const account = merchant.account as Extract<SignUp["account"], { kind: "merchant" }>;
    const tryWith = (change: Partial<typeof account>, field: string, name = "Huda") => {
      const result = execute(freeze(f.s), visitor, { ...merchant, name, account: { ...account, ...change } }, f.env);
      expect(result).toEqual({ ok: false, error: { code: "missing_field", field } });
    };
    tryWith({}, "name", "  ");
    tryWith({ shopName: " " }, "shopName");
    tryWith({ pickup: { ...store, locality: undefined } }, "locality");
    tryWith({ pickup: { ...store, at: { lat: 131, lng: 35 } } }, "at");
    // A town alone is not enough. It takes a pin or a landmark.
    tryWith({ pickup: { ...store, at: undefined } }, "landmark");
    f.run(visitor, { ...merchant, account: { ...account, pickup: { ...store, at: undefined, landmark: " Next to the bakery " } } });
    expect(f.s.shops.at(-1)).toMatchObject({ address: dura, pickupPlaces: [{ locality: dura, landmark: "Next to the bakery" }] });
    expect(f.s.shops.at(-1)!.at).toBeUndefined();
  });
});

describe("a driver who signs up", () => {
  it("waits, with the vehicle and areas they gave", () => {
    const { person, f, before } = joined(newDriver);
    expect(person).toMatchObject({ name: { en: "Nabil", ar: "Nabil" }, roles: ["driver"], status: "pending", phone,
      areaIds: ["dura", "yatta"], vehicle: { kind: "motorbike" } });
    expect(f.s.shops).toEqual(before.shops);
  });

  it.each(["pending", "declined"] as const)("can do and see nothing while %s", state => {
    const { f, id } = joined(newDriver, true);
    if (state === "declined") f.run(admin, { type: "declineDriver", userId: id });
    const me = user(id);
    for (const type of Object.keys(permissions) as Command["type"][]) expect(can(f.s, me, type), type).toBe(false);
    f.blocked(id, { type: "shareLocation", at: { lat: 31.5, lng: 35 }, source: "phone" }, "not_allowed");
    f.blocked(id, { type: "endShift", countedAgorot: 0 }, "not_allowed");
    expect(parcelsFor(f.s, me)).toEqual([]);
    expect(searchParcels(f.s, me, "ABU")).toEqual([]);
    expect(usersFor(f.s, me)).toEqual([]);
    expect(shopsFor(f.s, me)).toEqual([]);
    expect(runFor(f.s, me, id, window.day, f.now)).toBeNull();
    expect(manifestCsv(f.s, me, id, window.day)).toBeNull();
  });

  it("is never offered to dispatch before approval", () => {
    const { f, id } = joined(newDriver, true);
    const waiting = f.s.parcels.find(p => p.status === "confirmed" && !p.hold)!;
    const assign: Command = { type: "assignParcels", parcelIds: [waiting.id], assignee: { kind: "driver", userId: id } };
    expect(driversFor(f.s, user(owner)).map(d => d.id)).not.toContain(id);
    expect(suggestPlan(f.s, user(owner), window.day, f.now)!.runs.map(r => r.driverId)).not.toContain(id);
    expect(execute(f.s, user(owner), assign, f.env).ok).toBe(false);
    f.run(owner, { type: "approveDriver", userId: id });
    expect(driversFor(f.s, user(owner)).map(d => d.id)).toContain(id);
  });

  it("must choose an area, because an empty list would mean every area", () => {
    const f = fixture();
    const account = newDriver.account as Extract<SignUp["account"], { kind: "driver" }>;
    const tryWith = (change: object, code: string, field: string) =>
      expect(execute(freeze(f.s), visitor, { ...newDriver, account: { ...account, ...change } } as Command, f.env))
        .toEqual({ ok: false, error: { code, field } });
    tryWith({ areaIds: [] }, "missing_field", "areaIds");
    tryWith({ areaIds: undefined }, "missing_field", "areaIds");
    tryWith({ areaIds: ["dura", "nowhere"] }, "not_found", "areaIds");
    tryWith({ vehicle: "camel" }, "missing_field", "vehicle");
    f.run(owner, { type: "saveArea", area: { ...f.s.areas.find(a => a.id === "yatta")!, active: false } });
    tryWith({ areaIds: ["yatta"] }, "not_found", "areaIds");
  });

  it("accepts every vehicle on the one list", () => {
    for (const vehicle of vehicleKinds) {
      const { person } = joined({ ...newDriver, account: { kind: "driver", vehicle, areaIds: ["dura"] } });
      expect(person.vehicle).toEqual({ kind: vehicle });
    }
  });
});

describe("who may open an account", () => {
  it("never gives a staff role, whatever the request says", () => {
    const f = fixture();
    const staff: Role[] = ["owner", "admin", "dispatcher", "finance", "payout_approver"];
    for (const kind of [...staff, "buyer", "", undefined]) {
      const forged = { ...newDriver, account: { ...newDriver.account, kind } } as Command;
      expect(execute(freeze(f.s), visitor, forged, f.env)).toMatchObject({ ok: false, error: { code: "not_allowed" } });
    }
    const extra = { roles: ["owner"], status: "active", shopId: "shop-shoes", id: owner, maxStops: 99 };
    f.run(visitor, { ...newDriver, ...extra, account: { ...newDriver.account, ...extra } } as Command);
    const person = personFor(f.s.users, phone)!;
    expect(person).toMatchObject({ roles: ["driver"], status: "pending" });
    expect(person.shopId).toBeUndefined();
    expect(person.maxStops).toBeUndefined();
    expect(person.id).not.toBe(owner);
  });

  it("lets a visitor do nothing but sign up, and a signed-in person not sign up again", () => {
    const f = fixture(true);
    for (const type of Object.keys(permissions) as Command["type"][]) {
      expect(can(f.s, visitor, type), type).toBe(type === "signUp");
    }
    expect(parcelsFor(f.s, visitor)).toEqual([]);
    expect(usersFor(f.s, visitor)).toEqual([]);
    expect(shopsFor(f.s, visitor)).toEqual([]);
    for (const who of [owner, admin, dispatch, driver, shop]) f.blocked(who, merchant, "not_allowed");
  });

  it.each([
    ["a sample merchant", "0599000001"], ["an invited person", "+970 59 900 0016"],
    ["a suspended person", "0599000006"], ["staff, in Arabic digits", "٠٥٩٩٠٠٠٠١١"],
  ])("keeps one account per phone: %s", (_, taken) => {
    const f = fixture();
    for (const command of [merchant, newDriver]) {
      f.blocked({ kind: "visitor", phone: taken }, command, "contact_taken");
    }
  });

  it("keeps one account per phone for people still waiting or turned down", () => {
    const { f, id } = joined(newDriver);
    f.blocked({ kind: "visitor", phone: "+972599000097" }, merchant, "contact_taken");
    f.run(admin, { type: "declineDriver", userId: id });
    f.blocked(visitor, newDriver, "contact_taken");
    f.blocked(admin, { type: "inviteUser", name: dura, roles: ["finance"], phone, email: "new@example.test" }, "contact_taken");
  });

  it.each([
    ["+972 59 900 0097", { phone, whatsapp: "+972599000097" }],
    ["+970 59 900 0097", { phone }],
    ["052 000 0097", { phone: "0520000097" }],
  ])("remembers which code opens WhatsApp for %s", (typed, contact) => {
    for (const command of [merchant, newDriver]) {
      const f = fixture();
      f.run({ kind: "visitor", phone: typed }, command);
      const saved = [f.s.users.at(-1)!, ...(command === merchant ? [f.s.shops.at(-1)!] : [])];
      expect(saved.map(({ phone, whatsapp }) => ({ phone, whatsapp }))).toEqual(saved.map(() => contact));
    }
  });

  it("needs a real mobile number, and keeps an email confirmed at sign-in", () => {
    const f = fixture();
    f.blocked({ kind: "visitor", phone: "12345" }, merchant, "bad_phone");
    f.blocked({ kind: "visitor", phone, email: "nope" }, merchant, "bad_email");
    f.blocked({ kind: "visitor", phone, email: "Owner@AbuLogi.example" }, merchant, "contact_taken");
    f.run({ kind: "visitor", phone: "+970 599 000 097", email: " Huda@Example.test" }, merchant);
    expect(personFor(f.s.users, "huda@example.test")).toMatchObject({ phone, email: "huda@example.test" });
  });
});

describe("approval", () => {
  it("lets an admin or the owner approve, once", () => {
    for (const who of [admin, owner]) {
      const { f, id } = joined(newDriver);
      f.run(who, { type: "approveDriver", userId: id });
      expect(personFor(f.s.users, phone)?.status).toBe("active");
      expect(can(f.s, user(id), "endShift")).toBe(true);
      f.blocked(who, { type: "approveDriver", userId: id }, "wrong_status");
      f.blocked(who, { type: "declineDriver", userId: id }, "wrong_status");
    }
  });

  it("can be refused, and still granted later", () => {
    const { f, id } = joined(newDriver);
    f.run(admin, { type: "declineDriver", userId: id });
    expect(personFor(f.s.users, phone)?.status).toBe("declined");
    f.blocked(admin, { type: "declineDriver", userId: id }, "wrong_status");
    f.blocked(admin, { type: "reactivateUser", userId: id }, "wrong_status");
    f.run(admin, { type: "approveDriver", userId: id });
    expect(personFor(f.s.users, phone)?.status).toBe("active");
  });

  it("is not for anyone else, and only for a driver who asked", () => {
    const { f, id } = joined(newDriver);
    for (const who of [dispatch, finance, approver, shop, driver, id]) {
      f.blocked(who, { type: "approveDriver", userId: id }, "not_allowed");
      f.blocked(who, { type: "declineDriver", userId: id }, "not_allowed");
    }
    for (const type of ["approveDriver", "declineDriver"] as const) {
      f.blocked(admin, { type, userId: "u-invited" }, "wrong_status");
      f.blocked(admin, { type, userId: "u-suspended" }, "wrong_status");
      f.blocked(admin, { type, userId: "nobody" }, "not_found");
    }
  });

  it("cannot be skipped by changing the person's role", () => {
    const { f, id } = joined(newDriver);
    f.blocked(admin, { type: "changeRoles", userId: id, roles: ["finance"] }, "wrong_status");
    f.blocked(admin, { type: "suspendUser", userId: id }, "wrong_status");
    f.blocked(admin, { type: "resendInvite", userId: id }, "wrong_status");
    f.blocked(id, { type: "acceptInvite", userId: id }, "not_allowed");
  });

  it("does not stop them signing out of their own phone", () => {
    const { f, id } = joined(newDriver);
    const device = { id: "phone", device: "AbuLogi", lastSeenAt: f.now.toISOString() };
    const state = freeze({ ...f.s, users: f.s.users.map(u => ({ ...u, sessions: [device] })) });
    const leave = (userId: string) => execute(state, user(id), { type: "signOutDevice", userId, sessionId: "phone" }, f.env);
    const result = leave(id);
    expect(result.ok && personFor(result.value.users, phone)?.sessions).toEqual([]);
    expect(leave(driver)).toMatchObject({ ok: false, error: { code: "not_allowed" } });
  });

  it("is recorded with who did it", () => {
    const { f, id } = joined(newDriver);
    f.run(admin, { type: "declineDriver", userId: id });
    f.run(owner, { type: "approveDriver", userId: id });
    expect(auditFor(f.s, user(owner)).filter(a => a.subject.id === id).map(a => [a.action, a.by]).sort())
      .toEqual([["approveDriver", owner], ["declineDriver", admin], ["signUp", id]]);
  });
});

describe("bank details, asked for later", () => {
  it("must be there before a payout is marked as sent", () => {
    const { f, id, person } = joined(merchant);
    const parcelId = sold(f, id);
    f.run(finance, { type: "preparePayout", shopId: person.shopId!, parcelIds: [parcelId] });
    const payoutId = f.s.payouts[0].id;
    f.run(approver, { type: "approvePayout", payoutId });
    f.blocked(finance, { type: "confirmPayoutSent", payoutId, reference: "T-1" }, "no_bank_details");
    f.run(id, bank);
    f.run(finance, { type: "confirmPayoutSent", payoutId, reference: "T-1" });
    expect(f.s.payouts[0].status).toBe("paid");
  });

  it("can be added once by the shop itself, never for another shop or over existing ones", () => {
    const { f, id, person } = joined(merchant);
    const before = f.s.shops.filter(s => s.id !== person.shopId);
    f.blocked(id, { ...bank, bank: " " } as Command, "missing_field");
    f.blocked(id, { ...bank, last4: "12" } as Command, "missing_field");
    f.run(id, { ...bank, shopId: "shop-shoes" } as Command);
    expect(f.s.shops.find(s => s.id === person.shopId)?.payoutAccount)
      .toEqual({ bank: "Test Bank", last4: "4321", updatedAt: f.now.toISOString() });
    expect(f.s.shops.filter(s => s.id !== person.shopId)).toEqual(before);
    f.blocked(id, { ...bank, last4: "9999" } as Command, "wrong_status");
    f.blocked(shop, bank, "wrong_status");
    for (const who of [admin, finance, driver, dispatch]) f.blocked(who, bank, "not_allowed");
  });

  it("do not stop staff editing the shop, and are not erased by it", () => {
    const { f, person } = joined(merchant);
    const current = () => f.s.shops.find(s => s.id === person.shopId)!;
    f.run(admin, { type: "saveShop", shop: { ...current(), phone: "0569000097" } });
    expect(current()).toMatchObject({ phone: "0569000097", payoutAccount: { bank: "", last4: "", updatedAt: "" } });
    f.blocked(admin, { type: "saveShop", shop: { ...current(), payoutAccount: { bank: "Test Bank", last4: "" } } }, "missing_field");
    f.blocked(admin, { type: "saveShop", shop: { ...current(), payoutAccount: { bank: "", last4: "1234" } } }, "missing_field");
    f.run(admin, { type: "saveShop", shop: { ...current(), payoutAccount: { bank: "Test Bank", last4: "1234" } } });
    expect(hasPayoutAccount(current())).toBe(true);
    f.blocked(admin, { type: "saveShop", shop: { ...current(), payoutAccount: { bank: "", last4: "" } } }, "missing_field");
    f.blocked(admin, { type: "saveShop", shop: { ...current(), id: undefined, payoutAccount: { bank: "", last4: "" } } }, "missing_field");
  });

  it("are not needed by reports, statements or exports", () => {
    const { f, id, person } = joined(merchant);
    const parcelId = sold(f, id);
    const shopId = person.shopId!;
    const o = user(owner);
    expect(shopTotals(f.s, o, shopId, f.now)?.owedAgorot).toBeGreaterThan(0);
    expect(statementCsv(f.s, o, shopId)).toContain(parcelId);
    expect(statementCsv(f.s, user(id), shopId)).toContain(parcelId);
    expect(ledgerCsv(f.s, o, { shopId })).toContain(parcelId);
    expect(ownerReport(f.s, o, window.day, window.day)).not.toBeNull();
  });
});
