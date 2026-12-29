import { describe, expect, it } from "vitest";
import { conversationsFor } from "./conversations";
import { pickupCancellation } from "./dispatch";
import { admin, create, dispatch, draft, driver, fixture, freeze, other, owner, shop, user, window } from "./fixtures";
import { buyerKey, contactText, identityFor, personFor } from "./identity";
import { buyerView, execute, manifestCsv, parcelFor, parcelsFor, searchParcels, usersFor, type AppState, type Buyer, type Command } from "./index";
import { customersFor } from "./merchant";
import { buyerProfileFor } from "./people";
import { contactFields, whatsappFor } from "./phone";

type Contact = Pick<Buyer, "phone" | "whatsapp" | "email">;

// Only made-up numbers and example addresses.
const phone = "0599000001";
const forms = ["059 900 0001", "+970 59 900 0001", "+972 59 900 0001"];

function order(contact: Contact) {
  const { name, areaId, locality, landmark } = draft.buyer;
  return { ...draft, buyer: { name, areaId, locality, landmark, ...contact } };
}

function parcels(...contacts: Contact[]) {
  const f = fixture();
  contacts.forEach((contact, i) => f.run(shop, { ...create, submitKey: "key-" + i,
    draft: { ...order(contact), invoiceNumber: "INV-" + i } }));
  return f;
}

function error(who: string, command: Command, f = fixture()) {
  const result = execute(freeze(f.s), user(who), command, f.env);
  return result.ok ? null : result.error;
}

const stored = ({ s }: ReturnType<typeof fixture>, i = 0) => {
  const { phone, whatsapp, email } = s.parcels[i].buyer;
  return { phone, whatsapp, email };
};

describe("buyer contacts", () => {
  it("accepts any one of phone, WhatsApp or email, and needs at least one", () => {
    expect(stored(parcels({ phone }))).toEqual({ phone });
    expect(stored(parcels({ whatsapp: "+972 59 900 0001" }))).toEqual({ whatsapp: "+972599000001" });
    expect(stored(parcels({ email: " Buyer@Example.test " }))).toEqual({ email: "buyer@example.test" });
    expect(stored(parcels({ phone: " ", whatsapp: "", email: "buyer@example.test" }))).toEqual({ email: "buyer@example.test" });
    for (const contact of [{}, { phone: "" }, { phone: " ", whatsapp: "", email: " " }]) {
      expect(error(shop, { ...create, draft: order(contact) })).toEqual({ code: "bad_phone", field: "phone" });
    }
  });

  it("names the field that is wrong, even when another contact is fine", () => {
    const check = (contact: Contact) => error(shop, { ...create, draft: order(contact) });
    expect(check({ phone: "05990001", email: "buyer@example.test" })).toEqual({ code: "bad_phone", field: "phone" });
    expect(check({ phone, whatsapp: "+962 599" })).toEqual({ code: "bad_phone", field: "whatsapp" });
    expect(check({ phone, email: "buyer@" })).toEqual({ code: "bad_email", field: "email" });
  });

  it("stores WhatsApp only when the phone alone would not lead to it", () => {
    const cases: [Contact, Contact, string][] = [
      [{ phone }, { phone }, "+970599000001"],
      [{ phone, whatsapp: "+970 59 900 0001" }, { phone }, "+970599000001"],
      [{ phone: "+972599000001" }, { phone, whatsapp: "+972599000001" }, "+972599000001"],
      [{ phone, whatsapp: "+972599000001" }, { phone, whatsapp: "+972599000001" }, "+972599000001"],
      [{ phone: "+972599000001", whatsapp: "+970599000001" }, { phone }, "+970599000001"],
      [{ phone, whatsapp: "0569000002" }, { phone, whatsapp: "+970569000002" }, "+970569000002"],
      [{ phone, whatsapp: "+962 79 000 0001" }, { phone, whatsapp: "+962790000001" }, "+962790000001"],
      [{ phone: "052 000 0001" }, { phone: "0520000001" }, "+972520000001"],
    ];
    for (const [typed, kept, link] of cases) {
      const f = parcels(typed);
      expect(stored(f), JSON.stringify(typed)).toEqual(kept);
      expect(whatsappFor(f.parcel().buyer), JSON.stringify(typed)).toBe(link);
      // Opening the form and saving it again changes nothing.
      const again = parcels({ ...contactFields(f.parcel().buyer) });
      expect(stored(again), JSON.stringify(typed)).toEqual(kept);
    }
    expect(whatsappFor({ phone, whatsapp: " " })).toBe("+970599000001");
    expect(whatsappFor({})).toBeNull();
    expect(whatsappFor({ phone: "02 220 0000" })).toBeNull();
  });

  it("shows a different code in the phone field, not as a second number", () => {
    expect(contactFields({ phone, whatsapp: "+972599000001" })).toEqual({ phone: "+972599000001", whatsapp: "" });
    expect(contactFields({ phone, whatsapp: "+970569000002" })).toEqual({ phone, whatsapp: "+970569000002" });
    expect(contactFields({ phone })).toEqual({ phone, whatsapp: "" });
    expect(contactFields({ whatsapp: "+972599000001" })).toEqual({ phone: "", whatsapp: "+972599000001" });
    expect(contactFields({})).toEqual({ phone: "", whatsapp: "" });
    // Labels, lists and exports have room for one contact.
    expect(contactText({ phone, whatsapp: "+972599000001" })).toBe("+972599000001");
    expect(contactText({ phone, whatsapp: "+970569000002", email: "a@example.test" })).toBe(phone);
    expect(contactText({ whatsapp: "+970569000002", email: "a@example.test" })).toBe("+970569000002");
    expect(contactText({ email: "a@example.test" })).toBe("a@example.test");
  });
});

describe("one person, whichever code was typed", () => {
  it("matches buyer pages, customers, search and conversations", () => {
    const f = parcels(...forms.map(phone => ({ phone })));
    f.run(dispatch, { type: "assignParcels", parcelIds: f.s.parcels.map(p => p.id), assignee: { kind: "driver", userId: driver } });
    expect(new Set(f.s.parcels.map(p => p.buyer.phone))).toEqual(new Set([phone]));
    expect(buyerProfileFor(f.s, user(dispatch), "ABU-2", f.now)!.open).toHaveLength(3);
    expect(customersFor(f.s, user(shop)).all.map(g => g.parcels.length)).toEqual([3]);
    for (const query of [...forms, "00972599000001", "059-900-0001", "٠٥٩٩٠٠٠٠٠١", "9000001", "59 900 0001", "+970 59 900"]) {
      expect(searchParcels(f.s, user(dispatch), query), query).toHaveLength(3);
    }
    f.run(dispatch, { type: "changeWindow", parcelId: "ABU-3", window: { ...window, from: "12:00" } });
    const buyers = conversationsFor(f.s, user(dispatch)).filter(t => t.kind === "buyer");
    expect(buyers).toHaveLength(1);
  });

  it("delivers a cancellation even when the same driver number uses another code", () => {
    const f = parcels({ phone });
    const parcelIds = ["ABU-1"];
    f.run(dispatch, { type: "assignParcels", parcelIds, assignee: { kind: "driver", userId: driver } });
    f.run(dispatch, pickupCancellation(f.parcel()));
    const notice = f.s.messages.find(m => m.template === "pickup_cancelled_driver")!;
    notice.to.address = "+972 " + notice.to.address.slice(1);
    const inbox = (id: string) => conversationsFor(f.s, user(id)).flatMap(t => t.entries.map(e => e.id));
    expect(inbox(driver)).toContain(notice.id);
    expect(inbox(other)).not.toContain(notice.id);
  });

  it("keeps cancellation notices with the original driver after their number is reassigned", () => {
    const f = parcels({ phone });
    const old = f.s.users.find(u => u.id === driver)!.phone!;
    f.run(dispatch, { type: "assignParcels", parcelIds: ["ABU-1"], assignee: { kind: "driver", userId: driver } });
    f.run(shop, { type: "cancelParcel", parcelId: "ABU-1", reason: "Duplicate" });
    const notice = f.s.messages.find(m => m.template === "pickup_cancelled_driver")!;
    f.run(admin, { type: "changePhone", userId: driver, phone: "0599000089", verifiedWith: "Call" });
    f.run(admin, { type: "changePhone", userId: other, phone: old, verifiedWith: "Call" });
    const inbox = (id: string) => conversationsFor(f.s, user(id)).flatMap(t => t.entries.map(e => e.id));
    expect(inbox(other)).not.toContain(notice.id);
    expect(inbox(driver)).toContain(notice.id);
  });

  it("signs in the same account, and will not invite it twice", () => {
    const f = fixture();
    const account = f.s.users.find(u => u.id === driver)!;
    const digits = account.phone!.slice(1);
    for (const typed of [account.phone!, "+970" + digits, "+972 " + digits, "00972" + digits]) {
      expect(personFor(f.s.users, identityFor(typed)!), typed).toBe(account);
      f.blocked(admin, { type: "inviteUser", roles: ["driver"], name: draft.buyer.locality, phone: typed,
        email: "new@example.test" }, "contact_taken");
    }
  });
});

describe("buyers without a phone", () => {
  it("matches by phone, then WhatsApp, then email", () => {
    expect(buyerKey({ phone, whatsapp: "+970569000002", email: "a@example.test" })).toBe(phone);
    expect(buyerKey({ whatsapp: "+972569000002", email: "a@example.test" })).toBe("0569000002");
    expect(buyerKey({ whatsapp: "+962790000001" })).toBe("+962790000001");
    expect(buyerKey({ email: "A@Example.test" })).toBe("a@example.test");
    for (const nobody of [{}, { phone: "" }, { phone: "123" }]) expect(buyerKey(nobody)).toBeUndefined();
  });

  it.each<[string, Contact, string[]]>([
    ["WhatsApp", { whatsapp: "+972569000002" }, ["056 900 0002", "+972569000002", "9000002"]],
    ["a Jordan WhatsApp", { whatsapp: "+962790000001" }, ["+962 79 000 0001", "00962790000001", "0790000001"]],
    ["email", { email: "buyer@example.test" }, ["buyer@example.test", "BUYER@", "example.test"]],
  ])("keeps pages, search, customers and messages working with only %s, and it stays off the run list", (_, contact, queries) => {
    const f = parcels(contact, contact, { phone });
    f.run(dispatch, { type: "assignParcels", parcelIds: f.s.parcels.map(p => p.id), assignee: { kind: "driver", userId: driver } });
    const ids = ["ABU-1", "ABU-2"];
    const view = buyerProfileFor(f.s, user(dispatch), "ABU-1", f.now)!;
    expect(view.open.map(p => p.id).sort()).toEqual(ids);
    expect(view.buyer).toMatchObject(contact);
    expect(customersFor(f.s, user(shop)).all.map(g => g.parcels.length).sort()).toEqual([1, 2]);
    for (const query of queries) {
      expect(searchParcels(f.s, user(shop), query).map(p => p.id).sort(), query).toEqual(ids);
    }
    f.run(dispatch, { type: "changeWindow", parcelId: "ABU-1", window: { ...window, from: "12:00" } });
    f.run({ kind: "buyer", token: f.parcel().buyerToken }, { type: "buyerSupport", note: "When?" });
    const address = contact.whatsapp ?? contact.email;
    expect(f.s.messages.find(m => m.to.kind === "buyer")).toMatchObject({
      to: { address }, channel: contact.whatsapp ? "whatsapp" : "email",
    });
    const threads = conversationsFor(f.s, user(dispatch)).filter(t => t.kind === "buyer");
    expect(threads.map(t => [...new Set(t.entries.flatMap(e => e.parcelIds))].sort())).toContainEqual(ids);
    expect(threads).toHaveLength(2);
    expect(threads.find(t => t.needsAnswer)!.entries.some(e => e.type === "message")).toBe(true);
    // Call codes belong only in the signed-in stop and recipient page.
    const list = manifestCsv(f.s, user(dispatch), driver, window.day)!;
    expect(list).not.toMatch(/"\d{5} \d{5}"/);
    for (const secret of [address!, phone, phone.slice(1), address!.slice(-9)]) expect(list).not.toContain(secret);
  });

  it("never groups people whose contact is missing or broken", () => {
    const f = parcels({ phone }, { phone: "0599000002" });
    for (const p of f.s.parcels) f.run({ kind: "buyer", token: p.buyerToken }, { type: "buyerSupport", note: "When?" });
    const old = structuredClone(f.s);
    for (const p of old.parcels) p.buyer.phone = "";
    expect(buyerProfileFor(old, user(dispatch), "ABU-1", f.now)).toBeNull();
    expect(conversationsFor(old, user(dispatch)).filter(t => t.kind === "buyer")).toHaveLength(2);
  });
});

describe("the buyer's private link", () => {
  const start: Contact = { phone, whatsapp: "+970569000002", email: "buyer@example.test" };
  it.each<[string, Contact, boolean]>([
    ["the code changes", { ...start, whatsapp: "+972569000002" }, false],
    ["nothing changes", start, false],
    ["the phone changes", { ...start, phone: "0599000003" }, true],
    ["the WhatsApp number changes", { ...start, whatsapp: "+970569000003" }, true],
    ["the email changes", { ...start, email: "other@example.test" }, true],
    ["a contact is removed", { phone }, true],
  ])("when %s", (_, contact, replaced) => {
    const f = parcels(start);
    const { buyerToken } = f.parcel();
    f.run(shop, { type: "editParcel", parcelId: "ABU-1", draft: order(contact) });
    expect(f.parcel().buyerToken !== buyerToken).toBe(replaced);
    expect(buyerView(f.s, buyerToken) === null).toBe(replaced);
  });

  it("stays the same when a contact is only added", () => {
    const f = parcels({ phone });
    const { buyerToken } = f.parcel();
    f.run(shop, { type: "editParcel", parcelId: "ABU-1", draft: order(start) });
    expect(f.parcel().buyerToken).toBe(buyerToken);
    f.run(dispatch, { type: "assignParcels", parcelIds: ["ABU-1"], assignee: { kind: "driver", userId: driver } });
    f.run(dispatch, { type: "changeWindow", parcelId: "ABU-1", window: { ...window, from: "12:00" } });
    expect(f.s.messages.findLast(m => m.to.kind === "buyer")).toMatchObject({ to: { address: "+970569000002" }, channel: "whatsapp" });
    expect(conversationsFor(f.s, user(dispatch)).filter(t => t.kind === "buyer")).toHaveLength(1);
  });
});

it("keeps a buyer's WhatsApp and email from every driver, and from the buyer page", () => {
  const contact = { phone, whatsapp: "+972569000002", email: "buyer@example.test" };
  const f = fixture();
  const id = f.out(order(contact));
  const secrets = ["569000002", contact.email];
  for (const person of [driver, other]) {
    const seen = JSON.stringify([parcelsFor(f.s, user(person)), parcelFor(f.s, user(person), id),
      conversationsFor(f.s, user(person)), usersFor(f.s, user(person))]);
    for (const secret of secrets) {
      expect(seen).not.toContain(secret);
      expect(searchParcels(f.s, user(person), secret)).toEqual([]);
    }
  }
  const page = JSON.stringify(buyerView(f.s, f.parcel(id).buyerToken));
  for (const secret of secrets) expect(page).not.toContain(secret);
  for (const person of [shop, dispatch, owner]) {
    expect(parcelFor(f.s, user(person), id)!.buyer).toMatchObject(contact);
  }
});

describe("shops and drivers", () => {
  it("keeps a different WhatsApp number for a shop, and drops it again", () => {
    const f = fixture();
    const { payoutAccount, ...details } = f.s.shops[0];
    const save = (contact: Contact) => {
      f.run(admin, { type: "saveShop", shop: { ...details, payoutAccount, phone, ...contact } });
      return f.s.shops[0];
    };
    expect(whatsappFor(save({ phone: "+972 59 900 0001" }))).toBe("+972599000001");
    expect(f.s.shops[0].phone).toBe(phone);
    expect(whatsappFor(save({ whatsapp: "056 900 0002" }))).toBe("+970569000002");
    expect(f.s.audit.at(-1)).toMatchObject({
      before: expect.stringMatching(/^0599000001\/\+972599000001 .+ \d{4}$/),
      after: expect.stringMatching(/^0599000001\/\+970569000002 .+ \d{4}$/),
    });
    expect(save({ whatsapp: "" }).whatsapp).toBeUndefined();
    expect(error(admin, { type: "saveShop", shop: { ...details, payoutAccount, whatsapp: "056" } }, f))
      .toEqual({ code: "bad_phone", field: "whatsapp" });
    // A shop still needs a phone of its own.
    expect(error(admin, { type: "saveShop", shop: { ...details, payoutAccount, phone: "", whatsapp: phone } }, f))
      .toEqual({ code: "bad_phone", field: "phone" });
  });

  it("invites a driver with a different WhatsApp number", () => {
    const f = fixture();
    const invite = { type: "inviteUser" as const, roles: ["driver" as const], name: draft.buyer.locality, phone: "0599000088", email: "new@example.test" };
    f.run(admin, { ...invite, whatsapp: "+972 52 000 0001" });
    expect(f.s.users.at(-1)).toMatchObject({ phone: "0599000088", whatsapp: "+972520000001" });
    expect(error(admin, { ...invite, phone: "0599000089", email: "two@example.test", whatsapp: "052" }, f))
      .toEqual({ code: "bad_phone", field: "whatsapp" });
  });

  it("signs a driver out when the phone changes, not when only WhatsApp does", () => {
    const f = fixture();
    const person = () => f.s.users.find(u => u.id === driver)!;
    person().sessions.push({ id: "id", device: "Phone", lastSeenAt: f.now.toISOString() });
    const save = { type: "changePhone", userId: driver, verifiedWith: "Call" } as const;
    f.run(admin, { ...save, phone: person().phone!, whatsapp: "+972569000002" });
    expect(person()).toMatchObject({ whatsapp: "+972569000002", sessions: [{ id: "id" }] });
    f.run(admin, { ...save, phone: "0599000089" });
    expect(person().whatsapp).toBeUndefined();
    expect(person().sessions).toEqual([]);
  });
});

it("opens parcels, shops and drivers saved before WhatsApp numbers existed", () => {
  // What the previous version left in the browser.
  const s: AppState = JSON.parse(JSON.stringify(fixture(true).s));
  for (const person of [...s.parcels.map(p => p.buyer), ...s.shops, ...s.users.filter(u => u.phone)]) {
    expect(person).not.toHaveProperty("whatsapp");
    expect(whatsappFor(person)).toBe("+970" + person.phone!.slice(1));
    expect(contactFields(person)).toEqual({ phone: person.phone, whatsapp: "" });
  }
});
