import { describe, expect, it } from "vitest";
import { chatsFor } from "./chat";
import {
  admin, create, dispatch, draft, driver, fixture, freeze, other, proof, receipt, shop, user, window,
} from "./fixtures";
import { manifestCsv, suggestPlan, type Actor, type AppState, type Command } from "./index";
import { relayFor } from "./relay";
import { codeText, manifestRow, paperBuyer, scopeContacts } from "./contacts";
import { disputeRecord, incomingCall } from "./incoming";

const id = "ABU-1";
const d = user(driver);
const buyer = (s: AppState) => ({ kind: "buyer", token: s.parcels[0].buyerToken } as const);
const numberOf = (s: AppState, id: string) => s.users.find(u => u.id === id)!.phone!;
const give = (userId: string, parcelIds = [id]) =>
  ({ type: "assignParcels", parcelIds, assignee: { kind: "driver", userId } } as const);
function assigned(contact: Partial<typeof draft.buyer> = {}) {
  const f = fixture();
  f.run(shop, { ...create, draft: { ...draft, buyer: { ...draft.buyer, ...contact } } });
  expect(relayFor(f.s, buyer(f.s), id)).toBeNull();
  expect(f.s.callCodes).toEqual({});
  f.run(dispatch, give(driver));
  return f;
}
const pair = (s: AppState, who = driver) => [relayFor(s, buyer(s), id), relayFor(s, user(who), id)].map(line => line!.code);
/** Written nowhere, in either way of writing it. */
function expectGone(s: AppState, codes: string[]) {
  for (const code of codes) for (const text of [code, codeText(code)]) expect(JSON.stringify(s)).not.toContain(text);
}

it("requires separate random codes for the two ends of a call, even with a recognized caller ID", () => {
  const f = assigned();
  const s = freeze(JSON.parse(JSON.stringify(f.s)) as AppState);
  const relay = relayFor(s, d, id)!;
  expect(Object.keys(relay).sort()).toEqual(["code", "number"]);
  const customer = relayFor(s, buyer(s), id)!;
  expect(customer.number).toBe(relay.number);
  expect(customer.code).not.toBe(relay.code);
  for (const { code } of [relay, customer]) expect(code).toMatch(/^\d{10}$/);
  for (const [actor, own, wrong, caller] of [[d, relay, customer, numberOf(s, driver)],
    [buyer(s), customer, relay, s.parcels[0].buyer.phone!]] as const) {
    const view = scopeContacts(s, actor);
    expect(relayFor(view, actor, id)).toEqual(own);
    expect(JSON.stringify(view)).not.toContain(wrong.code);
    for (const code of [wrong.code, "100001", "1", id]) {
      expect(incomingCall(s, { caller, dialed: own.number, code }).kind).toBe("retry");
    }
    expect(incomingCall(s, { caller, dialed: own.number, code: own.code }).kind).toBe("connect");
  }
  expect(relayFor(s, d, "missing")).toBeNull();
  for (const a of [user(shop), user(dispatch), user(other), { kind: "buyer" as const, token: "" },
    { kind: "buyer" as const, token: "old" }]) expect(relayFor(s, a, id)).toBeNull();
  expect([f.parcel().buyer.phone, numberOf(s, driver)]).not.toContain(relay.number);
  const publicData = JSON.stringify([paperBuyer(f.parcel()), s.audit, s.messages, s.parcels, scopeContacts(s, user(shop)),
    scopeContacts(s, user(admin)), scopeContacts(s, null)]);
  for (const { code } of [relay, customer]) expect(publicData).not.toContain(code);
});

it("prints the driver's own line and code on the run list, never the recipient's number or code", () => {
  const f = assigned({ phone: "052 000 0001", whatsapp: "+962 79 000 0001", email: "safa@example.test" });
  f.run(dispatch, { type: "changeWindow", parcelId: id, window });
  const p = f.parcel();
  const [theirs, mine] = pair(f.s);
  const line = { number: relayFor(f.s, d, id)!.number, code: mine };
  for (const who of [dispatch, "u-owner"]) {
    const copy = scopeContacts(f.s, user(who));
    for (const s of [f.s, copy]) {
      expect(manifestRow(s, user(who), p).call, who).toEqual(line);
      const paper = manifestCsv(s, user(who), driver, window.day)!;
      expect(paper.split("\r\n")[0]).toBe('\uFEFF"Stop","Parcel","Window","Buyer","Private line","Driver code","Locality","Landmark","Due ILS"');
      expect(paper).toContain(`"'${line.number}","${codeText(mine)}"`);
      for (const secret of [theirs, codeText(theirs), "520000001", "790000001", p.buyer.email!]) expect(paper).not.toContain(secret);
    }
    // Staff still see how to reach the recipient, but the recipient's code is theirs alone.
    expect(copy.parcels[0].buyer).toEqual(p.buyer);
    expect(JSON.stringify(copy)).not.toContain(theirs);
  }
  // Nobody else gets a code from the same row, not even the driver before asking for their own.
  for (const who of [shop, admin, "u-finance", other, driver]) {
    expect(manifestRow(f.s, user(who), p).call, who).toBeUndefined();
    expect(manifestCsv(f.s, user(who), driver, window.day), who).toBeNull();
  }
  expect(manifestRow(f.s, buyer(f.s), p).call).toBeUndefined();
  // Dispatch in another area has no business with this run.
  const limited = structuredClone(f.s);
  limited.users.find(u => u.id === dispatch)!.areaIds = ["bethlehem"];
  expect(manifestRow(limited, user(dispatch), p).call).toBeUndefined();
  expect(JSON.stringify(scopeContacts(limited, user(dispatch)))).not.toContain(mine);
});

it("uses the ID source, retries collisions across shipments and keeps codes stable through reorder", () => {
  const f = fixture();
  for (const n of [1, 2]) {
    f.run(shop, { ...create, submitKey: "shipment-" + n, draft: { ...draft, invoiceNumber: "INV-" + n } });
  }
  let seq = 0;
  f.env.newId = () => (0xabcdef123456 + Math.floor(++seq / 2)).toString(16).padStart(32, "a");
  const parcelIds = ["ABU-1", "ABU-2"];
  f.run(dispatch, give(driver, parcelIds));
  const codes = () => f.s.parcels.flatMap(p => [relayFor(f.s, d, p.id)?.code,
    relayFor(f.s, { kind: "buyer", token: p.buyerToken }, p.id)?.code]);
  const first = codes();
  expect(new Set(first).size).toBe(4);
  expect(first.every(c => !!c && /^\d{10}$/.test(c))).toBe(true);
  expect(first[0]).not.toBe(relayFor(assigned().s, d, id)?.code);
  f.run(dispatch, { type: "reorderStops", parcelIds: [...parcelIds].reverse(), driverId: driver });
  expect(codes()).toEqual(first);
  f.run(shop, { type: "cancelParcel", parcelId: id, reason: "Order withdrawn" });
  expectGone(f.s, first.slice(0, 2) as string[]);
  expect(codes().slice(2)).toEqual(first.slice(2));
});

it("revokes the first driver before pickup and both sides on delivery", () => {
  const f = assigned();
  const b = buyer(f.s);
  const { number: dialed, code } = relayFor(f.s, d, id)!;
  const oldBuyer = relayFor(f.s, b, id)!.code;
  const caller = numberOf(f.s, driver);
  f.run(dispatch, give(other));
  expect(relayFor(f.s, d, id)).toBeNull();
  expect(incomingCall(f.s, { caller, dialed, code })).toEqual({ kind: "support" });
  const inbound = { caller: f.parcel().buyer.phone!, dialed, code: relayFor(f.s, b, id)!.code };
  const next = relayFor(f.s, user(other), id)!;
  for (const old of [code, oldBuyer]) {
    expect(incomingCall(f.s, { ...inbound, code: old }).kind).not.toBe("connect");
  }
  expectGone(f.s, [code, oldBuyer]);
  expect(incomingCall(f.s, inbound)).toMatchObject({ kind: "connect", to: numberOf(f.s, other) });
  f.run(other, { type: "markPickedUp", parcelId: id });
  f.run(other, { type: "startDelivery", parcelIds: [id] });
  f.run(other, { type: "completeDelivery", parcelId: id, ...proof, receipt });
  expect(incomingCall(f.s, inbound)).toEqual({ kind: "support" });
  expect(relayFor(f.s, b, id)).toBeNull();
  expect(relayFor(f.s, user(other), id)).toBeNull();
  expectGone(f.s, [inbound.code, next.code]);
  expect(f.s.callCodes).toEqual({});
});

it.each([["the driver", driver], ["dispatch", dispatch]])("takes both codes away when %s cancels the pickup", (_, who) => {
  const f = assigned();
  const b = buyer(f.s);
  const dialed = relayFor(f.s, d, id)!.number;
  const first = pair(f.s);
  const callers = [f.parcel().buyer.phone!, numberOf(f.s, driver)];
  f.run(who, { type: "cancelPickup", parcelIds: [id], reason: "Flat tyre" });
  expect(f.parcel()).toMatchObject({ status: "submitted", assignee: null });
  expect(f.s.callCodes).toEqual({});
  expectGone(f.s, first);
  for (const actor of [b, d]) {
    expect(relayFor(f.s, actor, id)).toBeNull();
    expect(relayFor(scopeContacts(f.s, actor), actor, id)).toBeNull();
  }
  callers.forEach((caller, i) => expect(incomingCall(f.s, { caller, dialed, code: first[i] })).toEqual({ kind: "support" }));

  // The next driver starts with new codes, and the first one's still open nothing.
  f.run(dispatch, give(other));
  const second = pair(f.s, other);
  expect(new Set([...first, ...second]).size).toBe(4);
  expect(relayFor(f.s, d, id)).toBeNull();
  for (const code of [...first, ...second]) {
    expect(incomingCall(f.s, { caller: callers[1], dialed, code })).toEqual({ kind: "support" });
  }
  expect(incomingCall(f.s, { caller: callers[0], dialed, code: first[0] })).toMatchObject({ kind: "retry" });
  expect(incomingCall(f.s, { caller: callers[0], dialed, code: second[0] })).toMatchObject({ kind: "connect", driverId: other });

  // Even the same driver taking it back gets new ones.
  f.run(who === driver ? other : dispatch, { type: "cancelPickup", parcelIds: [id] });
  f.run(dispatch, give(driver));
  expect(new Set([...first, ...second, ...pair(f.s)]).size).toBe(6);
});

it("takes both codes away when the shop cancels, though the driver it was with can still read the chat", () => {
  const f = assigned({ phone: "0520000001" });
  const b = buyer(f.s);
  const dialed = relayFor(f.s, d, id)!.number;
  const [theirs, mine] = pair(f.s);
  f.run(b, { type: "sendChat", contact: chatsFor(f.s, b).find(c => c.kind === "driver")!.key, text: "Blue door" });
  f.run(shop, { type: "cancelParcel", parcelId: id, reason: "Order withdrawn" });
  expect(f.parcel()).toMatchObject({ status: "cancelled", assignee: null, lastDriver: driver });
  expect(f.s.callCodes).toEqual({});
  expectGone(f.s, [theirs, mine]);
  for (const [actor, secret] of [[b, numberOf(f.s, driver).slice(1)], [d, "520000001"]] as const) {
    const copy = scopeContacts(f.s, actor);
    expect(relayFor(copy, actor, id)).toBeNull();
    expect(chatsFor(copy, actor).find(c => c.parcelId === id)).toMatchObject({ closed: true, messages: [{ text: "Blue door" }] });
    expect(JSON.stringify(copy)).not.toContain(secret);
  }
  expect(incomingCall(f.s, { caller: "0520000001", dialed, code: theirs })).toEqual({ kind: "support" });
  expect(incomingCall(f.s, { caller: numberOf(f.s, driver), dialed, code: mine })).toEqual({ kind: "support" });
});

it("takes both codes away when a new vehicle can no longer carry the parcel", () => {
  const f = fixture();
  f.run(shop, { ...create, draft: { ...draft, size: "large" } });
  f.run(dispatch, give(driver));
  const codes = pair(f.s);
  f.run(admin, { type: "setVehicle", userId: driver, vehicle: { kind: "bicycle" } });
  expect(f.parcel().assignee).toBeNull();
  expect(f.s.callCodes).toEqual({});
  expectGone(f.s, codes);
});

it("gives a day plan's new stops their codes and leaves the others alone", () => {
  const f = assigned();
  const before = pair(f.s);
  f.run(shop, { ...create, submitKey: "two", draft: { ...draft, invoiceNumber: "two" } });
  for (const p of f.s.parcels) f.run(dispatch, { type: "changeWindow", parcelId: p.id, window });
  expect(relayFor(f.s, { kind: "buyer", token: f.parcel("ABU-2").buyerToken }, "ABU-2")).toBeNull();
  const { runs } = suggestPlan(f.s, user(dispatch), window.day, f.now)!;
  f.run(dispatch, { type: "applyPlan", day: window.day, runs } as Command);
  const holder = (parcelId: string) => {
    const { assignee } = f.parcel(parcelId);
    return assignee?.kind === "driver" ? assignee.userId : "";
  };
  expect(holder("ABU-2")).not.toBe("");
  expect(relayFor(f.s, user(holder("ABU-2")), "ABU-2")!.code).toMatch(/^\d{10}$/);
  expect(holder(id)).toBe(driver);
  expect(pair(f.s)).toEqual(before);
});

it("removes both codes on return and rotates them when the customer link changes", () => {
  const f = assigned();
  const old = pair(f.s);
  f.run(shop, { type: "editParcel", parcelId: id, draft: { ...draft, buyer: { ...draft.buyer, phone: "0569000098" } } });
  expectGone(f.s, old);
  const next = pair(f.s);
  f.run(driver, { type: "markPickedUp", parcelId: id });
  f.run(driver, { type: "startDelivery", parcelIds: [id] });
  f.run(dispatch, { type: "startReturn", parcelId: id, reason: "Customer declined" });
  // Still in the car, so they may still need each other.
  expect(pair(f.s)).toEqual(next);
  f.run(driver, { type: "handBackReturn", parcelId: id, receivedBy: "Sameer" });
  expectGone(f.s, next);
  expect(f.s.callCodes).toEqual({});
});

it("closes on every terminal status, inactive or missing phones, lost roles, carrier and self-calls", () => {
  const f = assigned();
  const b = buyer(f.s);
  const line = relayFor(f.s, d, id)!;
  const call = { caller: numberOf(f.s, driver), dialed: line.number, code: line.code };
  for (const edit of [
    ...(["delivered", "returned", "cancelled"] as const).map(status => (s: AppState) => { s.parcels[0].status = status; }),
    (s: AppState) => { s.parcels[0].assignee = { kind: "carrier" }; },
    (s: AppState) => { s.parcels[0].assignee = null; },
    (s: AppState) => { s.parcels[0].buyer.phone = ""; },
    (s: AppState) => { s.parcels[0].buyer.phone = call.caller; },
    (s: AppState) => { s.users.find(u => u.id === driver)!.status = "suspended"; },
    (s: AppState) => { s.users.find(u => u.id === driver)!.roles = ["admin"]; },
    (s: AppState) => { delete s.users.find(u => u.id === driver)!.phone; },
    (s: AppState) => { s.users.find(u => u.id === other)!.phone = call.caller; },
  ]) {
    const s = structuredClone(f.s);
    edit(s);
    expect(relayFor(s, b, id)).toBeNull();
    expect(relayFor(s, d, id)).toBeNull();
    expect(incomingCall(s, call)).toEqual({ kind: "support" });
  }
});

it("never routes by code alone or caller alone and limits guesses including empty input", () => {
  const f = assigned();
  const { number: dialed, code } = relayFor(f.s, d, id)!;
  const caller = numberOf(f.s, driver);
  for (const unknown of [null, "", "anonymous", "restricted", numberOf(f.s, other)]) {
    expect(incomingCall(f.s, { caller: unknown, dialed, code })).toEqual({ kind: "support" });
  }
  expect(incomingCall(f.s, { caller, dialed: caller, code })).toEqual({ kind: "support" });
  expect(incomingCall(f.s, { caller, dialed })).toEqual({ kind: "ask" });
  for (const bad of ["", "999999", code + "0", "*" + code]) {
    expect(incomingCall(f.s, { caller, dialed, code: bad })).toEqual({ kind: "retry", failures: 1 });
    expect(incomingCall(f.s, { caller, dialed, code: bad, failures: 2 })).toEqual({ kind: "support" });
  }
  expect(incomingCall(f.s, { caller, dialed, code, failures: 3 })).toEqual({ kind: "support" });
});

it("disambiguates family phones, two drivers and a multi-stop run, normalizing both prefixes", () => {
  const f = assigned();
  f.out({ ...draft, invoiceNumber: "shared" }, "ABU-2");
  f.out({ ...draft, invoiceNumber: "third", buyer: { ...draft.buyer, phone: "0569000780" } }, "ABU-3");
  f.run(dispatch, { type: "assignParcels", parcelIds: [id], assignee: { kind: "driver", userId: other } });
  const { number: dialed, code } = relayFor(f.s, buyer(f.s), id)!;
  const family = "+972 59 900 0099";
  expect(incomingCall(f.s, { caller: family, dialed })).toEqual({ kind: "ask" });
  expect(incomingCall(f.s, { caller: family, dialed, code })).toMatchObject({
    kind: "connect", callerId: dialed, to: numberOf(f.s, other), from: "buyer",
  });
  const second = relayFor(f.s, { kind: "buyer", token: f.parcel("ABU-2").buyerToken }, "ABU-2")!;
  expect(incomingCall(f.s, { caller: draft.buyer.phone, dialed, code: second.code }))
    .toMatchObject({ kind: "connect", to: numberOf(f.s, driver) });
  const caller = numberOf(f.s, driver);
  expect(incomingCall(f.s, { caller, dialed, code })).toMatchObject({ kind: "retry" });
  expect(incomingCall(f.s, { caller, dialed })).toEqual({ kind: "ask" });
  const link = incomingCall(f.s, { caller, dialed, code: relayFor(f.s, d, "ABU-3")!.code });
  expect(link).toMatchObject({ kind: "connect", callerId: dialed, to: "0569000780", from: "driver" });
  if (link.kind !== "connect") throw new Error("Expected a connection");
  expect(disputeRecord(link, f.now.toISOString(), 49)).toEqual({
    driverId: driver, parcelId: "ABU-3", from: "driver", at: f.now.toISOString(), seconds: 49,
  });
});

describe("numbers from other countries", () => {
  const anyone: Actor[] = [user(shop), user(dispatch), user(admin), user("u-owner"), user("u-finance")];

  it("connects an Israeli number on file both ways, however the network writes it", () => {
    const f = assigned({ phone: "+972 52 000 0001" });
    expect(f.parcel().buyer.phone).toBe("0520000001");
    const [theirs, mine] = pair(f.s);
    const dialed = relayFor(f.s, d, id)!.number;
    for (const caller of ["+972520000001", "00972520000001", "0520000001", "972-52-000-0001"]) {
      expect(incomingCall(f.s, { caller, dialed }), caller).toEqual({ kind: "ask" });
      expect(incomingCall(f.s, { caller, dialed, code: theirs }), caller).toMatchObject({ kind: "connect", to: numberOf(f.s, driver) });
    }
    expect(incomingCall(f.s, { caller: "+970" + numberOf(f.s, driver).slice(1), dialed, code: mine }))
      .toMatchObject({ kind: "connect", to: "0520000001", callerId: dialed });
    // 052 does not exist under +970, so that caller isn't the person on file.
    expect(incomingCall(f.s, { caller: "+970520000001", dialed, code: theirs })).toEqual({ kind: "support" });
  });

  it("connects a driver with an Israeli number, and the recipient never receives it", () => {
    const f = assigned();
    f.run(admin, { type: "changePhone", userId: driver, phone: "054 000 0002", whatsapp: "+962 79 000 0002", verifiedWith: "Call" });
    const [theirs, mine] = pair(f.s);
    const dialed = relayFor(f.s, d, id)!.number;
    expect(incomingCall(f.s, { caller: "+972540000002", dialed, code: mine })).toMatchObject({ kind: "connect", from: "driver" });
    expect(incomingCall(f.s, { caller: draft.buyer.phone!, dialed, code: theirs })).toMatchObject({ kind: "connect", to: "0540000002" });
    expect(JSON.stringify(scopeContacts(f.s, buyer(f.s))).replace(/[\s-]/g, "")).not.toMatch(/540000002|790000002/);
  });

  it("only knows the phone on file, so a different WhatsApp number reaches support with the right code", () => {
    const f = assigned({ phone: "0599000001", whatsapp: "+962 79 000 0001" });
    expect(f.parcel().buyer.whatsapp).toBe("+962790000001");
    const [theirs] = pair(f.s);
    const dialed = relayFor(f.s, d, id)!.number;
    for (const caller of ["+962790000001", "0790000001"]) {
      expect(incomingCall(f.s, { caller, dialed, code: theirs })).toEqual({ kind: "support" });
    }
    expect(incomingCall(f.s, { caller: "+970599000001", dialed, code: theirs })).toMatchObject({ kind: "connect" });

    const second = assigned({ phone: "0599000001", whatsapp: "056 900 0002" });
    const [code] = pair(second.s);
    expect(incomingCall(second.s, { caller: "0569000002", dialed, code })).toEqual({ kind: "support" });
  });

  it.each([
    ["a WhatsApp number", { phone: "", whatsapp: "+970 56 900 0002" }],
    ["a Jordanian WhatsApp number", { phone: "", whatsapp: "+962 79 000 0001" }],
    ["an email", { phone: "", email: "safa@example.test" }],
  ])("gives no code to somebody with only %s, who can still write", (_, contact) => {
    const f = assigned(contact);
    for (const actor of [buyer(f.s), d]) {
      const copy = scopeContacts(f.s, actor);
      for (const s of [f.s, copy]) {
        expect(relayFor(s, actor, id)).toBeNull();
        expect(chatsFor(s, actor).find(c => c.parcelId === id)).toMatchObject({ closed: false });
      }
    }
    expect(manifestRow(f.s, user(dispatch), f.parcel()).call).toBeUndefined();
    for (const actor of anyone) expect(JSON.stringify(scopeContacts(f.s, actor))).not.toMatch(/"(buyer|driver)":"\d{10}"/);
  });
});
