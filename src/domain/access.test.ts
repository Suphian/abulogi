import { describe, expect, it } from "vitest";
import { permissions } from "./access";
import { pickupCancellation } from "./dispatch";
import { driverLoad } from "./shift";
import { admin, approver, create, dispatch, draft, driver, finance, fixture, freeze, other, owner,
  proof, receipt, shop, user, window } from "./fixtures";
import {
  auditFor, buyerView, can, cashInHand, driverLocationsFor, driversFor, exceptionsFor, execute,
  issuesFor, ledgerCsv, manifestCsv, moneyLedger, offersFor, overview, ownerReport, parcelFor, parcelsFor,
  payableParcels, payoutsFor, previewCarrierRows, remittancesFor, searchParcels, shopsFor, shopTotals,
  statementCsv, suggestPlan, trackFor, usersFor, type Actor, type Command, type Parcel, type Role,
} from "./index";

const base = fixture(true);
const newDriver: Extract<Command, { type: "signUp" }> = { type: "signUp", name: "Nabil",
  account: { kind: "driver", vehicle: "car", areaIds: ["dura"] } };
base.run({ kind: "visitor", phone: "0599000097" }, newDriver);
const s = freeze(base.s);
const applicant = s.users.at(-1)!.id;
const noBank = s.shops.map(x => ({ ...x, payoutAccount: { bank: "", last4: "", updatedAt: "" } }));
const mine = s.parcels.find(p => p.shopId === "shop-shoes" && p.status === "out_for_delivery")!;
const foreign = s.parcels.find(p => p.shopId === "shop-phones" && p.status === "submitted" && !p.hold)!;
const [saved, theirs] = [mine, foreign].map(p => s.customers!.find(c => c.parcelIds.includes(p.id))!);
const buyer: Actor = { kind: "buyer", token: mine.buyerToken };
const roleActors: Record<Role | "buyer" | "visitor", Actor> = {
  visitor: { kind: "visitor", phone: "0599000096" },
  admin: user(admin), dispatcher: user(dispatch), finance: user(finance), owner: user(owner),
  merchant: user(shop), driver: user(driver), payout_approver: user(approver), buyer,
};
const commands = Object.keys(permissions) as Command["type"][];

// Each allowed grant gets an executable example. Use the carrier for dispatch's scans.
function examples(role: Role | "buyer" | "visitor") {
  const parcelId = mine.id, parcelIds = [parcelId];
  const held = s.parcels.find(p => p.hold?.reason === "other")!;
  const failed = s.parcels.find(p => p.status === "attempt_failed")!;
  const partial = s.parcels.find(p => p.money === "part_paid")!;
  const submitted = s.parcels.find(p => p.status === "submitted" && !p.hold && p.shopId === "shop-shoes")!;
  const confirmed = s.parcels.find(p => p.status === "confirmed" && !p.hold && p.assignee?.kind === "carrier")!;
  const ready = s.parcels.find(p => p.money === "reconciled" && p.payment === "on_delivery" &&
    p.entries.length === 1 && p.entries[0].kind === "payment")!;
  const payoutId = s.payouts.find(b => b.status === "prepared")!.id;
  const userId = role === "merchant" ? shop : role === "driver" ? driver :
    role === "buyer" ? "" : "u-" + (role === "payout_approver" ? "approver" : role === "dispatcher" ? "dispatch" : role);
  return {
    signUp: newDriver, addPayoutAccount: { type: "addPayoutAccount", bank: "Bank", last4: "1234" },
    approveDriver: { type: "approveDriver", userId: applicant }, declineDriver: { type: "declineDriver", userId: applicant },
    addParcelPhoto: { type: "addParcelPhoto", parcelId, photoId: "picture-1", stage: "delivery" },
    acceptOffer: { type: "acceptOffer", parcelIds: [submitted.id], terms: "" },
    passOffer: { type: "passOffer", parcelIds: [submitted.id], terms: "" },
    raiseFee: { type: "raiseFee", parcelId: submitted.id, feeAgorot: submitted.feeAgorot + 100 },
    createParcel: create, editParcel: { type: "editParcel", parcelId: submitted.id, draft },
    cancelParcel: { type: "cancelParcel", parcelId: submitted.id, reason: "Exchange" },
    requestReturn: { type: "requestReturn", parcelId, reason: "Wrong size" },
    changePickup: { type: "changePickup", parcelId: submitted.id, pickup: { placeId: "shop-shoes" } },
    savePickupPlace: { type: "savePickupPlace", place: { ...s.shops[0].pickupPlaces![0], landmark: "Side door" } },
    setDefaultPickupPlace: { type: "setDefaultPickupPlace", placeId: "shop-shoes-warehouse" },
    removePickupPlace: { type: "removePickupPlace", placeId: "shop-shoes-warehouse" },
    openIssue: { type: "openIssue", parcelId, kind: "claim", topic: "lost", note: "Missing" },
    changeWindow: { type: "changeWindow", parcelId, window: { ...window, from: "12:00" } },
    assignParcels: { type: "assignParcels", parcelIds: [confirmed.id], assignee: { kind: "driver", userId: driver } },
    reorderStops: { type: "reorderStops", driverId: driver, parcelIds },
    applyPlan: { type: "applyPlan", day: window.day, runs: suggestPlan(s, user(dispatch), window.day, base.now)!.runs },
    placeHold: { type: "placeHold", parcelId, reason: "other" },
    liftHold: { type: "liftHold", parcelId: held.id },
    logContact: { type: "logContact", parcelId, who: "buyer", note: "Called" },
    scheduleRetry: { type: "scheduleRetry", parcelId: failed.id, buyerAgreed: true, window },
    startReturn: { type: "startReturn", parcelId, reason: "Exchange" },
    resolveIssue: { type: "resolveIssue", issueId: s.issues[0].id, resolution: "Found" },
    pauseArea: { type: "pauseArea", areaId: "hebron", reason: "Weather" },
    resumeArea: { type: "resumeArea", areaId: "yatta" },
    importCarrierReport: { type: "importCarrierReport", rows: [{ line: 1, parcelId: confirmed.id, outcome: "delivered",
      amountAgorot: confirmed.amountDueAgorot, receiptNumber: "New", method: "cash", at: base.now.toISOString(), signedBy: "A" }] },
    markPickedUp: { type: "markPickedUp", parcelId },
    cancelPickup: pickupCancellation(mine),
    startDelivery: { type: "startDelivery", parcelIds },
    sendDriverUpdate: { type: "sendDriverUpdate", parcelIds, update: { kind: "on_time" } },
    shareLocation: { type: "shareLocation", at: { lat: 31, lng: 35 }, source: "phone" },
    stopSharingLocation: { type: "stopSharingLocation" },
    setOnline: { type: "setOnline", online: false },
    completeDelivery: { type: "completeDelivery", parcelId, ...proof,
      receipt: { ...receipt, amountAgorot: s.parcels.find(p => p.id === parcelId)!.amountDueAgorot } },
    recordPayment: { type: "recordPayment", parcelId: partial.id, receipt: { ...receipt, amountAgorot: 5000 } },
    reportFailure: { type: "reportFailure", parcelId, reason: "no_answer", owner: "dispatch" },
    handBackReturn: { type: "handBackReturn", parcelId, receivedBy: "Seller" },
    endShift: { type: "endShift", countedAgorot: cashInHand(s, driver).handOverAgorot,
      carry: { parcelIds: driverLoad(s, user(driver)).map(p => p.id), reason: "Late pickup", until: "2026-12-26" } },
    importOrders: { type: "importOrders", rows: [draft] },
    assignBalance: { type: "assignBalance", parcelId: partial.id, userId: finance, dueDay: window.day },
    inspectReturn: { type: "inspectReturn", parcelId: s.parcels.find(p => p.inspectionPending)!.id, condition: "sellable" },
    recordCarrierTransfer: { type: "recordCarrierTransfer", reference: "CT1", receivedAgorot: 11800,
      parcelIds: [s.parcels.find(p => p.assignee?.kind === "carrier" && p.money === "collected")!.id] },
    issueRefund: { type: "issueRefund", parcelId: ready.id, amountAgorot: 2000, reason: "Exchange", method: "cash", number: "RF" },
    waiveBalance: { type: "waiveBalance", parcelId: partial.id, reason: "Discount" },
    markDriverPaid: { type: "markDriverPaid", remittanceId: s.remittances.find(r => r.driverOwedAgorot)!.id },
    matchRemittance: { type: "matchRemittance", remittanceId: s.remittances.find(r => r.status === "submitted")!.id },
    resolveShortage: { type: "resolveShortage", remittanceId: s.remittances.find(r => r.status === "short")!.id, note: "Found" },
    preparePayout: { type: "preparePayout", shopId: ready.shopId, parcelIds: [ready.id] },
    approvePayout: { type: "approvePayout", payoutId },
    rejectPayout: { type: "rejectPayout", payoutId, note: "Check" },
    confirmPayoutSent: { type: "confirmPayoutSent", payoutId: s.payouts.find(b => b.status === "approved")!.id, reference: "X" },
    sendOverdueNotices: { type: "sendOverdueNotices" },
    inviteUser: { type: "inviteUser", name: mine.buyer.locality, roles: ["finance"], phone: "0599000098", email: "a@example.test" },
    resendInvite: { type: "resendInvite", userId: "u-invited" }, acceptInvite: { type: "acceptInvite", userId: "u-invited" },
    changeRoles: { type: "changeRoles", userId: dispatch, roles: ["finance"] },
    changePhone: { type: "changePhone", userId: driver, phone: "0569000001", verifiedWith: "SMS" },
    setVehicle: { type: "setVehicle", userId: driver, vehicle: { kind: "van" } },
    suspendUser: { type: "suspendUser", userId: driver }, reactivateUser: { type: "reactivateUser", userId: "u-suspended" },
    signOutDevice: { type: "signOutDevice", userId, sessionId: "device" },
    signOutEverywhere: { type: "signOutEverywhere", userId },
    saveShop: { type: "saveShop", shop: s.shops[0] }, saveArea: { type: "saveArea", area: s.areas[0] },
    saveSettings: { type: "saveSettings", settings: s.settings },
    optimizeRoute: { type: "optimizeRoute" },
    saveShopSettings: { type: "saveShopSettings", contactName: "Huda", phone: "0569000123", defaults: { size: "large" } },
    saveCustomer: { type: "saveCustomer", customer: { id: saved.id, name: "Safa", phone: saved.phone } },
    removeCustomer: { type: "removeCustomer", customerId: saved.id },
    buyerComplaint: { type: "buyerComplaint", note: "Late" }, buyerRating: { type: "buyerRating", stars: 4 },
    buyerSupport: { type: "buyerSupport", note: "Where is it?" },
    sendChat: { type: "sendChat", text: "Hello",
      contact: role === "buyer" ? "shop" : role === "dispatcher" || role === "owner" ? "user:" + admin : "support" },
    readChat: { type: "readChat",
      contact: role === "buyer" ? "shop" : role === "dispatcher" || role === "owner" ? "user:" + admin : "support" },
    buyerConfirm: { type: "buyerConfirm" }, buyerDirections: { type: "buyerDirections", landmark: "Gate" },
    buyerReschedule: { type: "buyerReschedule", preferredDay: window.day }, buyerRefuse: { type: "buyerRefuse", reason: "Wrong item" },
  } satisfies { [K in Command["type"]]: Extract<Command, { type: K }> };
}

describe.each(Object.keys(roleActors) as (Role | "buyer" | "visitor")[])("%s grants", role => {
  const a = roleActors[role];
  const samples = examples(role);
  it.each(commands)("%s", type => {
    const allowed = permissions[type].includes(role);
    expect(can(s, a, type)).toBe(allowed);
    const parcel: Parcel = { ...mine, history: [], assignee: role === "driver" ? mine.assignee : { kind: "carrier" } };
    if (type === "markPickedUp" || type === "cancelPickup") parcel.status = "confirmed";
    if (type === "cancelPickup") parcel.history = mine.history;
    if (type === "startDelivery") parcel.status = "picked_up";
    if (type === "handBackReturn") parcel.status = "returning";
    const state = { ...s, parcels: s.parcels.map(p => p === mine && permissions[type].includes("driver") ? parcel : p),
      shops: type === "addPayoutAccount" ? noBank : s.shops,
      users: s.users.map(u => ({ ...u, online: u.id === driver, sessions: [{ id: "device", device: "Phone", lastSeenAt: base.now.toISOString() }] })) };
    // A driver with no prior commitments can reach the warehouse before the deadline.
    if (role === "driver" && (type === "acceptOffer" || type === "passOffer")) {
      state.parcels = state.parcels.filter(p => !p.assignee);
      const offer = samples[type];
      offer.terms = offersFor(state, a, base.now).find(o => o.parcelIds.join() === offer.parcelIds.join())!.terms;
    }
    const actor = type === "inspectReturn" && role === "merchant" ? user("u-shop-phones") : a;
    const result = execute(freeze(state), actor, samples[type], base.env);
    if (allowed) {
      expect(result.ok ? "ok" : result.error.code).toBe("ok");
      if (result.ok && type === "passOffer") expect(result.value.offerAnswers?.at(-1)?.driverId).toBe(driver);
      else if (result.ok && !["shareLocation", "stopSharingLocation", "setOnline", "readChat"].includes(type)) {
        expect(result.value.audit.at(-1)?.action).toBe(type === "applyPlan" || type === "acceptOffer" ? "assignParcels" : type);
      }
    } else {
      const expected = type === "approvePayout" && role === "finance" ? "own_payout" : "not_allowed";
      expect(result).toMatchObject({ ok: false, error: { code: expected } });
    }
  });
});

it("scopes every merchant read and command, including mixed batches and sign-outs", () => {
  const a = user(shop);
  expect(parcelsFor(s, a).every(p => p.shopId === mine.shopId)).toBe(true);
  expect(searchParcels(s, a, foreign.id)).toEqual([]);
  expect(parcelFor(s, a, foreign.id)).toBeNull();
  expect(trackFor(s, a, foreign.id)).toEqual([]);
  expect(shopsFor(s, a).map(x => x.id)).toEqual([mine.shopId]);
  expect(usersFor(s, a).map(x => x.id)).toEqual([shop]);
  expect(issuesFor(s, a).map(i => i.parcelId)).toEqual([mine.id]);
  expect(payoutsFor(s, a).every(b => b.shopId === mine.shopId)).toBe(true);
  expect(statementCsv(s, a, mine.shopId)).not.toContain(foreign.id);
  expect(statementCsv(s, a, foreign.shopId)).toBeNull();
  expect(shopTotals(s, a, foreign.shopId, base.now)).toBeNull();
  expect(payableParcels(s, a, foreign.shopId)).toEqual([]);
  expect(manifestCsv(s, a, driver, window.day)).toBeNull();
  expect(ledgerCsv(s, a, { shopId: foreign.shopId })).toBeNull();
  expect(ownerReport(s, a, window.day, window.day)).toBeNull();
  expect(overview(s, a, base.now)).toBeNull();
  for (const rows of [auditFor(s, a), exceptionsFor(s, a, base.now), driversFor(s, a), driverLocationsFor(s, a),
    moneyLedger(s, a), remittancesFor(s, a)]) expect(rows).toEqual([]);
  expect(cashInHand(s, shop).entries).toEqual([]);
  const samples = examples("merchant");
  const previews = samples.importCarrierReport.rows.map(row => ({ row, raw: "", line: 1, problem: null }));
  expect(previewCarrierRows(s, a, previews)[0].problem).toBe("not_allowed");
  for (const type of commands.filter(k => permissions[k].includes("merchant"))) {
    if (type === "sendChat" || type === "readChat") {
      const forged = { ...samples[type], contact: "customer:" + foreign.id };
      expect(execute(s, a, forged, base.env)).toMatchObject({ ok: false, error: { code: "not_allowed" } });
      continue;
    }
    if (type === "addPayoutAccount") {
      const forged = { ...samples.addPayoutAccount, shopId: foreign.shopId };
      const result = execute({ ...s, shops: noBank }, a, forged, base.env);
      expect(result.ok && result.value.shops.filter(x => x.payoutAccount.last4).map(x => x.id)).toEqual([mine.shopId]);
      continue;
    }
    if (type === "importOrders") {
      const forged = { ...samples.importOrders, shopId: foreign.shopId };
      const result = execute(s, a, forged, base.env);
      expect(result.ok && result.value.parcels.at(-1)?.shopId).toBe(mine.shopId);
      continue;
    }
    if (type === "saveShopSettings") {
      const forged = { ...samples.saveShopSettings, id: foreign.shopId, shopId: foreign.shopId };
      const result = execute(s, a, forged, base.env);
      const others = (shops: typeof s.shops) => shops.filter(x => x.id !== mine.shopId);
      expect(result.ok && others(result.value.shops)).toEqual(others(s.shops));
      continue;
    }
    if (type === "savePickupPlace" || type === "setDefaultPickupPlace" || type === "removePickupPlace") {
      const id = "shop-phones-warehouse";
      const forged = { ...samples[type], placeId: id, place: { ...s.shops[1].pickupPlaces![1], id } };
      expect(execute(s, a, forged, base.env)).toMatchObject({ ok: false, error: { code: "not_found" } });
      continue;
    }
    if (type === "createParcel") {
      const result = execute(s, a, { ...create, submitKey: foreign.submitKey,
        draft: { ...draft, invoiceNumber: foreign.invoiceNumber } }, base.env);
      expect(result.ok && result.value.parcels.at(-1)?.shopId).toBe(mine.shopId);
      continue;
    }
    const cmd = { ...samples[type], parcelId: foreign.id, parcelIds: [mine.id, foreign.id], userId: "u-shop-phones",
      customerId: theirs.id, customer: { ...samples.saveCustomer.customer, id: theirs.id } };
    expect(execute(s, a, cmd, base.env)).toMatchObject({ ok: false, error: { code: "not_found" } });
  }
});

it("limits driver, dispatcher and private token writes and reads to their own work", () => {
  const a = user(other);
  expect(parcelFor(s, a, mine.id)).toBeNull();
  expect(execute(s, a, examples("driver").completeDelivery, base.env)).toMatchObject({ error: { code: "not_found" } });
  const limited = { ...s, users: s.users.map(u => u.id === dispatch ? { ...u, areaIds: ["hebron"] } : u) };
  const d = user(dispatch);
  expect(parcelsFor(limited, d).every(p => p.buyer.areaId === "hebron")).toBe(true);
  expect(issuesFor(limited, d).every(i => parcelFor(limited, d, i.parcelId))).toBe(true);
  expect(execute(limited, d, { type: "assignParcels", parcelIds: [foreign.id], assignee: { kind: "carrier" } }, base.env))
    .toMatchObject({ error: { code: "not_found" } });
  expect(execute(limited, d, { type: "pauseArea", areaId: "dura", reason: "Snow" }, base.env))
    .toMatchObject({ error: { code: "not_found" } });
  expect(parcelsFor(s, buyer)).toEqual([]);
  expect(trackFor(s, buyer, foreign.id)).toEqual([]);
  expect(buyerView(s, "bad")).toBeNull();
  const result = execute(s, buyer, { type: "buyerRefuse", reason: "No" }, base.env);
  expect(result.ok && result.value.parcels.find(p => p.id === mine.id)?.hold?.reason).toBe("buyer_refused");
  expect(result.ok && result.value.parcels.filter(p => p.id !== mine.id)).toEqual(s.parcels.filter(p => p.id !== mine.id));
});

it("keeps tokens, staff notes and settlement details out of restricted views", () => {
  for (const role of Object.keys(roleActors) as (keyof typeof roleActors)[]) {
    const rows = parcelsFor(s, roleActors[role]);
    expect(rows.every(p => !!p.buyerToken === (role === "dispatcher"))).toBe(true);
  }
  const merchant = parcelsFor(s, user(shop));
  expect(merchant.every(p => !p.hold?.note && p.history.every(e => !e.note))).toBe(true);
  for (const p of parcelsFor(s, user(driver))) {
    const raw = s.parcels.find(row => row.id === p.id)!;
    expect(p.feeAgorot).toBe(raw.assignee?.kind === "driver" && raw.assignee.userId === driver ? raw.feeAgorot : 0);
    expect(p).toMatchObject({ serviceFeeBps: 0, serviceFeeAgorot: 0, returnFeeAgorot: 0 });
    expect(p.cancelledDrivers).toBeUndefined();
    expect(p.prepaidAgorot).toBeUndefined();
    expect(p.feePayoutId).toBeUndefined();
    expect(p.entries.every(e => !e.remittanceId && !e.payoutId && e.stage === "held")).toBe(true);
  }
  expect(payoutsFor(s, user(driver))).toEqual([]);
  expect(remittancesFor(s, user(driver))).toEqual([]);
});

it.each(["u-invited", "u-suspended"])("blocks all workspace activity for %s", id => {
  const a = user(id);
  expect(commands.some(type => can(s, a, type))).toBe(false);
  expect(parcelsFor(s, a)).toEqual([]);
  expect(usersFor(s, a)).toEqual([]);
  expect(execute(s, a, examples("dispatcher").assignParcels, base.env)).toMatchObject({ error: { code: "not_allowed" } });
});
