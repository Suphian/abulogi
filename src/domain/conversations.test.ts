import { describe, expect, it } from "vitest";
import { conversationsFor, questionId } from "./conversations";
import { admin, dispatch, driver, fixture, freeze, owner, shop, user } from "./fixtures";

describe("conversations", () => {
  it("keeps each question and its answer in order with the shop's notifications", () => {
    const f = fixture();
    const parcelId = f.out();
    f.run(shop, { type: "openIssue", parcelId, kind: "help", topic: "where_is_it", note: "When?" });
    const issueId = f.s.issues[0].id;
    const open = conversationsFor(f.s, user(dispatch)).find(t => t.needsAnswer)!;
    expect(open.last).toMatchObject({ id: questionId(issueId), from: "shop", canAnswer: true });
    for (const person of [shop, admin]) {
      expect(conversationsFor(f.s, user(person)).find(t => t.needsAnswer)?.last).toMatchObject({ canAnswer: false });
    }
    f.now.setMinutes(f.now.getMinutes() + 5);
    f.run(dispatch, { type: "resolveIssue", issueId, resolution: "Today" });
    for (const person of [shop, owner, dispatch]) {
      const thread = conversationsFor(freeze(f.s), user(person))[0];
      expect(thread.kind).toBe("shop");
      expect(thread.needsAnswer).toBe(false);
      expect(thread.entries.map(e => e.type)).toEqual(["message", "question", "answer"]);
      expect(thread.last).toMatchObject({ text: "Today", parcelIds: [parcelId] });
    }
    expect(conversationsFor(f.s, user("u-shop-phones"))).toEqual([]);
  });

  it("does not leak a buyer link, another shop's messages, or unrelated driver stops", () => {
    const f = fixture(true);
    for (const actor of [null, user("u-suspended"), { kind: "buyer" as const, token: f.parcel("ABU-1020").buyerToken }]) {
      expect(conversationsFor(f.s, actor)).toEqual([]);
    }
    const merchant = conversationsFor(f.s, user(shop));
    expect(merchant.map(t => t.kind)).toEqual(["shop"]);
    const stops = conversationsFor(f.s, user(driver));
    expect(stops.map(t => t.kind)).toEqual(["driver"]);
    for (const e of merchant[0].entries) {
      expect(e.parcelIds.every(id => f.parcel(id).shopId === "shop-shoes")).toBe(true);
    }
    for (const e of stops[0].entries) {
      expect(e.parcelIds.length).toBeGreaterThan(0);
      for (const id of e.parcelIds) expect(f.parcel(id).assignee).toEqual({ kind: "driver", userId: driver });
    }
    for (const person of [shop, driver, admin, owner]) {
      expect(JSON.stringify(conversationsFor(f.s, user(person)))).not.toContain("/b/");
    }
    const threads = conversationsFor(f.s, user(dispatch));
    const last = threads.map(t => t.last.at);
    expect(last).toEqual([...last].sort().reverse());
    expect(threads.flatMap(t => t.entries).some(e => e.type === "message" && e.message.link)).toBe(true);
    expect(threads.flatMap(t => t.entries).some(e => e.type === "message" && e.message.payoutId)).toBe(false);
  });

  it("scopes batches and buyer threads to managed areas before grouping even with a second grant", () => {
    const f = fixture(true);
    const dispatcher = f.s.users.find(u => u.id === dispatch)!;
    dispatcher.areaIds = ["hebron"];
    dispatcher.roles.push("finance");
    const id = "ABU-1020", hidden = "ABU-1021";
    f.parcel(hidden).buyer.phone = f.parcel(id).buyer.phone;
    const driverNotice = f.s.messages.find(m => m.to.kind === "driver")!;
    driverNotice.values.parcelIds = hidden + ", " + id;
    driverNotice.values.windows = "first, second";
    const all = conversationsFor(f.s, user(dispatch)).filter(t => t.kind !== "finance");
    expect(JSON.stringify(all)).not.toContain(hidden);
    expect(all.flatMap(t => t.entries).find(e => e.id === driverNotice.id)).toMatchObject({
      parcelIds: [id], message: { values: { windows: "second", count: "1", parcelIds: id } },
    });
  });

  it("joins the driver's updates and assignments without giving a driver the buyer link", () => {
    const f = fixture(true);
    const notices = conversationsFor(f.s, user(driver))[0].entries;
    expect(notices.some(e => e.type === "message" && e.message.template === "driver_assigned")).toBe(true);
    expect(notices.some(e => e.type === "message" && e.message.template === "driver_update_dispatch")).toBe(true);
    expect(notices.every(e => e.type === "message" && !e.message.link)).toBe(true);
  });

  it("groups a repeat buyer using local and international forms of the same phone", () => {
    const f = fixture(true);
    const one = f.parcel("ABU-1020");
    const two = f.parcel("ABU-1021");
    two.buyer.phone = "+970 " + one.buyer.phone!.slice(1);
    for (const message of f.s.messages) {
      if (message.parcelId === two.id && message.to.kind === "buyer") message.to.address = two.buyer.phone;
    }
    const threads = conversationsFor(f.s, user(dispatch));
    const buyers = threads.filter(t => t.kind === "buyer" && t.entries.some(e => e.parcelIds.includes(one.id)));
    expect(buyers).toHaveLength(1);
    expect(new Set(buyers[0].entries.flatMap(e => e.parcelIds))).toEqual(new Set([one.id, two.id]));
    expect(conversationsFor(f.s, user(shop)).flatMap(t => t.entries).some(e => e.parcelIds.includes(two.id))).toBe(false);
  });
});
