import { expect, it } from "vitest";
import { chatsFor } from "./chat";
import { dispatch, driver, fixture, other, shop, user } from "./fixtures";

const send = (contact: string, text = "Hello") => ({ type: "sendChat", contact, text } as const);

it("keeps dispatch support separate from direct messages", () => {
  const f = fixture();
  f.out();
  f.run(shop, send("support"));
  f.run(dispatch, send("request:" + shop, "How can we help?"));
  f.run(shop, send("user:" + dispatch, "Team chat"));
  const inbox = chatsFor(f.s, user(shop));
  expect(inbox.find(c => c.key === "support")?.messages.map(m => m.mine)).toEqual([true, false]);
  expect(inbox.find(c => c.key === "user:" + dispatch)?.messages).toHaveLength(1);
  expect(chatsFor(f.s, user(other)).flatMap(c => c.messages)).toEqual([]);
  f.blocked(other, send("request:" + shop), "not_allowed");
  f.blocked(shop, send("support", "  "), "missing_field");
});

it("only connects a driver to their assigned merchant", () => {
  const f = fixture();
  f.out();
  f.run(shop, send("user:" + driver));
  f.run(driver, send("user:" + shop));
  expect(chatsFor(f.s, user(shop)).find(c => c.key === "user:" + driver)?.messages).toHaveLength(2);
  f.blocked(other, send("user:" + shop), "not_allowed");
  f.blocked(shop, send("user:" + other), "not_allowed");
});

it("confines customer replies to one private link and hides old replies after rotation", () => {
  const f = fixture();
  const parcel = f.out();
  const buyer = { kind: "buyer", token: f.parcel().buyerToken } as const;
  f.run(shop, send("customer:" + parcel));
  f.run(buyer, send("shop", "Thanks"));
  f.blocked(buyer, send("user:" + driver), "not_allowed");
  expect(chatsFor(f.s, buyer)[0].messages.map(m => m.mine)).toEqual([false, true]);
  expect(JSON.stringify(chatsFor(f.s, user(shop)))).not.toContain(buyer.token);
  const next = { ...f.s, parcels: [{ ...f.parcel(), buyerToken: "new" }] };
  expect(chatsFor(next, buyer)).toEqual([]);
  expect(chatsFor(next, { kind: "buyer", token: "new" })[0].messages).toEqual([]);
});
