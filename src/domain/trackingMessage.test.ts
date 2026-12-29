import { describe, expect, it } from "vitest";
import { Context } from "./context";
import { admin, create, dispatch, draft, driver, finance, fixture, owner, shop, user } from "./fixtures";
import { buyerView, type Buyer } from "./index";
import { sendTracking, trackingContact, trackingFor } from "./trackingMessage";

const sending = { ...create, sendTracking: true };
const whatsapp = "0569000120", phone = "0599000099", email = "safa@example.test";

describe("which contact gets the tracking", () => {
  it.each([
    [{ whatsapp }, { channel: "whatsapp", address: whatsapp }],
    [{ phone }, { channel: "sms", address: phone }],
    [{ email }, { channel: "email", address: email }],
    [{ whatsapp, phone, email }, { channel: "whatsapp", address: whatsapp }],
    [{ phone, email }, { channel: "sms", address: phone }],
    [{ whatsapp: " ", phone: "", email }, { channel: "email", address: email }],
    [{}, null], [{ phone: "" }, null],
  ])("%j", (contacts, expected) => expect(trackingContact(contacts)).toEqual(expected));

  it.each([
    [{ whatsapp }, "whatsapp", whatsapp], [{ phone }, "sms", phone], [{ email }, "email", email],
  ] as const)("sends to %j", (contacts, channel, address) => {
    const f = fixture();
    f.run(shop, create);
    const state = structuredClone(f.s);
    const [p] = state.parcels;
    p.buyer = { ...p.buyer, phone: "", ...contacts } as Buyer;
    sendTracking(new Context(state, state.users.find(u => u.id === shop)!, "createParcel", f.env), p);
    expect(state.messages).toMatchObject([{ template: "tracking_buyer", channel, to: { kind: "buyer", name: "Safa", address } }]);
  });

  it("sends nothing when there is no contact", () => {
    const f = fixture();
    f.run(shop, create);
    const state = structuredClone(f.s);
    state.parcels[0].buyer.phone = "";
    sendTracking(new Context(state, state.users.find(u => u.id === shop)!, "createParcel", f.env), state.parcels[0]);
    expect(state.messages).toEqual([]);
  });
});

describe("sending when the parcel is created", () => {
  it("records one message with the number and the private link", () => {
    const f = fixture();
    f.run(shop, { ...sending, draft: { ...draft, contents: "Blue vase" } });
    const p = f.parcel();
    expect(f.s.messages).toHaveLength(1);
    expect(f.s.messages[0]).toMatchObject({
      template: "tracking_buyer", channel: "sms", parcelId: p.id, link: "/b/" + p.buyerToken, at: f.now.toISOString(),
      to: { kind: "buyer", name: p.buyer.name, address: p.buyer.phone },
      values: { tracking: p.trackingNumber, support: f.s.settings.supportPhone },
    });
    // Nothing about the goods or the money goes out with it.
    expect(JSON.stringify(f.s.messages)).not.toMatch(/Blue vase|15000|Book shop|S-150/);
    expect(buyerView(f.s, p.buyerToken)?.alerts).toHaveLength(1);
  });

  it("sends once for a double tap, and not at all when it is off or left out", () => {
    const f = fixture();
    f.run(shop, sending);
    f.run(shop, sending);
    expect(f.s.parcels).toHaveLength(1);
    expect(f.s.messages).toHaveLength(1);
    for (const command of [create, { ...create, sendTracking: false }]) {
      const quiet = fixture();
      quiet.run(shop, command);
      expect(quiet.s.messages).toEqual([]);
    }
  });

  it("sends nothing when the parcel is refused", () => {
    const f = fixture();
    f.run(shop, sending);
    f.blocked(shop, { ...sending, submitKey: "again" }, "duplicate_invoice");
    expect(f.s.messages).toHaveLength(1);
  });
});

describe("telling the recipient about a new total", () => {
  function raise(f: ReturnType<typeof fixture>) {
    const before = f.s.messages.length;
    f.run(shop, { type: "raiseFee", parcelId: f.parcel().id, feeAgorot: 2500 });
    return f.s.messages.slice(before);
  }

  it("sends one update with the total, the same way as the tracking", () => {
    const f = fixture();
    f.run(shop, sending);
    const { id, link, at, template, values, ...same } = f.s.messages[0];
    expect(template).toBe("tracking_buyer");
    expect(raise(f)).toEqual([{ ...same, id: expect.not.stringMatching(id), at, link, template: "fee_changed_buyer",
      values: { ...values, amount: "15500" } }]);
  });

  it("sends only the new delivery fee when the item is prepaid", () => {
    const f = fixture();
    f.run(shop, { ...sending, draft: { ...draft, payment: "prepaid", itemAgorot: 0, prepaidAgorot: 13000 } });
    expect(raise(f)).toMatchObject([{ values: { amount: "2500" } }]);
  });

  it("stays quiet when no tracking was sent", () => {
    const f = fixture();
    f.run(shop, create);
    expect(raise(f)).toEqual([]);
  });

  it("stays quiet when the tracking went to a wrong number that was corrected since", () => {
    const f = fixture();
    f.run(shop, sending);
    f.run(shop, { type: "editParcel", parcelId: "ABU-1", draft: { ...draft, buyer: { ...draft.buyer, phone: "0599000098" } } });
    expect(raise(f)).toEqual([]);
  });

  it("goes to the contact on the parcel now", () => {
    const f = fixture();
    f.run(shop, sending);
    const buyer = { ...draft.buyer, name: "Safa Omar", whatsapp };
    f.run(shop, { type: "editParcel", parcelId: f.parcel().id, draft: { ...draft, buyer } });
    expect(raise(f)).toMatchObject([{ channel: "whatsapp", to: { kind: "buyer", name: "Safa Omar", address: "+970569000120" } }]);
  });
});

describe("what the shop needs to send it again", () => {
  it("is for the parcel's own shop only", () => {
    const f = fixture(true);
    const p = f.parcel("ABU-1020");
    expect(trackingFor(f.s, user(shop), p.id)).toEqual({
      number: p.trackingNumber, sent: null,
      shopName: f.s.shops.find(s => s.id === p.shopId)!.name, contacts: { phone: p.buyer.phone },
    });
    for (const id of ["u-shop-phones", driver, dispatch, owner, admin, finance, "u-suspended", "nobody"]) {
      expect(trackingFor(f.s, user(id), p.id), id).toBeNull();
    }
    expect(trackingFor(f.s, { kind: "buyer", token: p.buyerToken }, p.id)).toBeNull();
    expect(trackingFor(f.s, user(shop), "ABU-1023")).toBeNull();
    expect(trackingFor(f.s, user(shop), "ABU-0")).toBeNull();
  });

  it("offers it at every stage, and forgets it was sent once the phone changes", () => {
    const f = fixture();
    f.run(shop, sending);
    const read = () => trackingFor(f.s, user(shop), "ABU-1")!;
    expect(read()).toMatchObject({ sent: "sms", contacts: { phone } });
    const before = read();
    f.run(shop, { type: "editParcel", parcelId: "ABU-1", draft: { ...draft, buyer: { ...draft.buyer, phone: "0599000098" } } });
    expect(read()).toMatchObject({ sent: null, number: before.number, contacts: { phone: "0599000098" } });
    f.run(shop, { type: "cancelParcel", parcelId: "ABU-1", reason: "Exchange" });
    expect(read().number).toBe(before.number);
  });
});

it("notifies once for an edited fee", () => {
  const f = fixture();
  f.run(shop, { ...create, sendTracking: true });
  const parcelId = f.parcel().id;
  const edit = { type: "editParcel", parcelId, draft: { ...draft, feeAgorot: 2500 } } as const;
  const totals = () => f.s.messages.filter(m => m.template === "fee_changed_buyer").map(m => m.values.amount);
  f.run(shop, { ...edit, expectedFeeAgorot: 2000 });
  f.run(shop, { ...edit, expectedFeeAgorot: 2500 });
  expect(totals()).toEqual(["15500"]);
  f.run(shop, { type: "raiseFee", parcelId, feeAgorot: 3000 });
  expect(f.parcel().feeAgorot).toBe(3000);
  expect(totals()).toEqual(["15500", "16000"]);
});

it("rejects a draft opened before a raise, even when the old fee is untouched", () => {
  const f = fixture();
  f.run(shop, sending);
  const parcelId = f.parcel().id;
  const stale = { type: "editParcel", parcelId, draft: { ...draft, contents: "Book" } } as const;
  f.run(shop, { type: "raiseFee", parcelId, feeAgorot: 2500 });
  f.blocked(shop, { ...stale, expectedFeeAgorot: 2000 }, "fee_changed");
  f.blocked(shop, stale, "fee_changed");
  expect(f.parcel().feeAgorot).toBe(2500);
  expect(f.s.messages.filter(m => m.template === "fee_changed_buyer")).toHaveLength(1);
});
