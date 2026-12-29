import { expect, it } from "vitest";
import * as api from "./index";
import type { Actor, AppState, DomainApi } from "./index";
import { driverHandovers, forDriver } from "./reads";
import { balanceFollowUpsFor, collectorsFor } from "./balanceFollowUps";
import { briefingFor } from "./briefing";
import { chatsFor } from "./chat";
import { conversationsFor } from "./conversations";
import { whereabouts } from "./whereabouts";
import { pickupCancellation } from "./dispatch";
import { driverChatsFor } from "./driverChat";
import { codFor, customersFor, nextInvoiceFor, salesCsv, salesFor } from "./merchant";
import { inspectionFor, lastDropOffFor } from "./merchantHistory";
import { parcelViews } from "./parcelViews";
import { buyerProfileFor, shopProfileFor } from "./people";
import { localNumber, whatsappFor } from "./phone";
import { photosFor, scopePhotos } from "./photos";
import { relayFor } from "./relay";
import { codeText, manifestRow, paperBuyer, scopeContacts } from "./contacts";
import { carryFor, driverLoad } from "./shift";
import { parcelDefaultsFor, shopSettingsFor } from "./shopSettings";
import { weekFor } from "./week";
import { historyRows } from "../features/history/rows";
import { searchLocalizedParcels } from "../i18n/parcelSearch";
import {
  admin, dispatch, draft, driver, finance, fixture, freeze, other, owner, proof, receipt, shop, user, window,
} from "./fixtures";

// Adding an actor-based read to the API also requires exercising it here.
type Reads = { [K in keyof DomainApi]: DomainApi[K] extends
  (s: AppState, a: Actor, ...args: never[]) => unknown ? K : never }[keyof DomainApi];

function allReads(s: AppState, a: Actor, id: string, now: Date) {
  const day = api.dayOf(now);
  const shopId = "shop-shoes";
  const parcels = api.parcelsFor(s, a);
  const shops = api.shopsFor(s, a);
  const reads = {
    parcelsFor: parcels, parcelFor: api.parcelFor(s, a, id),
    searchParcels: api.searchParcels(s, a, "ABU"), trackFor: api.trackFor(s, a, id),
    exceptionsFor: api.exceptionsFor(s, a, now), issuesFor: api.issuesFor(s, a),
    usersFor: api.usersFor(s, a), shopsFor: shops, driversFor: api.driversFor(s, a),
    remittancesFor: api.remittancesFor(s, a), payoutsFor: api.payoutsFor(s, a),
    payableParcels: api.payableParcels(s, a, shopId), moneyLedger: api.moneyLedger(s, a),
    overview: api.overview(s, a, now), suggestPlan: api.suggestPlan(s, a, day, now),
    runFor: api.runFor(s, a, driver, day, now), dayBoard: api.dayBoard(s, a, day, now),
    driverLocationsFor: api.driverLocationsFor(s, a), shopTotals: api.shopTotals(s, a, shopId, now),
    ownerReport: api.ownerReport(s, a, day, day), auditFor: api.auditFor(s, a),
    offersFor: api.offersFor(s, a, now), unclaimedFor: api.unclaimedFor(s, a, now),
    boardStatusFor: api.boardStatusFor(s, a, id, now), boardNoticesFor: api.boardNoticesFor(s, a, now),
    suggestFee: api.suggestFee(s, a, draft, now),
    previewCarrierRows: api.previewCarrierRows(s, a, []),
    statementCsv: api.statementCsv(s, a, shopId), ledgerCsv: api.ledgerCsv(s, a),
    manifestCsv: api.manifestCsv(s, a, driver, day),
  } satisfies Record<Exclude<Reads, "execute" | "can">, unknown>;
  return {
    ...reads, snapshot: scopePhotos(s, a), relay: relayFor(s, a, id),
    driverChats: driverChatsFor(s, a), places: api.placesFor(parcels, shops, s.areas),
    cash: a.kind === "user" ? api.cashInHand(s, a.userId) : null,
    buyer: a.kind === "buyer" ? api.buyerView(s, a.token) : null,
    driverCopy: a.kind === "user" && s.parcels.some(p => p.id === id)
      ? forDriver(s.parcels.find(p => p.id === id)!, a.userId) : null,
    localized: searchLocalizedParcels(s, a, "ABU"), handovers: driverHandovers(s, a, day),
    chats: chatsFor(s, a), conversations: conversationsFor(s, a), photos: photosFor(s, a, id),
    week: weekFor(s, a, now), views: parcelViews(s, a, now, {}),
    buyerProfile: buyerProfileFor(s, a, id, now), shopProfile: shopProfileFor(s, a, shopId, now),
    customers: customersFor(s, a), cod: codFor(s, a), sales: salesCsv(salesFor(s, a, "")),
    invoice: nextInvoiceFor(s, a), settings: shopSettingsFor(s, a), defaults: parcelDefaultsFor(s, a),
    inspection: inspectionFor(s, a, id), lastDropOff: lastDropOffFor(s, a, draft.buyer.phone!),
    briefing: briefingFor(s, a, now), load: driverLoad(s, a), carry: carryFor(s, a, now),
    balances: balanceFollowUpsFor(s, a, now), collectors: collectorsFor(s, a), history: historyRows(s, a, "en"),
  };
}

const extra = { whatsapp: "+962790000789", email: "recipient@example.test" };

it("checks the entire result of every read in both directions, including messages and old cash stops", () => {
  const f = fixture(true);
  const id = "ABU-1020";
  const p = f.parcel(id);
  const buyer = { kind: "buyer", token: p.buyerToken } as const;
  const d = user(driver);
  const account = f.s.users.find(u => u.id === driver)!;
  Object.assign(p.buyer, extra);
  const copied = [p.buyer.phone, extra.whatsapp, extra.email].join(" / ");
  p.buyer.landmark = "Gate 4 " + copied;
  p.history[0].note = copied;
  f.s.messages.find(m => m.to.kind === "driver" && m.to.address === account.phone)!.values.note = copied;
  f.s.messages.find(m => m.to.kind === "buyer" && m.parcelId === id)!.values.note = account.phone!;
  f.run(shop, { type: "sendChat", contact: "user:" + driver, text: copied });
  f.run(shop, { type: "sendChat", contact: "customer:" + id, text: account.phone! });
  const s = freeze(f.s);
  const driverReads = allReads(s, d, id, f.now);
  const buyerReads = allReads(s, buyer, id, f.now);
  expect(driverReads.cash?.entries.length).toBeGreaterThan(0);
  expect(driverReads.runFor?.deliveries.length).toBeGreaterThan(0);
  expect(driverReads.conversations.length).toBeGreaterThan(0);
  expect(driverReads.chats.flatMap(t => t.messages)).toHaveLength(1);
  expect(driverReads.driverChats.length).toBeGreaterThan(0);
  expect(buyerReads.chats.flatMap(t => t.messages)).toHaveLength(1);
  expect(buyerReads.buyer?.alerts.length).toBeGreaterThan(0);
  const forbidden = [...s.parcels.map(p => p.buyer.phone!), ...Object.values(extra), extra.whatsapp.slice(4)];
  const driverContacts = s.users.filter(u => u.roles.includes("driver")).flatMap(u => [u.phone!, u.email!]);
  for (const [reads, secrets] of [[driverReads, forbidden], [buyerReads, driverContacts]] as const) {
    for (const [name, result] of Object.entries(reads)) {
      const json = JSON.stringify(result ?? null);
      expect(secrets.filter(value => json.includes(value)), name).toEqual([]);
    }
  }
  expect(driverReads.parcelFor?.buyer).toMatchObject({ name: p.buyer.name, phone: "", whatsapp: "", email: "" });
  expect(driverReads.parcelFor?.buyer.landmark).toContain("Gate 4");
  expect(api.searchParcels(s, d, p.buyer.phone!)).toEqual([]);
  expect(searchLocalizedParcels(s, d, extra.email)).toEqual([]);
  expect(driverReads.shopsFor.some(shop => !!shop.phone)).toBe(true);
  for (const role of [shop, dispatch, finance]) {
    expect(api.parcelFor(s, user(role), id)?.buyer).toEqual(p.buyer);
    expect(api.searchParcels(s, user(role), p.buyer.phone!)).toContainEqual(api.parcelFor(s, user(role), id));
  }
  expect(api.parcelFor(s, user(other), id)).toBeNull();
});

it("masks pasted local, international and Arabic digits in directions, paper and manifest files", () => {
  const f = fixture();
  const id = f.out();
  const phone = f.parcel().buyer.phone!;
  // Their own number, and others that aren't on file.
  const formats = [phone, "+972 59-900-0099", "٠٥٩٩٠٠٠٠٩٩", "052-000-0001", "+962 79 000 0001"];
  const buyer = { kind: "buyer", token: f.parcel().buyerToken } as const;
  f.run(dispatch, { type: "changeWindow", parcelId: id, window: { ...window, from: "13:00", to: "16:00" } });
  f.run(buyer, { type: "buyerDirections", landmark: "Gate 5 " + formats.join(" / ") });
  const paper = api.manifestCsv(f.s, user(dispatch), driver, window.day)!;
  const label = paperBuyer(f.parcel());
  const row = manifestRow(f.parcel());
  expect(label).toEqual(row.buyer);
  expect(paper).toContain("Gate 5");
  expect(paper).not.toContain(codeText(relayFor(f.s, user(driver), id)!.code));
  for (const written of [relayFor(f.s, buyer, id)!.code, codeText(relayFor(f.s, buyer, id)!.code)]) expect(paper).not.toContain(written);
  for (const value of formats) {
    expect(JSON.stringify([label, row])).not.toContain(value);
    expect(paper).not.toContain(value);
    expect(JSON.stringify(api.parcelFor(f.s, user(driver), id))).not.toContain(value);
  }
});

it("keeps staff notes and phone changes out of the other side's notifications", () => {
  const f = fixture();
  const id = f.out();
  const token = f.parcel().buyerToken;
  const buyer = { kind: "buyer", token } as const;
  const phone = f.s.users.find(u => u.id === driver)!.phone!;
  f.run(buyer, { type: "buyerSupport", note: "Where?" });
  f.run(dispatch, { type: "resolveIssue", issueId: f.s.issues[0].id, resolution: "Call " + phone });
  const view = api.buyerView(f.s, token)!;
  expect(view.support[0].resolution).toContain("Call");
  expect(JSON.stringify(view)).not.toContain(phone);
  expect(JSON.stringify(api.issuesFor(f.s, user(dispatch)))).toContain(phone);
  const p = f.parcel();
  const updated = { ...f.s, parcels: [{ ...p, buyer: { ...p.buyer, phone: "" } }] };
  expect(manifestRow(updated.parcels[0])).not.toHaveProperty("call");
  expect(relayFor(updated, buyer, id)).toBeNull();
  expect(JSON.stringify(scopePhotos(updated, user(driver)))).not.toContain(p.buyer.phone);
});

it("hides a number a recipient or the office types for the driver, even one that isn't on file", () => {
  const f = fixture();
  const id = f.out();
  const buyer = { kind: "buyer", token: f.parcel().buyerToken } as const;
  const numbers = ["0569 000 321", "+972 52 000 0321", "+962 79 000 0321"];
  const hidden = /000 ?0?321/;
  f.run(buyer, { type: "buyerReschedule", preferredDay: "2026-12-26", note: "Tomorrow, ring " + numbers.join(" or ") });
  f.run(dispatch, { type: "placeHold", parcelId: id, reason: "other", note: "Ask at " + numbers[0] });
  f.run(dispatch, { type: "logContact", parcelId: id, who: "buyer", note: "New number " + numbers[1] });
  const seen = (state: AppState) => JSON.stringify([api.parcelFor(state, user(driver), id), scopePhotos(state, user(driver))]);
  expect(seen(f.s)).not.toMatch(hidden);
  expect(api.parcelFor(f.s, user(driver), id)).toMatchObject({
    buyerReply: { note: expect.stringMatching(/^Tomorrow, ring … or … or …$/) }, hold: { note: "Ask at …" },
  });
  // Staff wrote it down to use it.
  expect(JSON.stringify(api.parcelFor(f.s, user(dispatch), id))).toMatch(hidden);
  f.run(dispatch, { type: "liftHold", parcelId: id });
  f.run(buyer, { type: "buyerRefuse", reason: "Too late, ring " + numbers[2] });
  expect(seen(f.s)).not.toMatch(hidden);
  expect(api.parcelFor(f.s, user(driver), id)!.buyerReply).toMatchObject({ reason: "Too late, ring …" });
});

it("leaves a driver nothing of a recipient after the pickup is cancelled, by either of them", () => {
  for (const who of [driver, dispatch]) {
    const f = fixture();
    f.run(shop, { type: "createParcel", submitKey: "one", draft: { ...draft, buyer: { ...draft.buyer, ...extra } } });
    const id = "ABU-1";
    f.run(dispatch, { type: "assignParcels", parcelIds: [id], assignee: { kind: "driver", userId: driver } });
    const buyer = { kind: "buyer", token: f.parcel().buyerToken } as const;
    f.run(buyer, { type: "sendChat", contact: chatsFor(f.s, buyer).find(c => c.kind === "driver")!.key, text: "Blue door" });
    f.run(who, pickupCancellation(f.parcel(id)));
    const copy = scopePhotos(f.s, user(driver));
    for (const state of [f.s, copy]) {
      const reads = JSON.stringify(allReads(state, user(driver), id, f.now));
      for (const value of [draft.buyer.name, draft.buyer.landmark, draft.buyer.phone!.slice(4), extra.whatsapp.slice(4),
        extra.email, "Blue door", buyer.token]) expect(reads, who + " " + value).not.toContain(value);
      expect(api.runFor(state, user(driver), driver, window.day, f.now)).not.toBeNull();
    }
    expect(JSON.stringify(copy)).not.toContain(buyer.token);
  }
});

it("keeps hidden contacts blank in all stages and after handoff, including future fields", () => {
  const f = fixture();
  f.out();
  for (const status of ["submitted", "confirmed", "picked_up", "out_for_delivery", "attempt_failed",
    "returning", "returned", "cancelled", "delivered"] as const) {
    const p = { ...f.parcel(), status, buyer: { ...f.parcel().buyer, ...extra } };
    for (const who of [driver, other]) {
      const view = forDriver(freeze(p), who);
      for (const value of [p.buyer.phone!, extra.email, extra.whatsapp]) expect(JSON.stringify(view)).not.toContain(value);
    }
  }
});

it.each([dispatch, admin, owner, finance, "u-approver", shop])("keeps %s's job when they also drive", id => {
  const { s, now } = fixture(true);
  const a = user(id);
  function workload(state: AppState) {
    return {
      parcels: api.parcelsFor(state, a), alerts: api.exceptionsFor(state, a, now),
      issues: api.issuesFor(state, a), history: api.auditFor(state, a),
      conversations: conversationsFor(state, a),
    };
  }
  const before = workload(s);
  expect(before.parcels.some(p => p.buyer.phone)).toBe(true);
  s.users.find(u => u.id === id)!.roles.push("driver");
  expect(workload(s)).toEqual(before);
  expect(workload(scopePhotos(s, a))).toEqual(before);
});

it("gives signed-out, suspended or invalid readers the towns and the support line, and nothing else", () => {
  const { s } = fixture(true);
  const visitor = { kind: "visitor", phone: "0599000098" } as const;
  for (const a of [null, visitor, user("missing"), user("u-invited"), user("u-suspended"),
    { kind: "buyer", token: "" } as const, { kind: "buyer", token: "missing" } as const]) {
    const { areas, settings, ...rest } = scopePhotos(s, a);
    // Signing up as a driver or a shop starts with a town.
    expect(areas.map(area => [area.id, area.name, area.localities, area.active]))
      .toEqual(s.areas.map(area => [area.id, area.name, area.localities, area.active]));
    for (const area of areas) expect(area).toMatchObject({ feeAgorot: 0, dailyCapacity: 0, cutoff: "", paused: null });
    const { supportPhone, ...hidden } = settings;
    expect(supportPhone).toBe(s.settings.supportPhone);
    for (const value of [...Object.values(hidden), ...Object.values(hidden.companyName), ...Object.values(hidden.sizeSurchargeAgorot)]) {
      if (typeof value !== "object") expect(value || "").toBe("");
    }
    for (const value of Object.values(rest)) if (Array.isArray(value)) expect(value).toHaveLength(0);
    expect(rest).not.toHaveProperty("runCalls");
    expect(rest).not.toHaveProperty("callCodes");
  }
});

it("retains neither old contacts nor a private link in the merchant's or driving account's chat", () => {
  const f = fixture(true);
  const p = f.parcel("ABU-1020");
  f.run({ kind: "buyer", token: p.buyerToken }, { type: "sendChat", contact: "shop", text: "shop chat" });
  const merchant = scopePhotos(f.s, user(shop));
  expect(JSON.stringify(merchant)).not.toContain(p.buyerToken);
  expect(chatsFor(merchant, user(shop)).flatMap(t => t.messages).map(m => m.text)).toContain("shop chat");
  const account = f.s.users.find(u => u.id === driver)!;
  account.roles.push("merchant");
  account.shopId = p.shopId;
  f.s.shops.find(s => s.id === p.shopId)!.status = "suspended";
  expect(api.parcelFor(f.s, user(driver), p.id)?.buyer.phone).toBe("");
  expect(JSON.stringify(scopePhotos(f.s, user(driver)))).not.toContain(p.buyer.phone);
});

it("shows just the current driver's first name and vehicle, and position only on the way", () => {
  const f = fixture(true);
  const p = f.parcel("ABU-1020");
  const a = { kind: "buyer", token: p.buyerToken } as const;
  const account = f.s.users.find(u => u.id === driver)!;
  account.name = { en: "  Karam Private", ar: "كرم خاص" };
  account.sessions.push({ id: "private-session", device: "secret", lastSeenAt: p.createdAt });
  for (const status of ["confirmed", "picked_up", "out_for_delivery", "attempt_failed", "returning",
    "submitted", "cancelled", "delivered", "returned"] as const) {
    p.status = status;
    const view = scopeContacts(f.s, a, f.now);
    const available = ["confirmed", "picked_up", "out_for_delivery", "attempt_failed", "returning"].includes(status);
    expect(view.parcels.map(q => q.id)).toEqual([p.id]);
    expect(view.driverLocations).toEqual([]);
    expect(view.buyerWhereabouts).toEqual(whereabouts(f.s, p.id, "live", f.now));
    expect(view.users).toEqual(available ? [{ id: driver, name: { en: "Karam", ar: "كرم" },
      roles: ["driver"], status: "active", sessions: [], vehicle: account.vehicle }] : []);
    // Nobody wrote, so there is nothing left to read once it's over.
    expect(chatsFor(view, a).some(t => t.kind === "driver")).toBe(available);
    expect(relayFor(view, a, p.id) !== null).toBe(available);
  }
  p.status = "out_for_delivery";
  account.status = "suspended";
  expect(scopeContacts(f.s, a).users).toEqual([]);
  expect(scopeContacts(f.s, a).driverLocations).toEqual([]);
});

it("binds both ends of a chat to the live assignment and link, including on old browser data", () => {
  const f = fixture(true);
  const id = "ABU-1023";
  const a = { kind: "buyer", token: f.parcel(id).buyerToken } as const;
  const customerThread = (s: AppState) => chatsFor(s, a).find(c => c.kind === "driver")!;
  const driverThread = (s: AppState, who: string) => chatsFor(s, user(who)).find(c => c.parcelId === id && c.kind === "recipient")!;
  const request = { type: "sendChat", contact: customerThread(f.s).key,
    text: "gate four +٩٧٢ ٥٩ ٧٦٥ ٤٣٢١ or unknown@example.test" } as const;
  f.run(a, request);
  const answer = { type: "sendChat", contact: driverThread(f.s, other).key, text: "arriving 056 900 0355 test2@example.test" } as const;
  f.run(other, answer);
  const legacy = structuredClone(f.s);
  legacy.chats!.at(-1)!.text = answer.text;
  for (const view of [a, user(other)]) {
    const safe = scopePhotos(legacy, view);
    const chat = view.kind === "buyer" ? customerThread(safe) : driverThread(safe, other);
    expect(chat.messages.map(m => m.mine)).toEqual([view.kind === "buyer", view.kind !== "buyer"]);
    const text = JSON.stringify([safe.chats, driverChatsFor(safe, view), chat, chatsFor(legacy, view)]);
    expect(text).toContain("gate four");
    expect(text).toContain("arriving");
    expect(text).not.toMatch(/٤٣٢١|0355|@example\.test/);
    if (view.kind === "user") expect(text).not.toContain(a.token);
  }
  for (const who of ["u-shop-phones", shop, dispatch, owner, admin, finance, driver]) {
    expect(JSON.stringify([scopePhotos(f.s, user(who)), chatsFor(f.s, user(who))]), who).not.toContain("gate four");
  }
  const cancelled = structuredClone(f.s);
  const old = cancelled.parcels.find(p => p.id === id)!;
  old.status = "submitted";
  old.assignee = null;
  const rotated = structuredClone(f.s);
  rotated.parcels.find(p => p.id === id)!.buyerToken = "rotated";
  f.run(dispatch, { type: "assignParcels", parcelIds: [id], assignee: { kind: "driver", userId: driver } });
  const completed = (["cancelled", "delivered", "returned"] as const).map(status => {
    const state = structuredClone(legacy);
    state.parcels.find(p => p.id === id)!.status = status;
    return state;
  });
  const newLink = { kind: "buyer", token: "rotated" } as const;
  const words = (state: AppState, actor: Actor) => JSON.stringify([scopePhotos(state, actor), chatsFor(state, actor)]);
  for (const state of [f.s, cancelled, rotated]) {
    for (const actor of [a, user(other), user(driver), newLink]) expect(words(state, actor)).not.toContain("gate four");
  }
  // Once it's over, those two can still read it. Nobody else ever could.
  for (const state of completed) {
    for (const actor of [a, user(other)]) {
      expect(driverChatsFor(scopePhotos(state, actor), actor).find(chat => chat.parcelId === id))
        .toMatchObject({ closed: true, messages: [{}, {}] });
      expect(words(state, actor)).toContain("gate four");
      expect(words(state, actor)).not.toMatch(/٤٣٢١|0355|@example\.test/);
    }
    for (const actor of [user(driver), newLink]) expect(words(state, actor)).not.toContain("gate four");
  }
  f.blocked(other, answer, "not_allowed");
  f.blocked(a, request, "not_allowed");
  f.run(a, { ...request, contact: customerThread(f.s).key, text: "new trip" });
  expect(driverThread(scopePhotos(f.s, user(driver)), driver).messages.map(m => m.text)).toEqual(["new trip"]);
});

it("keeps private codes out of chats, support notes and printed directions even when pasted from the screen", () => {
  const f = fixture();
  const id = f.out();
  const a = { kind: "buyer", token: f.parcel().buyerToken } as const;
  const customer = relayFor(f.s, a, id)!.code;
  const courier = relayFor(f.s, user(driver), id)!.code;
  f.run(a, { type: "buyerDirections", landmark: "Gate 7 " + customer });
  f.run(a, { type: "buyerSupport", note: "Please help " + codeText(customer) });
  f.run(a, { type: "sendChat", contact: "shop", text: "Hello " + codeText(customer) });
  f.run(a, { type: "sendChat", contact: chatsFor(f.s, a).find(c => c.kind === "driver")!.key, text: "Dial " + codeText(customer) });
  f.run(a, { type: "buyerReschedule", preferredDay: "2026-12-26", note: "Code " + customer });
  f.run(driver, { type: "sendChat", contact: "support", text: "Hello " + codeText(courier) });
  f.run(driver, { type: "sendChat", contact: "recipient:" + id, text: "Dial " + codeText(courier) });
  // A ready-made answer has no text of its own.
  f.run(driver, { type: "sendChat", contact: "recipient:" + id, text: "", update: { kind: "running_late", minutesLate: 15 } });
  expect(chatsFor(f.s, a).find(c => c.kind === "driver")!.messages.map(m => m.text)).toEqual(["Dial …", "Dial …", ""]);
  const everyone = [dispatch, shop, owner, admin, finance].map(who => scopeContacts(f.s, user(who)));
  const exposed = () => JSON.stringify([f.s.chats, f.s.issues, f.s.messages, f.s.audit, f.s.shiftCarry, f.s.remittances, f.parcel(),
    manifestRow(f.parcel()), ...everyone]).replace(/\s/g, "");
  for (const code of [customer, courier]) expect(exposed().includes(code)).toBe(false);
  expect(f.parcel().buyer.landmark).toBe("Gate 7 …");
  f.run(a, { type: "buyerConfirm" });
  // The last words of a trip go to finance, the shop and the next day's list.
  f.run(driver, { type: "completeDelivery", parcelId: id, ...proof, signedBy: "Safa " + courier, partReason: "Pays later " + courier,
    receipt: { ...receipt, amountAgorot: 9000 } });
  expect(exposed().includes(courier)).toBe(false);
  expect(f.parcel().proof?.signedBy).toBe("Safa …");
});

it("keeps a driver's code out of the list of parcels carried to the next day", () => {
  const f = fixture();
  const id = f.out();
  const { code } = relayFor(f.s, user(driver), id)!;
  f.run(driver, { type: "endShift", countedAgorot: 0, note: "Code " + code,
    carry: { parcelIds: [id], until: "2026-12-26", reason: "Nobody home, code " + codeText(code) } });
  expect(f.s.shiftCarry).toMatchObject([{ reason: "Nobody home, code …" }]);
  expect(carryFor(scopePhotos(f.s, user(dispatch)), user(dispatch), f.now)).toEqual(carryFor(f.s, user(dispatch), f.now));
  expect(carryFor(f.s, user(dispatch), f.now)).toMatchObject([{ id, reason: "Nobody home, code …" }]);
  const { callCodes, ...rest } = f.s;
  expect(Object.keys(callCodes!)).toEqual([id]);
  expect(JSON.stringify(rest).replace(/\s/g, "")).not.toContain(code);
});

it("does not need a phone for a private chat, or pass a pasted number on to another stop", () => {
  const f = fixture(true);
  const p = f.parcel("ABU-1020");
  p.buyer.phone = "";
  const a = { kind: "buyer", token: p.buyerToken } as const;
  const names = ["driver", "recipient"];
  for (const [i, who] of [a, user(driver)].entries()) {
    expect(relayFor(f.s, who, p.id)).toBeNull();
    expect(chatsFor(scopePhotos(f.s, who), who).some(c => c.kind === names[i] && c.parcelId === p.id)).toBe(true);
  }
  const pasted = f.parcel("ABU-1021").buyer.phone!;
  p.buyer.landmark = "Gate 7 " + pasted;
  for (const view of [f.s, scopePhotos(f.s, user(driver))]) {
    expect(api.parcelFor(view, user(driver), p.id)?.buyer.landmark).toBe("Gate 7 …");
  }
  expect(paperBuyer(p).landmark).toBe("Gate 7 …");
});

/** Every common way to write a saved number, with and without the codes it works under. */
function variants(saved: string) {
  const numeric = localNumber(saved)!.slice(1);
  const arabic = (s: string) => s.replace(/\d/g, n => String.fromCharCode(1632 + Number(n)));
  const spaced = numeric.slice(0, 2) + " " + numeric.slice(2, 5) + " " + numeric.slice(5);
  const codes = numeric[0] === "7" ? ["962"] : /^5[69]/.test(numeric) ? ["970", "972"] : ["972"];
  return ["0" + numeric, "0" + spaced, ...codes.flatMap(code => ["+" + code + numeric, "+" + code + " " + spaced, "00" + code + numeric])]
    .flatMap(v => [v, arabic(v)]);
}

it("scans every account, private link and snapshot for unauthorized contacts across the whole sample", () => {
  const { s, now } = fixture(true);
  const limited = s.users.find(u => u.id === dispatch)!;
  limited.areaIds = ["hebron"];
  limited.roles.push("driver");
  s.users.find(u => u.id === shop)!.roles.push("driver");
  s.users.find(u => u.id === owner)!.roles.push("driver");
  const replaced = s.parcels.find(p => p.id === "ABU-1023")!;
  expect(replaced.assignee).toEqual({ kind: "driver", userId: other });
  expect(limited.areaIds).not.toContain(replaced.buyer.areaId);
  replaced.assignee = { kind: "driver", userId: dispatch };
  const cancelled = s.parcels.find(p => p.id === "ABU-1025")!;
  expect(cancelled.status).toBe("confirmed");
  expect(cancelled.assignee).toEqual({ kind: "driver", userId: driver });
  cancelled.status = "submitted";
  cancelled.assignee = null;
  const borrowed = s.parcels.find(p => p.id === "ABU-1021")!;
  expect(borrowed.shopId).not.toBe(s.users.find(u => u.id === shop)!.shopId);
  borrowed.assignee = { kind: "driver", userId: shop };
  expect(s.parcels.map(p => p.status)).toEqual(expect.arrayContaining(["cancelled", "returned", "delivered"]));
  const contacts: { kind: "buyer" | "driver" | "shop"; id: string; values: string[] }[] = [];
  // Palestinian, Israeli and Jordanian numbers, in the form they are saved in. WhatsApp is always a second number.
  const phones = ["056900", "052000", "059900"], chats = ["+970599001", "+962790001", "+972540001"];
  function mark(kind: typeof contacts[number]["kind"], id: string, person: { phone?: string }) {
    const n = 1000 + contacts.length;
    const fields = { phone: phones[n % 3] + n, whatsapp: chats[n % 3].slice(0, -1) + n, email: "private-" + n + "@example.test" };
    expect([localNumber(fields.phone), whatsappFor(fields)]).toEqual([fields.phone, fields.whatsapp]);
    for (const m of s.messages) {
      if (m.to.kind === kind && m.to.address === person.phone) m.to.address = fields.phone;
    }
    Object.assign(person, fields);
    contacts.push({ kind, id, values: [...variants(fields.phone), ...variants(fields.whatsapp), fields.email] });
    return fields;
  }
  for (const p of s.parcels) {
    const v = mark("buyer", p.id, p.buyer);
    p.buyer.landmark += " " + variants(v.whatsapp).at(-1) + " " + v.email;
  }
  for (const u of s.users.filter(u => u.roles.includes("driver"))) mark("driver", u.id, u);
  for (const store of s.shops) mark("shop", store.id, store);
  const secrets = s.parcels.flatMap(q => {
    if (q.assignee?.kind !== "driver") return [];
    const pair = [user(q.assignee.userId), { kind: "buyer", token: q.buyerToken } as const];
    return pair.flatMap(actor => {
      const line = relayFor(s, actor, q.id);
      return line ? [{ actor, id: q.id, code: line.code }] : [];
    });
  });
  expect(secrets.length).toBeGreaterThan(6);
  expect(new Set(secrets.map(c => c.code)).size).toBe(secrets.length);
  const paper = JSON.stringify(s.parcels.map(q => [paperBuyer(q), manifestRow(q)]));
  for (const { code } of secrets) expect(paper).not.toContain(code);
  for (const { values } of contacts) expect(values.filter(value => paper.includes(value))).toEqual([]);
  freeze(s);

  const actors = [...s.users.map(u => user(u.id)), ...s.parcels.map(p => ({ kind: "buyer" as const, token: p.buyerToken }))];
  for (const a of actors) {
    const u = a.kind === "user" ? s.users.find(u => u.id === a.userId && u.status === "active") : undefined;
    const role = (...names: string[]) => u?.roles.some(r => names.includes(r));
    const p = a.kind === "buyer" ? s.parcels.find(p => p.buyerToken === a.token)! : replaced;
    const allowed = (q: api.Parcel) => role("admin", "finance", "owner", "payout_approver") ||
      role("merchant") && u?.shopId === q.shopId ||
      role("dispatcher") && (!u?.areaIds?.length || u.areaIds.includes(q.buyer.areaId));
    const visible = (q: api.Parcel) => allowed(q) || role("driver") && q.assignee?.kind === "driver" && q.assignee.userId === u?.id;
    const forbidden = contacts.filter(c => {
      if (c.kind === "buyer") return !allowed(s.parcels.find(q => q.id === c.id)!);
      if (c.kind === "driver") {
        const person = s.users.find(v => v.id === c.id)!;
        return c.id !== u?.id && !role("admin", "owner") && !(person.status === "active" &&
          (role("finance") || role("dispatcher") && (!person.areaIds?.length || !u?.areaIds?.length ||
            person.areaIds.some(id => u!.areaIds!.includes(id)))));
      }
      return !role("admin", "owner", "finance", "payout_approver") && u?.shopId !== c.id &&
        !s.parcels.some(q => q.shopId === c.id && visible(q));
    });
    const view = scopePhotos(s, a, now);
    const read = (state: AppState) => [allReads(state, a, p.id, now),
      ...state.parcels.map(q => [api.parcelFor(state, a, q.id), api.trackFor(state, a, q.id), photosFor(state, a, q.id),
        relayFor(state, a, q.id), buyerProfileFor(state, a, q.id, now)]),
      ...state.users.filter(person => person.roles.includes("driver")).map(person =>
        [api.runFor(state, a, person.id, window.day, now), api.manifestCsv(state, a, person.id, window.day)]),
      ...state.shops.map(store => [shopProfileFor(state, a, store.id, now), api.statementCsv(state, a, store.id)])];
    const json = JSON.stringify([view, read(s), read(view)], (_, v) =>
      v instanceof Set ? [...v] : v instanceof Map ? [...v.entries()] : v).toLowerCase();
    const leaked = forbidden.filter(c => c.values.some(value => json.includes(value)));
    expect(json.includes('"callcodes"')).toBe(false);
    expect(leaked.map(c => c.kind + "/" + c.id), JSON.stringify(a)).toEqual([]);
    for (const secret of secrets) {
      const mine = JSON.stringify(a) === JSON.stringify(secret.actor);
      const written = [secret.code, codeText(secret.code)].some(code => json.includes(code));
      expect(written, JSON.stringify(a) + " " + secret.id).toBe(mine);
      if (mine) expect(relayFor(view, a, secret.id)?.code).toBe(secret.code);
    }
    if (a.kind === "buyer") {
      expect(api.buyerView(view, a.token)).toEqual(api.buyerView(s, a.token));
    } else {
      for (const q of s.parcels.filter(allowed)) expect(api.parcelFor(view, a, q.id)?.buyer).toEqual(q.buyer);
    }
  }
});

it("keeps a verified shop number when another shop has an order for that number", () => {
  const f = fixture(true);
  const own = f.s.shops.find(row => row.id === "shop-shoes")!;
  const otherOrder = f.s.parcels.find(p => p.shopId !== own.id && p.buyer.phone)!;
  const phone = otherOrder.buyer.phone!;
  const saved = { ...f.s, shops: f.s.shops.map(row => row === own ? { ...row, phone } : row) };
  const visible = scopeContacts(saved, user(shop), f.now);
  expect(visible.shops.find(row => row.id === own.id)?.phone).toBe(phone);
  expect(visible.parcels.some(p => p.id === otherOrder.id)).toBe(false);
});
