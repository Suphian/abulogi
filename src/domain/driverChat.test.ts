import { pickupCancellation } from "@/domain/dispatch";
import { describe, expect, it } from "vitest";
import { chatsFor } from "./chat";
import { scopeContacts } from "./contacts";
import { driverChatsFor, firstName, type ScreenState } from "./driverChat";
import {
  admin, approver, create, dispatch, draft, driver, finance, fixture, other, owner, proof, receipt, shop, user,
} from "./fixtures";
import { buyerView, execute, trackFor, type Actor, type AppState, type Command, type DriverUpdate } from "./index";
import { localNumber, mobile } from "./phone";
import { relayFor } from "./relay";

const id = "ABU-1";
const say = (contact: string, text = "Hello") => ({ type: "sendChat", contact, text } as const);
const tap = (update: DriverUpdate, contact = "recipient:" + id) => ({ type: "sendChat", contact, text: "", update } as const);
const read = (contact: string) => ({ type: "readChat", contact } as const);
const texts = (chat?: { messages: { text: string }[] }) => chat?.messages.map(m => m.text);

function setup() {
  const f = fixture();
  const recipient = (parcel = id): Actor => ({ kind: "buyer", token: f.parcel(parcel).buyerToken });
  const card = (parcel = id, state: AppState = f.s) => chatsFor(state, recipient(parcel)).find(c => c.kind === "driver");
  const job = (who = driver, parcel = id) => chatsFor(f.s, user(who)).find(c => c.key === "recipient:" + parcel);
  const give = (who: string | null, parcel = id) => f.run(dispatch, { type: "assignParcels", parcelIds: [parcel],
    assignee: who ? { kind: "driver", userId: who } : { kind: "carrier" } });
  /** Sent by the shop, and no driver has it yet. */
  const posted = () => f.run(shop, create);
  const cancel = (who: string) => f.run(who, pickupCancellation(f.parcel(id)));
  const deliver = (parcel = id, number = receipt.number) => f.run(driver, { type: "completeDelivery", parcelId: parcel, ...proof,
    receipt: { ...receipt, number } });
  return { f, recipient, card, job, give, posted, cancel, deliver };
}

describe("a recipient and the driver holding their parcel", () => {
  it("can write to each other, and the card names nothing but the driver's first name and vehicle", () => {
    const { f, recipient, card, job } = setup();
    f.out();
    const { key, messages, ...shown } = card()!;
    expect(shown).toEqual({ kind: "driver", name: { en: "Karam", ar: "كرم" }, parcelId: id, closed: false, unread: 0,
      vehicle: { kind: "van", name: "Ford Transit", plate: "DEMO-01" } });
    expect(messages).toEqual([]);
    f.run(recipient(), say(key, "Where are you?"));
    f.run(driver, say("recipient:" + id, "Five minutes"));
    expect(card()!.messages.map(m => [m.text, m.mine])).toEqual([["Where are you?", true], ["Five minutes", false]]);
    expect(job()).toMatchObject({ kind: "recipient", name: "Safa", parcelId: id, closed: false });
    expect(job()!.messages.map(m => [m.text, m.mine])).toEqual([["Where are you?", false], ["Five minutes", true]]);
  });

  it("never carries a phone number, a token or a staff ID to either side", () => {
    const { f, recipient, card } = setup();
    f.out();
    f.run(recipient(), say(card()!.key));
    f.run(driver, say("recipient:" + id));
    const phones = [draft.buyer.phone!, f.s.users.find(u => u.id === driver)!.phone!].map(phone => localNumber(phone)!.slice(1));
    const secrets = [f.parcel().buyerToken, ...phones, driver, "driver-1@"];
    for (const view of [chatsFor(f.s, recipient()), chatsFor(f.s, user(driver)).filter(c => c.kind === "recipient")]) {
      for (const secret of secrets) expect(JSON.stringify(view)).not.toContain(secret);
    }
  });

  it("stays between the two of them", () => {
    const { f, recipient, card } = setup();
    f.out();
    const second = f.out({ ...draft, invoiceNumber: "S-2", buyer: { ...draft.buyer, name: "Tala", phone: "0569000002" } });
    f.run(recipient(), say(card()!.key, "Private words"));
    // Same driver, another recipient.
    expect(card(second)!.messages).toEqual([]);
    expect(card(second)!.unread).toBe(0);
    for (const who of [shop, dispatch, owner, admin, finance, approver, other, "u-shop-phones"]) {
      expect(JSON.stringify(chatsFor(f.s, user(who))), who).not.toContain("Private words");
      f.blocked(who, say("recipient:" + id), "not_allowed");
      f.blocked(who, say(card()!.key), "not_allowed");
      f.blocked(who, read("recipient:" + id), "not_allowed");
    }
    f.blocked(recipient(), say("recipient:" + id), "not_allowed");
    f.blocked(recipient(), say("user:" + driver), "not_allowed");
    f.blocked({ kind: "buyer", token: "" }, say(card()!.key), "not_found");
    f.blocked({ kind: "buyer", token: "wrong" }, say(card()!.key), "not_found");
  });

  it.each([
    ["the driver cancels the pickup", driver], ["dispatch takes it back", dispatch], ["dispatch gives it to someone else", null],
  ])("starts fresh when %s, and the first driver is out", (_, who) => {
    const { f, recipient, card, job, give, posted, cancel } = setup();
    const out = () => {
      expect(driverChatsFor(f.s, user(driver))).toEqual([]);
      expect(JSON.stringify(chatsFor(f.s, user(driver)))).not.toContain("Blue door");
      for (const command of [say("recipient:" + id), tap({ kind: "on_my_way" }), read("recipient:" + id)]) {
        f.blocked(driver, command, "not_allowed");
      }
      // A message typed for the first driver is not handed to the next one.
      f.blocked(recipient(), say(first.key, "Blue door"), "not_allowed");
    };
    posted();
    give(driver);
    const first = card()!;
    f.run(recipient(), say(first.key, "Blue door"));
    f.run(driver, say("recipient:" + id, "Thanks"));
    if (who) {
      cancel(who);
      // Back on the board. Nobody has it, so there is no card, no chat and no call.
      expect(f.parcel()).toMatchObject({ status: "submitted", assignee: null });
      expect(chatsFor(f.s, recipient()).map(c => c.key)).toEqual(["shop"]);
      for (const actor of [recipient(), user(driver)]) expect(relayFor(f.s, actor, id)).toBeNull();
      out();
    }
    give(other);
    expect(card()).toMatchObject({ name: { en: "Dana" }, vehicle: { plate: "DEMO-02" }, messages: [], unread: 0 });
    expect(job(other)).toMatchObject({ messages: [], unread: 0 });
    out();
    f.run(recipient(), say(card()!.key, "Hello Dana"));
    expect(texts(job(other))).toEqual(["Hello Dana"]);
    expect(JSON.stringify(chatsFor(f.s, user(driver)))).not.toContain("Hello Dana");
  });

  it("keeps an old assignee off a shipment put back on the board", () => {
    const { f, recipient, card, posted, give } = setup();
    posted();
    give(driver);
    const key = card()!.key;
    f.run(recipient(), say(key, "Blue gate"));
    const waiting = structuredClone(f.s);
    waiting.parcels[0].status = "submitted";
    for (const [actor, contact] of [[user(driver), "recipient:" + id], [recipient(), key]] as const) {
      expect(driverChatsFor(waiting, actor)).toEqual([]);
      expect(relayFor(waiting, actor, id)).toBeNull();
      expect(execute(waiting, actor, say(contact), f.env)).toMatchObject({ ok: false, error: { code: "not_allowed" } });
    }
  });

  it("starts fresh when the private link changes", () => {
    const { f, recipient, card, job, give, posted } = setup();
    posted();
    give(driver);
    const old = recipient();
    f.run(old, say(card()!.key, "For the first number"));
    f.run(shop, { type: "editParcel", parcelId: id, draft: { ...draft, buyer: { ...draft.buyer, phone: "0569000077" } } });
    expect(chatsFor(f.s, old)).toEqual([]);
    expect(card()!.messages).toEqual([]);
    expect(job()!.messages).toEqual([]);
  });

  it("has no driver before one is assigned or while the carrier has it", () => {
    const { f, recipient, card, give, posted } = setup();
    posted();
    expect(card()).toBeUndefined();
    expect(relayFor(f.s, recipient(), id)).toBeNull();
    give(null);
    expect(card()).toBeUndefined();
    expect(relayFor(f.s, recipient(), id)).toBeNull();
    // The shop is still there to help.
    expect(chatsFor(f.s, recipient()).map(c => c.key)).toEqual(["shop"]);
  });

  it("does not depend on the shop being open", () => {
    const { f, recipient, card } = setup();
    f.out();
    const state = { ...f.s, shops: f.s.shops.map(s => ({ ...s, status: "suspended" as const })) };
    expect(chatsFor(state, recipient()).map(c => c.kind)).toEqual(["driver"]);
    expect(card(id, state)).toBeDefined();
  });

  it("keeps several parcels for one person apart", () => {
    const { f, recipient, card, job } = setup();
    f.out();
    const second = f.out({ ...draft, invoiceNumber: "S-2", contents: "Boots" });
    f.run(recipient(second), say(card(second)!.key, "About the boots"));
    expect(job()).toMatchObject({ parcelId: id, name: "Safa", unread: 0, messages: [] });
    expect(job(driver, second)).toMatchObject({ parcelId: second, name: "Safa", unread: 1 });
    expect(card()!.messages).toEqual([]);
  });
});

describe("the copy of the data behind each side's screens", () => {
  // The real one. Private numbers are kept by leaving things out of it: every other account on the
  // recipient's side, every private link on the driver's, and the raw messages between the two.
  const copy = (state: AppState, actor: Actor): ScreenState => scopeContacts(state, actor);

  it("needs only driverChats to show the same chat and to answer", () => {
    const { f, recipient, card, job } = setup();
    f.out();
    f.run(recipient(), say(card()!.key, "Where are you?"));
    f.run(driver, tap({ kind: "arriving_soon" }));
    for (const actor of [recipient(), user(driver)]) {
      const chats = driverChatsFor(f.s, actor);
      expect(chats).toHaveLength(1);
      expect(copy(f.s, actor).chats).toEqual([]);
      expect(driverChatsFor(copy(f.s, actor), actor)).toEqual(chats);
      expect(chatsFor(copy(f.s, actor), actor)).toContainEqual(chats[0]);
    }
    // Commands run on the full data, and the key from the copy fits there.
    f.run(recipient(), say(driverChatsFor(copy(f.s, recipient()), recipient())[0].key, "Thanks"));
    expect(texts(job())).toEqual(["Where are you?", "", "Thanks"]);
  });

  it("gives the recipient the same chat when the copy still holds their driver's account", () => {
    const { f, recipient, card, job, give, posted } = setup();
    posted();
    give(other);
    const { key } = card()!;
    const only: AppState = { ...f.s, users: f.s.users.filter(u => u.id === other) };
    expect(card(id, only)!.key).toBe(key);
    f.run(recipient(), say(card(id, only)!.key, "Hello"));
    expect(texts(job(other))).toEqual(["Hello"]);
  });

  it("holds exactly this about the other side", () => {
    const { f, recipient, card } = setup();
    f.out();
    f.run(recipient(), say(card()!.key));
    const [theirs] = driverChatsFor(f.s, recipient());
    const [mine] = driverChatsFor(f.s, user(driver));
    expect(Object.keys(theirs).sort()).toEqual(["closed", "key", "kind", "messages", "name", "parcelId", "unread", "vehicle"]);
    expect(Object.keys(mine).sort()).toEqual(["closed", "key", "kind", "messages", "name", "parcelId", "unread"]);
    expect(Object.keys(theirs.messages[0]).sort()).toEqual(["at", "id", "mine", "text", "update"]);
  });

  it("gives nothing to anyone else, and a command never trusts it", () => {
    const { f, recipient, card } = setup();
    f.out();
    f.run(recipient(), say(card()!.key));
    for (const who of [shop, dispatch, owner, admin, finance, approver, other]) expect(driverChatsFor(f.s, user(who)), who).toEqual([]);
    expect(driverChatsFor(f.s, { kind: "buyer", token: "" })).toEqual([]);
    const forged: ScreenState = { ...f.s, driverChats: driverChatsFor(f.s, user(driver)) };
    for (const command of [say("recipient:" + id), read("recipient:" + id)]) {
      expect(execute(forged, user(other), command, f.env)).toMatchObject({ ok: false, error: { code: "not_allowed" } });
    }
  });
});

describe("after the job", () => {
  it.each(["delivered", "returned", "cancelled"] as const)("a %s parcel can be read but not answered", end => {
    const { f, recipient, card, job, give, posted, deliver } = setup();
    if (end === "cancelled") {
      posted();
      give(driver);
    } else f.out();
    f.run(recipient(), say(card()!.key, "Are you near?"));
    f.run(driver, say("recipient:" + id, "Yes"));
    if (end === "delivered") deliver();
    else if (end === "cancelled") f.run(shop, { type: "cancelParcel", parcelId: id, reason: "Exchange" });
    else {
      f.run(dispatch, { type: "startReturn", parcelId: id, reason: "Exchange" });
      // Still on its way back, so the two may still talk.
      f.run(recipient(), say(card()!.key, "Please come back"));
      f.run(driver, { type: "handBackReturn", parcelId: id, receivedBy: "Seller" });
    }
    expect(f.parcel().status).toBe(end);
    for (const chat of [card(), job()]) {
      expect(chat).toMatchObject({ closed: true });
      expect(texts(chat)?.slice(0, 2)).toEqual(["Are you near?", "Yes"]);
    }
    f.blocked(recipient(), say(card()!.key), "wrong_status");
    f.blocked(driver, say("recipient:" + id), "wrong_status");
    f.blocked(driver, tap({ kind: "on_my_way" }), "wrong_status");
    expect(relayFor(f.s, recipient(), id)).toBeNull();
    expect(relayFor(f.s, user(driver), id)).toBeNull();
    // Reading still works, and the shop can still be reached.
    f.run(recipient(), read(card()!.key));
    expect(card()!.unread).toBe(0);
    f.run(recipient(), say("shop", "Can you help?"));
  });

  it("stays closed to a driver who cancelled the pickup, even once the shop cancels too", () => {
    const { f, recipient, card, job, give, posted, cancel } = setup();
    posted();
    give(driver);
    f.run(recipient(), say(card()!.key, "For Karam"));
    cancel(driver);
    give(other);
    f.run(recipient(), say(card()!.key, "For Dana"));
    f.run(shop, { type: "cancelParcel", parcelId: id, reason: "Exchange" });
    expect(job(driver)).toBeUndefined();
    f.blocked(driver, read("recipient:" + id), "not_allowed");
    expect(texts(job(other))).toEqual(["For Dana"]);
    expect(texts(card())).toEqual(["For Dana"]);
  });

  it("leaves nothing behind when nobody wrote", () => {
    const { f, card, job, deliver } = setup();
    f.out();
    deliver();
    expect(card()).toBeUndefined();
    expect(job()).toBeUndefined();
  });

  it("closes when the driver stops working here", () => {
    const { f, recipient, card } = setup();
    f.out();
    f.run(recipient(), say(card()!.key));
    f.run(admin, { type: "suspendUser", userId: driver });
    expect(card()).toMatchObject({ closed: true });
    f.blocked(recipient(), say(card()!.key), "wrong_status");
    expect(relayFor(f.s, recipient(), id)).toBeNull();
    f.blocked(driver, say("recipient:" + id), "not_allowed");
  });

  it("hides the recipient's name from the driver again", () => {
    const { f, recipient, card, job, deliver } = setup();
    f.out();
    f.run(recipient(), say(card()!.key));
    deliver();
    expect(job()!.name).toBeUndefined();
    expect(job()!.parcelId).toBe(id);
  });
});

describe("ready-made answers", () => {
  it("answer in one tap and still reach tracking and dispatch", () => {
    const { f, recipient, card, job } = setup();
    f.out();
    f.run(recipient(), say(card()!.key, "Where are you?"));
    const before = f.s.messages.length;
    f.run(driver, tap({ kind: "running_late", minutesLate: 15 }));
    expect(card()!.messages.at(-1)).toMatchObject({ mine: false, update: { kind: "running_late", minutesLate: 15 } });
    expect(job()!.messages.at(-1)).toMatchObject({ mine: true, update: { kind: "running_late", minutesLate: 15 } });
    expect(trackFor(f.s, user(dispatch), id).findLast(e => e.update)?.update).toEqual({ kind: "running_late", minutesLate: 15 });
    expect(f.s.messages.slice(before).map(m => m.template)).toEqual(["driver_update_buyer", "driver_update_dispatch"]);
    expect(f.s.audit.at(-1)).toMatchObject({ action: "sendChat", by: driver });
  });

  it("work before pickup too, without inventing a tracking step", () => {
    const { f, card, give, posted } = setup();
    posted();
    give(driver);
    const steps = f.parcel().history.length;
    f.run(driver, tap({ kind: "on_my_way" }));
    expect(card()!.messages).toMatchObject([{ update: { kind: "on_my_way" } }]);
    expect(f.parcel().history).toHaveLength(steps);
  });

  it("ignore a second tap and refuse a late answer without minutes", () => {
    const { f, card, give, posted } = setup();
    posted();
    give(driver);
    f.run(driver, tap({ kind: "on_my_way" }));
    f.run(driver, tap({ kind: "on_my_way" }));
    expect(card()!.messages).toHaveLength(1);
    f.blocked(driver, tap({ kind: "running_late" }), "missing_field");
    f.blocked(driver, tap({ kind: "running_late", minutesLate: 7 }), "missing_field");
  });

  it("belong to the driver, in this chat only", () => {
    const { f, recipient, card } = setup();
    f.out();
    f.blocked(recipient(), tap({ kind: "on_my_way" }, card()!.key), "not_allowed");
    f.blocked(recipient(), tap({ kind: "on_my_way" }, "shop"), "not_allowed");
    f.blocked(driver, tap({ kind: "on_my_way" }, "support"), "not_allowed");
  });

  it("include an update to the whole route, in chats that have started", () => {
    const { f, recipient, card } = setup();
    f.out();
    const second = f.out({ ...draft, invoiceNumber: "S-2" });
    const route: Command = { type: "sendDriverUpdate", parcelIds: [id, second], update: { kind: "checkpoint" } };
    f.run(recipient(), say(card()!.key, "Where are you?"));
    f.run(driver, route);
    f.run(driver, route);
    expect(card()).toMatchObject({ unread: 1, messages: [{ mine: true }, { mine: false, update: { kind: "checkpoint" } }] });
    // The others see it on their tracking page, as before.
    expect(card(second)).toMatchObject({ unread: 0, messages: [] });
    expect(buyerView(f.s, f.parcel(second).buyerToken)?.latestUpdate?.update.kind).toBe("checkpoint");
  });

  it("still answer when tracking has just had the same update", () => {
    const { f, recipient, card } = setup();
    f.out();
    f.run(driver, { type: "sendDriverUpdate", parcelIds: [id], update: { kind: "checkpoint" } });
    f.run(recipient(), say(card()!.key, "Where are you?"));
    const steps = f.parcel().history.length;
    f.run(driver, tap({ kind: "checkpoint" }));
    expect(card()!.messages.at(-1)).toMatchObject({ mine: false, update: { kind: "checkpoint" } });
    expect(f.parcel().history).toHaveLength(steps);
  });
});

describe("new messages", () => {
  it("are counted for the other side until they are read, without a history entry", () => {
    const { f, recipient, card, job } = setup();
    f.out();
    const { key } = card()!;
    f.run(recipient(), say(key, "One"));
    f.run(recipient(), say(key, "Two"));
    expect(job()!.unread).toBe(2);
    expect(card()!.unread).toBe(0);
    const log = f.s.audit.length;
    f.run(recipient(), read(key));
    expect(job()!.unread).toBe(2);
    f.run(driver, read("recipient:" + id));
    expect(job()!.unread).toBe(0);
    f.run(driver, say("recipient:" + id, "Three"));
    expect(card()!.unread).toBe(1);
    expect(f.s.audit).toHaveLength(log + 1);
    // Nothing left to read, so nothing is saved.
    const same = f.s;
    f.run(driver, read("recipient:" + id));
    expect(f.s).toBe(same);
  });

  it("tell a recipient who is away once, and never repeat what was written", () => {
    const { f, recipient, card } = setup();
    f.out();
    const notices = () => f.s.messages.filter(m => m.template === "driver_message_buyer");
    f.run(driver, say("recipient:" + id, "Which entrance?"));
    f.run(driver, say("recipient:" + id, "Hello?"));
    expect(notices()).toHaveLength(1);
    // Their page shows the message itself, so the notice isn't repeated there.
    expect(buyerView(f.s, f.parcel().buyerToken)?.alerts.map(a => a.template)).not.toContain("driver_message_buyer");
    expect(notices()[0]).toMatchObject({ to: { kind: "buyer" }, parcelId: id, link: "/b/" + f.parcel().buyerToken });
    expect(JSON.stringify(f.s.messages)).not.toContain("Which entrance?");
    // They are in the chat now, so the next message needs no notice.
    f.run(recipient(), read(card()!.key));
    f.run(recipient(), say(card()!.key, "The back one"));
    f.run(driver, say("recipient:" + id, "Thanks"));
    expect(notices()).toHaveLength(1);
  });

  it("open with data saved before this chat existed", () => {
    const { f, recipient, card } = setup();
    f.out();
    const state: AppState = { ...f.s, chats: [
      { id: "1", thread: "buyer:" + f.parcel().buyerToken, sender: "shop", text: "Your shoes are ready", at: f.s.parcels[0].createdAt },
    ] };
    expect(chatsFor(state, recipient()).find(c => c.key === "shop")?.messages).toMatchObject([{ text: "Your shoes are ready" }]);
    expect(card(id, state)).toMatchObject({ messages: [], unread: 0 });
    const oldest: AppState = { ...f.s, chats: undefined };
    const { key } = card(id, oldest)!;
    const sent = execute(oldest, recipient(), say(key), f.env);
    expect(sent.ok && texts(card(id, sent.value))).toEqual(["Hello"]);
  });
});

describe("calls", () => {
  const lines = ({ f, recipient }: ReturnType<typeof setup>, who = driver) =>
    [relayFor(f.s, recipient(), id)!, relayFor(f.s, user(who), id)!];

  it("go through one AbuLogi number, and each side has a code of their own", () => {
    const test = setup();
    test.f.out();
    const [theirs, mine] = lines(test);
    expect(mine.number).toBe(theirs.number);
    // It can't be anyone's phone.
    expect(mobile(theirs.number)).toBeNull();
    for (const { code } of [theirs, mine]) expect(code).toMatch(/^\d{10}$/);
    expect(mine.code).not.toBe(theirs.code);
  });

  it("get new codes with a new driver and with a new private link, for the same shipment", () => {
    const test = setup();
    const { f, give, posted, cancel } = test;
    posted();
    give(driver);
    const seen = lines(test);
    cancel(driver);
    give(other);
    seen.push(...lines(test, other));
    f.run(shop, { type: "editParcel", parcelId: id, draft: { ...draft, buyer: { ...draft.buyer, phone: "0569000077" } } });
    seen.push(...lines(test, other));
    expect(new Set(seen.map(line => line.code)).size).toBe(6);
  });

  it("are only for these two", () => {
    const { f, recipient } = setup();
    f.out();
    const second = f.out({ ...draft, invoiceNumber: "S-2" });
    for (const who of [shop, dispatch, owner, admin, finance, other]) expect(relayFor(f.s, user(who), id), who).toBeNull();
    expect(relayFor(f.s, recipient(second), id)).toBeNull();
    expect(relayFor(f.s, { kind: "buyer", token: "" }, id)).toBeNull();
    expect(relayFor(f.s, user(driver), "ABU-404")).toBeNull();
  });

  it("need a phone on both ends, while messages do not", () => {
    const { f, recipient, card } = setup();
    f.out();
    const [parcel] = f.s.parcels;
    const noPhone: AppState = { ...f.s, parcels: [{ ...parcel, buyer: { ...parcel.buyer, phone: "" } }] };
    expect(relayFor(noPhone, recipient(), id)).toBeNull();
    expect(relayFor(noPhone, user(driver), id)).toBeNull();
    expect(card(id, noPhone)).toMatchObject({ closed: false });
    const driverWithout: AppState = { ...f.s, users: f.s.users.map(u => u.id === driver ? { ...u, phone: undefined } : u) };
    expect(relayFor(driverWithout, recipient(), id)).toBeNull();
    expect(card(id, driverWithout)).toMatchObject({ closed: false });
  });
});

it("shows a first name without cutting a compound one", () => {
  expect(firstName({ en: "Karam Example", ar: "كرم مثال" })).toEqual({ en: "Karam", ar: "كرم" });
  expect(firstName({ en: "Abd al-Rahman Example", ar: "عبد الرحمن مثال" })).toEqual({ en: "Abd al-Rahman", ar: "عبد الرحمن" });
  expect(firstName({ en: " Abu Omar ", ar: "أبو عمر" })).toEqual({ en: "Abu Omar", ar: "أبو عمر" });
  expect(firstName({ en: "Abdul", ar: "عبد" })).toEqual({ en: "Abdul", ar: "عبد" });
});
