import { describe, expect, it } from "vitest";
import { admin, dispatch, driver, finance, fixture, owner, shop, user } from "./fixtures";
import { shopTotals } from "./index";
import { buyerProfileFor, shopProfileFor } from "./people";

describe("dispatch profiles", () => {
  it("checks the actor before looking up a buyer or shop, even for their own parcel", () => {
    const f = fixture();
    const id = f.out();
    const p = f.parcel(id);
    for (const actor of [null, user("missing"), user("u-suspended"), user(finance), user(driver),
      user(shop), user("u-shop-phones"), { kind: "buyer" as const, token: p.buyerToken }]) {
      expect(shopProfileFor(f.s, actor, p.shopId, f.now)).toBeNull();
      expect(buyerProfileFor(f.s, actor, id, f.now)).toBeNull();
    }
  });

  it("uses the shop balance after refunds and fees only for authorized readers", () => {
    const f = fixture(true);
    for (const person of [owner, admin, dispatch]) {
      const actor = user(person);
      const view = shopProfileFor(f.s, actor, "shop-shoes", f.now)!;
      expect(view.owedAgorot).toBe(shopTotals(f.s, actor, "shop-shoes", f.now)?.owedAgorot);
      expect(view.editable).toBe(person !== dispatch);
      expect(view.questions.map(i => i.parcelId)).toEqual(["ABU-1020"]);
      expect(view.past.some(p => p.id === "ABU-1001")).toBe(true);
      expect(view.open.every(p => p.shopId === view.shop.id)).toBe(true);
    }
    const scoped = shopProfileFor(f.s, user(dispatch), "shop-shoes", f.now)!;
    expect(scoped.owedAgorot).toBeUndefined();
    expect(scoped.shop.payoutAccount.bank).toBe("");
  });

  it("matches normalized numbers across shops, not names, and counts only first attempts", () => {
    const f = fixture(true);
    const p = f.parcel("ABU-1020");
    const first = f.parcel("ABU-1001");
    const retry = f.parcel("ABU-1002");
    first.buyer.phone = "+970 " + p.buyer.phone!.slice(1);
    retry.buyer.phone = "00972" + p.buyer.phone!.slice(1);
    retry.attempts = [{ at: retry.createdAt, by: driver, reason: "no_answer", owner: "buyer" }];
    const view = buyerProfileFor(f.s, user(admin), p.id, f.now)!;
    expect(view.open.map(q => q.id)).toEqual([p.id]);
    expect(view.delivered).toBe(2);
    expect(view.firstTry).toBe(1);
    expect(view.landmarks).toEqual([...new Set([p, retry, first].map(q => q.buyer.landmark))]);
    const dispatcher = f.s.users.find(u => u.id === dispatch)!;
    dispatcher.roles.push("finance");
    dispatcher.areaIds = [p.buyer.areaId];
    expect(buyerProfileFor(f.s, user(dispatch), p.id, f.now)!.past.map(q => q.id)).toEqual([first.id]);
    expect(buyerProfileFor(f.s, user(dispatch), retry.id, f.now)).toBeNull();
    p.buyer.phone = "";
    expect(buyerProfileFor(f.s, user(owner), p.id, f.now)).toBeNull();
  });

  it("keeps both requests visible until dispatch starts a return", () => {
    const f = fixture();
    const parcelId = f.out();
    const buyer = { kind: "buyer" as const, token: f.parcel().buyerToken };
    f.run(buyer, { type: "buyerReschedule", preferredDay: "2026-12-27" });
    f.run(shop, { type: "requestReturn", parcelId, reason: "Size" });
    const requests = () => buyerProfileFor(f.s, user(dispatch), parcelId, f.now)!.requests;
    expect(requests()).toEqual([
      { parcelId, kind: "reschedule", day: "2026-12-27" },
      { parcelId, kind: "return" },
    ]);
    f.run(dispatch, { type: "startReturn", parcelId, reason: "Size" });
    expect(requests()).toEqual([]);
  });
});
