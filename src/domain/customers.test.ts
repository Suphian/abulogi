import { describe, expect, it } from "vitest";
import {
  conflicts, contactOf, customerFor, customerSearch, matchedBy, scopeCustomers, updated, withCustomers,
} from "./customers";
import { admin, approver, create, dispatch, draft, driver, finance, fixture, freeze, other, owner, shop, user } from "./fixtures";
import { customersFor } from "./merchant";
import type { AppState, Buyer, Command, Customer } from "./types";

const second = "u-shop-phones";
const phone = "0599000099";
const whatsapp = "+970569000042";
const pin = { lat: 31.53, lng: 35.1 };
const dura = { areaId: "dura", locality: { en: "Dura", ar: "دورا" } };
type Create = Extract<Command, { type: "createParcel" }>;
type Edit = Extract<Command, { type: "editParcel" }>;

// Every order gets its own invoice and submit key. Only the buyer matters here.
function merchant() {
  const f = fixture();
  let count = 0;
  function order(buyer: Partial<Buyer>) {
    return { ...draft, invoiceNumber: "I-" + ++count, buyer: { ...draft.buyer, ...buyer } };
  }
  function send(buyer: Partial<Buyer> = {}, extra: Partial<Create> = {}, who = shop) {
    const id = "ABU-" + f.s.nextParcelNumber;
    f.run(who, { ...create, submitKey: id, draft: order(buyer), ...extra });
    return id;
  }
  function edit(parcelId: string, buyer: Partial<Buyer>, extra: Partial<Edit> = {}) {
    f.run(shop, { type: "editParcel", parcelId, draft: order(buyer), ...extra });
  }
  function save(customer: Partial<Extract<Command, { type: "saveCustomer" }>["customer"]>, who = shop) {
    f.run(who, { type: "saveCustomer", customer: { name: "Safa", ...customer } });
    return f.s.customers!.at(-1)!;
  }
  const list = (who = shop) => customersFor(f.s, user(who)).all;
  /** Name, then the numbers of the past parcels, newest first. */
  const cards = (who = shop) => list(who).map(({ customer, parcels }) => [customer.name, ...parcels.map(p => p.id)]);
  return Object.assign(f, { send, edit, save, list, cards });
}

function someone(details: Partial<Customer> = {}): Customer {
  return { id: "c", shopId: "shop-shoes", name: "Safa", parcelIds: [], createdAt: "", updatedAt: "", ...details };
}

describe("a parcel for someone new", () => {
  it("saves them with their number and usual place", () => {
    const f = merchant();
    f.send({ mapPin: pin });
    expect(f.list()).toMatchObject([{
      customer: { shopId: "shop-shoes", name: "Safa", phone, areaId: "hebron",
        locality: { en: "Hebron", ar: "الخليل" }, landmark: "Book shop", mapPin: pin },
      parcels: [{ id: "ABU-1" }],
    }]);
  });

  it("keeps one entry however the same number is written", () => {
    const f = merchant();
    f.send();
    f.send({ phone: "٠٥٩٩ ٠٠٠-٠٩٩" });
    f.send({ phone: "00972599000099" });
    expect(f.cards()).toEqual([["Safa", "ABU-3", "ABU-2", "ABU-1"]]);
  });

  it.each([
    [{ whatsapp: "+972 56 900 0042" }, { whatsapp: "056 900 0042" }, { whatsapp: "+972569000042" }],
    [{ whatsapp: "+962 79 000 0001" }, { whatsapp: "00962790000001" }, { whatsapp: "+962790000001" }],
    [{ email: "Safa@Example.test" }, { email: " safa@example.test" }, { email: "safa@example.test" }],
  ])("knows them again without a phone: %o", (first, again, saved) => {
    const f = merchant();
    f.send({ phone: undefined, ...first });
    f.send({ phone: undefined, ...again });
    expect(f.cards()).toEqual([["Safa", "ABU-2", "ABU-1"]]);
    expect(f.list()[0].customer).toMatchObject(saved);
    expect(f.list()[0].customer.phone).toBeUndefined();
  });

  it("saves everyone in an imported file once", () => {
    const f = merchant();
    const row = (invoiceNumber: string, buyer: Partial<Buyer>) =>
      ({ ...draft, invoiceNumber, buyer: { ...draft.buyer, ...buyer } });
    f.run(shop, { type: "importOrders", rows: [
      row("A-1", {}), row("A-2", { name: "Tala", phone: "0569000042" }), row("A-3", { phone: "+970 599 000 099" }),
    ] });
    expect(f.cards()).toEqual(expect.arrayContaining([["Safa", "ABU-3", "ABU-1"], ["Tala", "ABU-2"]]));
    expect(f.list()).toHaveLength(2);
  });

  it("keeps two people with the same name apart", () => {
    const f = merchant();
    f.send();
    f.send({ phone: "0569000042" });
    expect(f.list().map(c => c.customer.phone).sort()).toEqual(["0569000042", phone]);
  });

  it("saves nobody twice when the same order is sent again", () => {
    const f = merchant();
    f.send({}, { submitKey: "once" });
    f.run(shop, { ...create, submitKey: "once" });
    expect(f.cards()).toEqual([["Safa", "ABU-1"]]);
  });
});

describe("a parcel for a saved customer with new details", () => {
  it("uses them for that parcel only", () => {
    const f = merchant();
    f.send({ mapPin: pin });
    const [{ customer }] = f.list();
    f.send({ ...dura, name: "Safa N.", landmark: "School" });
    expect(f.parcel("ABU-2").buyer).toMatchObject({ ...dura, name: "Safa N.", landmark: "School" });
    expect(f.list()[0].customer).toEqual({ ...customer, parcelIds: ["ABU-1", "ABU-2"] });
  });

  it("updates the saved customer when asked, and never keeps the old pin with a new place", () => {
    const f = merchant();
    f.send({ mapPin: pin });
    f.send({ ...dura, name: "Safa N.", landmark: "School" }, { updateCustomer: f.list()[0].customer.id });
    const { customer } = f.list()[0];
    expect(customer).toMatchObject({ ...dura, name: "Safa N.", phone, landmark: "School" });
    expect(customer.mapPin).toBeUndefined();
    expect(f.parcel("ABU-1").buyer).toMatchObject({ name: "Safa", landmark: "Book shop", mapPin: pin });
  });

  it("keeps the email and other number that a parcel leaves out", () => {
    const f = merchant();
    const { id } = f.save({ phone, whatsapp, email: "safa@example.test", landmark: "Bakery" });
    f.send({ landmark: "School" }, { updateCustomer: id });
    expect(f.list()[0].customer).toMatchObject({ phone, whatsapp, email: "safa@example.test", landmark: "School" });
  });

  it("recognizes a chosen customer who has a new number", () => {
    const f = merchant();
    f.send();
    const customerId = f.list()[0].customer.id;
    f.send({ phone: "0569000042" }, { customerId });
    expect(f.cards()).toEqual([["Safa", "ABU-2", "ABU-1"]]);
    expect(f.list()[0].customer.phone).toBe(phone);
    f.send({ phone: "0569000042" }, { customerId, updateCustomer: customerId });
    expect(f.cards()).toEqual([["Safa", "ABU-3", "ABU-2", "ABU-1"]]);
    expect(f.list()[0].customer.phone).toBe("0569000042");
  });

  it("never updates one customer with someone else's details", () => {
    const f = merchant();
    const tala = f.save({ name: "Tala", phone: "0569000042" });
    f.send();
    f.send({ landmark: "School" }, { customerId: tala.id, updateCustomer: tala.id });
    expect(f.list().map(({ customer }) => [customer.name, customer.landmark])).toEqual([["Safa", "Book shop"], ["Tala", undefined]]);
  });

  it("saves a new person when the chosen name and number were both replaced", () => {
    const f = merchant();
    f.send();
    f.send({ name: "Tala", phone: "0569000042" }, { customerId: f.list()[0].customer.id, updateCustomer: f.list()[0].customer.id });
    expect(f.cards()).toEqual([["Tala", "ABU-2"], ["Safa", "ABU-1"]]);
  });

  it("files the parcel by its number, even if someone else was chosen first", () => {
    const f = merchant();
    f.send();
    f.send({ name: "Tala", phone: "0569000042" });
    f.send({ name: "Tala", phone: "0569000042" }, { customerId: f.list()[1].customer.id });
    expect(f.cards()).toEqual([["Tala", "ABU-3", "ABU-2"], ["Safa", "ABU-1"]]);
  });

  it("still goes through if the chosen customer was removed or belongs to another shop", () => {
    const f = merchant();
    const gone = f.save({ phone });
    f.run(shop, { type: "removeCustomer", customerId: gone.id });
    f.send({}, { customerId: gone.id, updateCustomer: gone.id });
    expect(f.cards()).toEqual([["Safa", "ABU-1"]]);
    const theirs = f.save({ phone: "0569000042" }, second);
    f.send({ phone: "0569000043" }, { customerId: theirs.id, updateCustomer: theirs.id });
    expect(f.cards()).toHaveLength(2);
    expect(f.list(second)).toEqual([{ customer: theirs, parcels: [] }]);
  });
});

describe("a parcel for a saved customer with something missing", () => {
  it("fills it in without a question", () => {
    const f = merchant();
    f.save({ phone });
    f.send({ mapPin: pin });
    expect(f.list()[0].customer).toMatchObject({ phone, areaId: "hebron", landmark: "Book shop", mapPin: pin });
  });

  it("completes a place only for the same town", () => {
    const f = merchant();
    f.save({ phone, areaId: "hebron", locality: { en: "Hebron", ar: "الخليل" } });
    f.send({ ...dura });
    expect(f.list()[0].customer.landmark).toBeUndefined();
    f.send();
    expect(f.list()[0].customer.landmark).toBe("Book shop");
  });

  it("changes nothing while another detail is different", () => {
    const f = merchant();
    f.save({ phone });
    f.send({ name: "Tala" });
    expect(f.list()[0].customer).toMatchObject({ name: "Safa" });
    expect(f.list()[0].customer.areaId).toBeUndefined();
  });

  it("does not undo a cleared place when something else in an old parcel is edited", () => {
    const f = merchant();
    f.send();
    f.save({ id: f.list()[0].customer.id, phone });
    f.edit("ABU-1", {});
    expect(f.list()[0].customer.areaId).toBeUndefined();
    f.edit("ABU-1", { landmark: "School" });
    expect(f.list()[0].customer).toMatchObject({ areaId: "hebron", landmark: "School" });
  });
});

describe("editing a parcel", () => {
  it("moves it to the person it is now for", () => {
    const f = merchant();
    f.send();
    f.edit("ABU-1", { name: "Tala", phone: "0569000042" });
    expect(f.cards()).toEqual(expect.arrayContaining([["Tala", "ABU-1"], ["Safa"]]));
    f.edit("ABU-1", {});
    expect(f.cards()).toEqual(expect.arrayContaining([["Tala"], ["Safa", "ABU-1"]]));
  });

  it("shows the newest parcel first, even if an older one was moved to them later", () => {
    const f = merchant();
    f.send();
    f.now.setMinutes(f.now.getMinutes() + 1);
    f.send({ name: "Tala", phone: "0569000042" });
    f.edit("ABU-1", { name: "Tala", phone: "0569000042" });
    expect(f.cards()).toEqual(expect.arrayContaining([["Tala", "ABU-2", "ABU-1"], ["Safa"]]));
  });

  it("keeps it with the same person when only the number is corrected", () => {
    const f = merchant();
    f.send();
    f.edit("ABU-1", { phone: "0569000042" });
    expect(f.cards()).toEqual([["Safa", "ABU-1"]]);
    expect(f.list()[0].customer.phone).toBe(phone);
    f.edit("ABU-1", { phone: "0569000042" }, { updateCustomer: f.list()[0].customer.id });
    expect(f.list()[0].customer.phone).toBe("0569000042");
  });

  it("does not bring back someone who was removed", () => {
    const f = merchant();
    f.send();
    f.run(shop, { type: "removeCustomer", customerId: f.list()[0].customer.id });
    f.edit("ABU-1", { landmark: "School" });
    f.edit("ABU-1", { phone: "0569000042" });
    expect(f.list()).toEqual([]);
    f.edit("ABU-1", { name: "Tala", phone: "0569000043" });
    expect(f.cards()).toEqual([["Tala", "ABU-1"]]);
  });
});

describe("the list a shop keeps", () => {
  it.each([
    [{ phone: "+970 599 000 099" }, { phone }],
    [{ whatsapp: "056 900 0042" }, { whatsapp }],
    [{ email: " Safa@Example.test " }, { email: "safa@example.test" }],
  ])("adds someone with only %o", (typed, saved) => {
    const f = merchant();
    f.save(typed);
    expect(contactOf(f.list()[0].customer)).toEqual({ name: "Safa", ...saved });
  });

  it.each([
    [{ name: " ", phone }, "missing_field", "name"],
    [{}, "bad_phone", "phone"],
    [{ phone: "123" }, "bad_phone", "phone"],
    [{ phone, whatsapp: "123" }, "bad_phone", "whatsapp"],
    [{ phone, email: "safa" }, "bad_email", "email"],
    [{ phone, areaId: "atlantis", locality: { en: "Atlantis", ar: "أطلنطس" } }, "area_unavailable", "areaId"],
    [{ phone, areaId: "hebron" }, "missing_field", "locality"],
    [{ phone, mapPin: { lat: 200, lng: 0 } }, "missing_field", "mapPin"],
  ] as const)("points at the field to fix in %o", (customer, code, field) => {
    const f = merchant();
    const command = { type: "saveCustomer", customer: { name: "Safa", ...customer } } as const;
    f.blocked(shop, command, code);
    expect(() => f.run(shop, command)).toThrow(`"field":"${field}"`);
    expect(f.list()).toEqual([]);
  });

  it("refuses to save a contact twice, but lets its owner keep it", () => {
    const f = merchant();
    const safa = f.save({ phone, email: "safa@example.test" });
    f.blocked(shop, { type: "saveCustomer", customer: { name: "Tala", phone: "+970 599000099" } }, "customer_saved");
    f.blocked(shop, { type: "saveCustomer", customer: { name: "Tala", whatsapp: phone } }, "customer_saved");
    f.blocked(shop, { type: "saveCustomer", customer: { name: "Tala", email: "SAFA@example.test" } }, "customer_saved");
    f.run(shop, { type: "saveCustomer", customer: { ...contactOf(safa), id: safa.id, landmark: "School" } });
    expect(f.list()).toMatchObject([{ customer: { id: safa.id, landmark: "School" } }]);
  });

  it("replaces everything on an edit, including what was cleared", () => {
    const f = merchant();
    f.send({ mapPin: pin });
    const before = f.list()[0].customer;
    f.run(shop, { type: "saveCustomer", customer: { id: before.id, name: "Safa N.", email: "safa@example.test" } });
    const after = f.list()[0].customer;
    expect(contactOf(after)).toEqual(contactOf({ name: "Safa N.", email: "safa@example.test" }));
    expect(after).toMatchObject({ id: before.id, parcelIds: ["ABU-1"], createdAt: before.createdAt });
    expect(f.parcel().buyer.phone).toBe(phone);
  });

  it("removes a customer without touching a single parcel", () => {
    const f = merchant();
    f.send();
    f.send({ phone: "0569000042", name: "Tala" });
    const { parcels, messages } = f.s;
    const remove = { type: "removeCustomer", customerId: f.list()[1].customer.id } as const;
    f.run(shop, remove);
    expect(f.cards()).toEqual([["Tala", "ABU-2"]]);
    expect(f.s.parcels).toEqual(parcels);
    expect(f.s.messages).toEqual(messages);
    f.blocked(shop, remove, "not_found");
    f.blocked(shop, { type: "saveCustomer", customer: { id: remove.customerId, name: "Safa", phone } }, "not_found");
  });

  it("brings the past parcels back when the person is added again", () => {
    const f = merchant();
    f.send();
    f.run(shop, { type: "removeCustomer", customerId: f.list()[0].customer.id });
    f.save({ phone });
    expect(f.cards()).toEqual([["Safa", "ABU-1"]]);
    f.run(shop, { type: "removeCustomer", customerId: f.list()[0].customer.id });
    f.send();
    expect(f.cards()).toEqual([["Safa", "ABU-2", "ABU-1"]]);
  });

  it("starts with whoever was added or sent a parcel last", () => {
    const f = merchant();
    f.send();
    f.now.setMinutes(f.now.getMinutes() + 1);
    f.send({ name: "Tala", phone: "0569000042" });
    f.now.setMinutes(f.now.getMinutes() + 1);
    f.save({ name: "Noor", phone: "0569000043" });
    expect(f.cards()).toEqual([["Noor"], ["Tala", "ABU-2"], ["Safa", "ABU-1"]]);
    f.now.setMinutes(f.now.getMinutes() + 1);
    f.send();
    expect(f.cards()[0]).toEqual(["Safa", "ABU-3", "ABU-1"]);
  });
});

describe("who can see a customer", () => {
  const f = merchant();
  f.send();
  f.send({ name: "Safa at the phone shop" }, {}, second);
  f.run(dispatch, { type: "confirmParcel", parcelId: "ABU-1", window: { day: "2026-12-25", from: "10:00", to: "13:00" } });
  f.run(dispatch, { type: "assignParcels", parcelIds: ["ABU-1"], assignee: { kind: "driver", userId: driver } });
  const seen = (state: AppState, who: string | null) =>
    scopeCustomers(state, who === null ? null : user(who)).customers?.map(c => c.name);

  it("gives each shop its own entry for the same person", () => {
    expect(f.cards()).toEqual([["Safa", "ABU-1"]]);
    expect(f.cards(second)).toEqual([["Safa at the phone shop", "ABU-2"]]);
    expect(f.s.customers!.map(c => c.parcelIds)).toEqual([["ABU-1"], ["ABU-2"]]);
    expect(seen(f.s, shop)).toEqual(["Safa"]);
    expect(seen(f.s, second)).toEqual(["Safa at the phone shop"]);
  });

  it("keeps another shop from changing or removing one", () => {
    const { id } = f.list()[0].customer;
    f.blocked(second, { type: "removeCustomer", customerId: id }, "not_found");
    f.blocked(second, { type: "saveCustomer", customer: { id, name: "Mine", phone: "0569000050" } }, "not_found");
    const forged = { type: "saveCustomer", customer: { name: "Tala", phone: "0569000050", shopId: "shop-shoes" } } as const;
    const g = merchant();
    g.run(second, forged);
    expect(g.list()).toEqual([]);
    expect(g.cards(second)).toEqual([["Tala"]]);
  });

  it.each([dispatch, driver, other, owner, admin, finance, approver, "u-suspended", null])("shows none to %s", who => {
    expect(seen(f.s, who)).toEqual([]);
    if (who) {
      expect(f.list(who)).toEqual([]);
      f.blocked(who, { type: "removeCustomer", customerId: f.list()[0].customer.id }, "not_allowed");
    }
  });

  it("shows none once the shop or the merchant is suspended", () => {
    const users = f.s.users.map(u => u.id === shop ? { ...u, status: "suspended" as const } : u);
    const shops = f.s.shops.map(s => s.id === "shop-shoes" ? { ...s, status: "suspended" as const } : s);
    for (const state of [{ ...f.s, users }, { ...f.s, shops }]) {
      expect(seen(state, shop)).toEqual([]);
      expect(customersFor(state, user(shop)).all).toEqual([]);
    }
  });

  it("writes no name or contact in the change history", () => {
    const g = merchant();
    const { id } = g.save({ phone, email: "safa@example.test" });
    g.run(shop, { type: "removeCustomer", customerId: id });
    expect(g.s.audit.map(entry => entry.action)).toEqual(["saveCustomer", "removeCustomer"]);
    expect(JSON.stringify(g.s.audit)).not.toMatch(/safa|0599000099/i);
  });
});

describe("the same person", () => {
  const w = whatsapp, email = "safa@example.test";
  it.each([
    ["one phone", { phone: "+970599000099", name: "Tala" }, { phone }, "phone"],
    ["a phone saved as WhatsApp", { phone, name: "Tala" }, { whatsapp: phone }, "phone"],
    ["a WhatsApp saved as phone", { whatsapp: phone, name: "Tala" }, { phone }, "whatsapp"],
    ["one WhatsApp, with one phone missing", { phone, whatsapp: w, name: "Tala" }, { whatsapp: w }, "whatsapp"],
    ["one WhatsApp and name, but a new phone", { phone: "0569000043", whatsapp: w }, { phone, whatsapp: w }, "whatsapp"],
    ["one number under both codes", { whatsapp: "+972599000099", name: "Tala" }, { phone }, "whatsapp"],
    ["one WhatsApp in Jordan", { whatsapp: "00962 79 000 0001", name: "Tala" }, { whatsapp: "+962790000001" }, "whatsapp"],
    ["one email and name, but a new phone", { phone: "0569000043", email }, { phone, email }, "email"],
    ["one email, with no number to compare", { email: email.toUpperCase(), name: "Tala" }, { phone, email }, "email"],
    ["two people on one WhatsApp", { phone: "0569000043", whatsapp: w, name: "Tala" }, { phone, whatsapp: w }, undefined],
    ["two people on one email", { phone: "0569000043", email, name: "Tala" }, { phone, email }, undefined],
    ["two people on one email, with other kinds of number", { phone, email, name: "Tala" }, { whatsapp: w, email }, undefined],
    ["two numbers and one name", { phone: "0569000042" }, { phone }, undefined],
    ["nothing filled in", { phone: "", email: " " }, { phone: "", email: " " }, undefined],
    ["half a number", { phone: "059" }, { phone: "059" }, undefined],
  ])("%s", (_, typed, saved, expected) => {
    expect(matchedBy({ name: "Safa", ...typed }, { name: "Safa", ...saved })).toBe(expected);
  });

  it("prefers the phone over a shared WhatsApp or email", () => {
    const people = [
      someone({ id: "email", phone: "0569000043", email }), someone({ id: "whatsapp", whatsapp: w }),
      someone({ id: "phone", name: "Tala", phone }),
    ];
    expect(customerFor(people, { name: "Safa", phone, whatsapp: w, email })?.id).toBe("phone");
    expect(customerFor(people, { name: "Safa", phone: "0569000044", whatsapp: w, email })?.id).toBe("whatsapp");
  });

  it("prefers the name when two people share a WhatsApp", () => {
    const people = [someone({ id: "a", phone, whatsapp: w }), someone({ id: "b", name: "Tala", phone: "0569000043", whatsapp: w })];
    expect(customerFor(people, { name: "Tala", whatsapp: w })?.id).toBe("b");
  });
});

describe("new details", () => {
  const huda = someone({ name: "هدى", phone, areaId: "hebron", locality: { en: "Hebron", ar: "الخليل" }, landmark: "مقابل المخبز", mapPin: pin });
  it("are only the ones that say something different", () => {
    expect(updated(huda, contactOf(huda))).toBeNull();
    expect(updated(huda, { ...contactOf(huda), name: "Huda", phone: "+970 599 000 099", landmark: " Across from the bakery " })).toBeNull();
    expect(updated(huda, { ...contactOf(huda), mapPin: undefined })).toBeNull();
    expect(updated(huda, { name: "Huda", phone })).toBeNull();
    expect(updated(huda, { name: " ", phone })).toBeNull();
    expect(updated(huda, { ...contactOf(huda), locality: { en: "Taffuh", ar: "تفوح" } })?.locality?.en).toBe("Taffuh");
    expect(updated(huda, { ...contactOf(huda), whatsapp: "056-900-0042" })?.whatsapp).toBe(whatsapp);
    expect(updated(huda, { ...contactOf(huda), name: "Huda N." })).toMatchObject({ name: "Huda N.", landmark: huda.landmark, mapPin: pin });
    expect(updated(huda, { ...contactOf(huda), email: "huda@example.test" })?.email).toBe("huda@example.test");
    expect(updated(huda, { ...contactOf(huda), mapPin: { lat: 31.6, lng: 35.1 } })?.mapPin).toEqual({ lat: 31.6, lng: 35.1 });
    expect(updated(huda, { ...contactOf(huda), landmark: "School", mapPin: undefined })).toMatchObject({ landmark: "School", mapPin: undefined });
  });

  it("need a decision only when they replace something", () => {
    expect(conflicts(huda, contactOf(huda))).toBe(false);
    expect(conflicts(huda, { ...contactOf(huda), whatsapp, email: "huda@example.test" })).toBe(false);
    expect(conflicts({ ...huda, mapPin: undefined }, contactOf(huda))).toBe(false);
    expect(conflicts({ ...huda, landmark: undefined }, contactOf(huda))).toBe(false);
    expect(conflicts({ ...huda, landmark: undefined }, { ...contactOf(huda), mapPin: undefined })).toBe(true);
    expect(conflicts(huda, { ...contactOf(huda), landmark: "School" })).toBe(true);
    expect(conflicts(huda, { ...contactOf(huda), phone: "0569000042" })).toBe(true);
    expect(conflicts(huda, { ...contactOf(huda), name: "Huda N.", email: "huda@example.test" })).toBe(true);
  });

  it.each([
    ["the other code of the phone is added", { phone }, { phone: "+972599000099" }, { phone, whatsapp: "+972599000099" }, false],
    ["the usual code says nothing about WhatsApp", { phone, whatsapp: "+972599000099" }, { phone }, null, false],
    ["the other code of a WhatsApp replaces it", { phone, whatsapp }, { phone, whatsapp: "+972569000042" },
      { phone, whatsapp: "+972569000042" }, true],
    ["a new phone drops the old one's other code", { phone, whatsapp: "+972599000099" }, { phone: "0569000043" },
      { phone: "0569000043" }, true],
    ["a new phone keeps a separate WhatsApp", { phone, whatsapp }, { phone: "0569000043" }, { phone: "0569000043", whatsapp }, true],
    ["a phone that was only on WhatsApp", { whatsapp }, { phone: "0569000042" }, { phone: "0569000042" }, false],
    ["the WhatsApp number becomes the phone", { phone, whatsapp }, { phone: "0569000042" }, { phone: "0569000042" }, true],
    ["half a number and half an email", { phone }, { phone: "05990", whatsapp: "056", email: "safa@" }, null, false],
  ])("keep one entry per number: %s", (_, saved, typed, next, asks) => {
    const [before, now] = [{ name: "Safa", ...saved }, { name: "Safa", ...typed }];
    expect(updated(before, now)).toEqual(next && { name: "Safa", ...next });
    expect(conflicts(before, now)).toBe(asks);
  });

  it("carry a WhatsApp and an email over from a buyer that has them", () => {
    const buyer = { ...draft.buyer, whatsapp, email: "safa@example.test" };
    expect(contactOf(buyer)).toEqual({ ...draft.buyer, whatsapp, email: "safa@example.test", mapPin: undefined });
  });
});

describe("parcels from before customers were saved", () => {
  it("fill the list once, without duplicates and with the latest details", () => {
    const f = merchant();
    f.send({ landmark: "Bakery" });
    f.now.setMinutes(f.now.getMinutes() + 1);
    f.send({ phone: "+972599000099", name: "Safa N.", landmark: "School" });
    f.send({ name: "Tala", phone: "0569000042" });
    f.send({}, {}, second);
    const { customers, ...old } = f.s;
    expect(customers).toHaveLength(3);
    const state = withCustomers(freeze(old));
    expect(customersFor(state, user(shop)).all.map(c => [c.customer.name, c.customer.landmark, c.parcels.length]).sort())
      .toEqual([["Safa N.", "School", 2], ["Tala", "Book shop", 1]]);
    expect(customersFor(state, user(second)).all).toMatchObject([{ customer: { name: "Safa" }, parcels: [{ id: "ABU-4" }] }]);
    expect(state.parcels).toBe(old.parcels);
    expect(withCustomers(old)).toEqual(state);
    expect(withCustomers(state)).toBe(state);
  });

  it("do not come back after everyone is removed", () => {
    const f = merchant();
    f.send();
    f.run(shop, { type: "removeCustomer", customerId: f.list()[0].customer.id });
    expect(withCustomers(f.s)).toBe(f.s);
  });

  it("cover every parcel in the demo, new or old", () => {
    const { s } = fixture(true);
    for (const state of [s, withCustomers({ ...s, customers: undefined })]) {
      for (const who of [shop, second, "u-shop-home"]) {
        const cards = customersFor(state, user(who)).all;
        const mine = state.parcels.filter(p => p.shopId === state.users.find(u => u.id === who)!.shopId);
        expect(cards.flatMap(c => c.parcels.map(p => p.id)).sort()).toEqual(mine.map(p => p.id).sort());
        expect(new Set(cards.map(c => c.customer.phone)).size).toBe(cards.length);
      }
    }
  });
});

describe("the Customers page", () => {
  const f = merchant();
  f.save({ name: "Noor", email: "noor@example.test", ...dura });
  f.send({ name: "أحمد", landmark: "Bakery" });
  f.now.setMinutes(f.now.getMinutes() + 1);
  f.send({ name: "أحمد", ...dura, whatsapp }, { updateCustomer: f.list().find(c => c.parcels.length)!.customer.id });
  f.run(shop, { type: "cancelParcel", parcelId: "ABU-2", reason: "Change" });
  const names = (query?: string, filter: "all" | "active" | "repeat" = "all") =>
    customersFor(f.s, user(shop), query)[filter].map(row => row.customer.name);

  it("lists someone without a parcel too, but not as active or repeat", () => {
    expect(names()).toEqual(["أحمد", "Noor"]);
    expect(names("", "active")).toEqual(["أحمد"]);
    expect(names("", "repeat")).toEqual(["أحمد"]);
    expect(customersFor(f.s, user(shop)).all.map(row => row.latest?.id)).toEqual(["ABU-2", undefined]);
    expect(customersFor(f.s, user(shop)).active[0].latest.id).toBe("ABU-1");
  });

  it.each([
    ["noor", ["Noor"]], ["NOOR@", ["Noor"]], ["دورا", ["أحمد", "Noor"]], ["dura", ["أحمد", "Noor"]], ["احمد", ["أحمد"]],
    ["الخليل", ["أحمد"]], ["ABU-1", ["أحمد"]], ["i-2", ["أحمد"]], ["059900", ["أحمد"]], ["٠٥٦٩٠٠", ["أحمد"]],
    ["+970 56 900 0042", ["أحمد"]], ["ABU-9", []], ["  ", ["أحمد", "Noor"]],
  ])("finds %s in the customer or in a past parcel", (query, expected) => expect(names(query)).toEqual(expected));
});

describe("finding a customer", () => {
  const people = [
    someone({ id: "huda-1", name: "هدى", phone: "0569000101" }),
    someone({ id: "huda-2", name: "هدى", phone: "0569000109" }),
    someone({ id: "ahmad", name: "أحمد النتشة", phone: "0599123456" }),
    someone({ id: "abdullah", name: "عبد الله", whatsapp: "+970567770001" }),
    someone({ id: "maryam", name: "Maryam Salhuda", email: "maryam@example.test" }),
  ];
  const find = customerSearch(people);
  const ids = (query: string, limit?: number) => find(query, limit).map(c => c.id);

  it.each([
    ["huda", ["huda-1", "huda-2", "maryam"]], ["هدي", ["huda-1", "huda-2"]], ["HU", ["huda-1", "huda-2"]],
    ["احمد", ["ahmad"]], ["أَحمَد", ["ahmad"]], ["نتشه", ["ahmad"]], ["النتشة", ["ahmad"]], ["أحمد نت", ["ahmad"]],
    ["عبدالله", ["abdullah"]], ["عبد الله", ["abdullah"]], ["عبد", ["abdullah"]], ["mary", ["maryam"]], ["@example", ["maryam"]],
    ["حمد", ["ahmad"]], ["حم", []], ["zz", []],
  ])("by name: %s", (query, expected) => expect(ids(query)).toEqual(expected));

  it.each([
    ["0569000101", ["huda-1"]], ["٠٥٦٩٠٠٠١٠١", ["huda-1"]], ["۰۵۶۹۰۰۰۱۰۱", ["huda-1"]], ["+970 56 900 0109", ["huda-2"]],
    ["00972599-123", ["ahmad"]], ["970599", ["ahmad"]], ["3456", ["ahmad"]], ["056777", ["abdullah"]],
    ["05690001", ["huda-1", "huda-2"]], ["huda 0109", ["huda-2"]], ["8888", []],
  ])("by number: %s", (query, expected) => expect(ids(query)).toEqual(expected));

  it("shows everyone for an empty search and stops at the limit", () => {
    expect(ids(" ")).toEqual(people.map(p => p.id));
    expect(ids("", 2)).toEqual(["huda-1", "huda-2"]);
    expect(ids("هدى", 1)).toEqual(["huda-1"]);
  });

  it("puts names that start with the text first", () => {
    const rows = [someone({ id: "inside", name: "Nohuda" }), someone({ id: "later", name: "Abu Huda" }), someone({ id: "first", name: "Huda" })];
    expect(customerSearch(rows)("hud").map(c => c.id)).toEqual(["first", "later", "inside"]);
  });
});
