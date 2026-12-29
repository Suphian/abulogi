import { expect, it } from "vitest";
import { admin, create, dispatch, draft, driver, fixture, other, owner, shop, user, window } from "./fixtures";
import {
  auditFor, buyerView, cashInHand, dayBoard, dayOf, execute, driverLocationsFor, driversFor, exceptionsFor, issuesFor,
  ledgerCsv, manifestCsv, moneyLedger, overview, ownerReport, parcelFor, parcelsFor, parseShekels, payableParcels,
  payoutsFor, remittancesFor, searchParcels, shopsFor, shopTotals, statementCsv, trackFor, usersFor,
  type Actor, type Command,
} from "./index";

it("deduplicates per shop, ignores cancelled invoices and keeps the agreed fee on size edits", () => {
  const f = fixture();
  const first = f.run(shop, create);
  expect(f.run(shop, create)).toBe(first);
  const duplicate = { ...create, submitKey: "other", draft: { ...draft, invoiceNumber: " s- 1 50" } };
  f.blocked(shop, duplicate, "duplicate_invoice");
  f.run("u-shop-phones", duplicate);
  f.run(shop, { type: "editParcel", parcelId: "ABU-1", draft: { ...draft, size: "large" } });
  expect(f.parcel().feeAgorot).toBe(draft.feeAgorot);
  expect(f.parcel().amountDueAgorot).toBe(15000);
  f.run(shop, { type: "editParcel", parcelId: "ABU-1", draft: { ...draft, size: "large", feeAgorot: 2500 } });
  expect(f.parcel().feeAgorot).toBe(2500);
  expect(f.parcel().amountDueAgorot).toBe(15500);
  f.run(shop, { type: "cancelParcel", parcelId: "ABU-1", reason: "Change" });
  f.run(shop, duplicate);
  expect(f.s.parcels).toHaveLength(3);
});

it.each([["0599000001", "0599000001"], ["0569000001", "0569000001"],
  ["+970 59 900 0001", "0599000001"], ["+972569000001", "0569000001"],
  // Israeli SIMs are common in the West Bank, so their mobile numbers are accepted on purpose.
  ["0529000001", "0529000001"], ["+972 52 900 0001", "0529000001"]])("normalizes %s", (phone, expected) => {
  const f = fixture();
  f.run(shop, { ...create, draft: { ...draft, buyer: { ...draft.buyer, phone } } });
  expect(f.parcel().buyer.phone).toBe(expected);
});

it("validates mobile, payment type, limit and whole agorot", () => {
  const f = fixture();
  for (const phone of ["0579000001", "+970529000001", "05990001", "+965599000001", ""]) {
    f.blocked(shop, { ...create, draft: { ...draft, buyer: { ...draft.buyer, phone } } }, "bad_phone");
  }
  for (const itemAgorot of [0, -5, 1.1, Infinity]) {
    f.blocked(shop, { ...create, draft: { ...draft, itemAgorot } }, "bad_amount");
    f.blocked(shop, { ...create, draft: { ...draft, feeAgorot: itemAgorot } }, "bad_amount");
  }
  f.blocked(shop, { ...create, draft: { ...draft, payment: "prepaid" } }, "bad_amount");
  const limit = f.s.settings.maxAmountDueAgorot;
  f.blocked(shop, { ...create, draft: { ...draft, itemAgorot: limit - draft.feeAgorot + 1 } }, "amount_over_limit");
  f.run(shop, { ...create, draft: { ...draft, itemAgorot: limit - draft.feeAgorot } });
  expect(parseShekels("١٥٠٫٥")).toBe(15050);
  expect(parseShekels("0.29")).toBe(29);
  for (const bad of ["-1", "10.345", "Infinity", "+22", "1e5", ""]) expect(parseShekels(bad)).toBeNull();
});

it("uses the Hebron calendar in winter and summer", () => {
  expect(dayOf(new Date("2026-12-25T22:00:00Z"))).toBe("2026-12-26");
  expect(dayOf(new Date("2026-07-01T21:00:00Z"))).toBe("2026-07-02");
});

it.each([
  ["2026-12-25T12:01:00Z", "2026-12-25", "14:01", "17:01"],
  ["2026-07-01T20:58:00Z", "2026-07-01", "23:58", "23:59"],
  ["2026-12-25T21:59:30Z", "2026-12-25", "23:59", "23:59"],
  ["2026-12-25T22:00:00Z", "2026-12-26", "00:00", "03:00"],
])("puts ASAP orders on the board at %s", (at, day, from, to) => {
  const f = fixture();
  f.now.setTime(Date.parse(at));
  f.s.settings.workDays = [];
  f.run(shop, create);
  expect(f.parcel()).toMatchObject({ status: "submitted", assignee: null, window: { day, from, to } });
});

it("accepts scheduled pickups through exactly two weeks and reports invalid times on pickupAt", () => {
  const f = fixture();
  const schedule = (pickupAt: string) => ({ ...create, draft: { ...draft, pickupAt } });
  const limit = +f.now + 14 * 86400000;
  for (const at of ["invalid", "", new Date(+f.now - 1).toISOString(), new Date(limit + 1).toISOString()]) {
    expect(execute(f.s, user(shop), schedule(at), f.env)).toMatchObject({ ok: false, error: { field: "pickupAt" } });
  }
  f.run(shop, schedule(new Date(limit).toISOString()));
  expect(f.parcel()).toMatchObject({ status: "submitted", assignee: null,
    window: { day: "2027-01-08", from: "12:00", to: "15:00" } });
  expect(dayBoard(f.s, user(dispatch), window.day, f.now)?.finding.map(p => p.id)).toEqual(["ABU-1"]);
});

it("prevents self-management and loss of the last active owner", () => {
  const f = fixture();
  f.blocked(owner, { type: "changeRoles", userId: owner, roles: ["admin"] }, "own_access");
  f.blocked(admin, { type: "suspendUser", userId: admin }, "own_access");
  f.blocked(admin, { type: "reactivateUser", userId: admin }, "own_access");
  f.blocked(admin, { type: "suspendUser", userId: owner }, "last_owner");
  f.blocked(admin, { type: "changeRoles", userId: owner, roles: ["admin"] }, "last_owner");
  f.blocked(admin, { type: "changeRoles", userId: dispatch, roles: ["owner"] }, "not_allowed");
  f.blocked(admin, { type: "inviteUser", roles: ["owner"], email: "a@example.test", name: draft.buyer.locality }, "not_allowed");
  f.run(owner, { type: "changeRoles", userId: dispatch, roles: ["owner"] });
  f.run(admin, { type: "suspendUser", userId: owner });
});

it("expires, renews and consumes invitations once at verified sign-in", () => {
  const f = fixture();
  const invite = { type: "inviteUser", roles: ["driver"], name: draft.buyer.locality } as const;
  f.blocked(admin, { ...invite, roles: ["driver"], phone: "0599000098" }, "missing_field");
  f.blocked(admin, { ...invite, roles: ["finance"], email: "new@example.test" }, "missing_field");
  f.run(admin, { ...invite, roles: ["driver"], phone: "0599000098", email: "new@example.test" });
  f.blocked(admin, { ...invite, roles: ["finance"], phone: "0599000097", email: "NEW@example.test" }, "contact_taken");
  const invited = f.s.users.at(-1)!;
  const userId = invited.id;
  expect(Date.parse(invited.inviteExpiresAt!) - +f.now).toBe(7 * 86400000);
  f.now.setTime(+f.now + 7 * 86400000);
  f.blocked(userId, { type: "acceptInvite", userId }, "invite_expired");
  f.blocked(userId, { type: "acceptInvite", userId: "u-invited" }, "not_allowed");
  f.run(admin, { type: "resendInvite", userId });
  f.run(userId, { type: "acceptInvite", userId });
  expect(f.s.users.at(-1)?.status).toBe("active");
  f.blocked(admin, { type: "acceptInvite", userId }, "wrong_status");
});

it.each<Command>([
  { type: "suspendUser", userId: driver },
  { type: "changeRoles", userId: driver, roles: ["dispatcher"] },
  { type: "changePhone", userId: driver, phone: "0599000099", verifiedWith: "Previous phone" },
])("revokes all devices for $type", command => {
  const f = fixture();
  f.s.users.find(u => u.id === driver)!.sessions.push({ id: "id", device: "Phone", lastSeenAt: f.now.toISOString() });
  if (command.type === "changePhone") f.blocked(admin, { ...command, verifiedWith: " " }, "missing_field");
  f.run(admin, command);
  expect(f.s.users.find(u => u.id === driver)?.sessions).toHaveLength(0);
  if (command.type !== "suspendUser") expect(f.s.audit[0].before).not.toBe(f.s.audit[0].after);
});

it("audits changes to prices, bank details and settings with before and after values", () => {
  const f = fixture();
  f.run(admin, { type: "saveShop", shop: { ...f.s.shops[0], payoutAccount: { bank: "Test Bank", last4: "1234" } } });
  f.run(admin, { type: "saveArea", area: { ...f.s.areas[0], feeAgorot: 3000 } });
  f.run(admin, { type: "saveSettings", settings: { ...f.s.settings, maxAmountDueAgorot: 90000 } });
  for (const a of f.s.audit) {
    expect(a.before).toBeTruthy();
    expect(a.after).toBeTruthy();
    expect(a.before).not.toBe(a.after);
  }
});

it("keeps a single latest position and exposes coordinates exclusively through the authorized read", () => {
  const f = fixture(true);
  const before = f.s.audit.length;
  const coordinate = { lat: 31.87654321, lng: 35.12345678 };
  const update = { type: "shareLocation", source: "phone", at: coordinate } as const;
  f.run(driver, update);
  f.run(other, { ...update, at: { lat: 31.77, lng: 35.22 } });
  f.run(driver, update);
  expect(f.s.driverLocations.length).toBe(2);
  expect(f.s.audit.length).toBe(before);
  const token = f.s.parcels[0].buyerToken;
  const people: Actor[] = [...f.s.users.map(u => user(u.id)), { kind: "buyer", token }];
  for (const a of people) {
    const id = a.kind === "user" ? a.userId : "";
    const canSee = [dispatch, owner, admin].includes(id);
    expect(driverLocationsFor(f.s, a).length).toBe(canSee ? 2 : 0);
    const s = f.s, date = window.day, key = "shop-shoes";
    const otherReads = [
      parcelsFor(s, a), searchParcels(s, a, ""), s.parcels.map(p => parcelFor(s, a, p.id)),
      s.parcels.map(p => buyerView(s, p.buyerToken)), exceptionsFor(s, a, f.now),
      issuesFor(s, a), usersFor(s, a), shopsFor(s, a), driversFor(s, a), remittancesFor(s, a),
      payoutsFor(s, a), payableParcels(s, a, key), cashInHand(s, id), moneyLedger(s, a),
      overview(s, a, f.now), s.parcels.map(p => trackFor(s, a, p.id)), shopTotals(s, a, key, f.now),
      ownerReport(s, a, date, date), auditFor(s, a), statementCsv(s, a, key), manifestCsv(s, a, driver, date), ledgerCsv(s, a),
      s.messages,
    ];
    for (const loc of s.driverLocations) {
      const output = JSON.stringify(otherReads);
      expect(output).not.toContain(String(loc.lat));
      expect(output).not.toContain(String(loc.lng));
    }
  }
  f.run(driver, { type: "stopSharingLocation" });
  expect(f.s.driverLocations.map(l => l.userId)).toEqual([other]);
  expect(f.s.audit.length).toBe(before);
});

it("locks the rate on creation, including subsequent edits", () => {
  const f = fixture();
  f.run(shop, create);
  for (const serviceFeeBps of [-1, 10001, 1.3, NaN]) {
    f.blocked(admin, { type: "saveSettings", settings: { ...f.s.settings, serviceFeeBps } }, "bad_amount");
  }
  f.run(admin, { type: "saveSettings", settings: { ...f.s.settings, serviceFeeBps: 300 } });
  f.run(shop, { type: "editParcel", parcelId: "ABU-1", draft: { ...draft, itemAgorot: 20000 } });
  expect(f.parcel().serviceFeeAgorot).toBe(550);
  f.run(shop, { ...create, submitKey: "next", draft: { ...draft, invoiceNumber: "B", itemAgorot: 20000 } });
  expect(f.parcel("ABU-2").serviceFeeAgorot).toBe(660);
});
