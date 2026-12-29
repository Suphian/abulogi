import { expect, it } from "vitest";
import { conversationsFor } from "./conversations";
import { pickupCancellation } from "./dispatch";
import { create, driver, fixture, other, proof, receipt, shop, user } from "./fixtures";
import { boardStatusFor, offersFor, parcelFor, shopLabel, type MessageTemplate, type ShopLabel } from "./index";
import { nextShopReminderAt, shopNoticesFor } from "./shopNotices";

it("shows one current shop notice through a fee raise, two drivers and delivery", () => {
  const f = fixture();
  for (const u of f.s.users) if (u.roles.includes("driver")) u.online = true;
  f.run(shop, create);
  const viewer = user(shop);
  const parcelId = f.parcel().id;
  const parcelIds = [parcelId];
  const board = () => boardStatusFor(f.s, viewer, parcelId, f.now);
  const advance = (ms: number) => f.now.setTime(+f.now + ms);
  const inbox = () => conversationsFor(f.s, viewer, f.now).flatMap(thread => thread.entries)
    .flatMap(entry => entry.type === "message" && entry.message.parcelId === parcelId ? [entry.message.template] : []);
  const ids = new Set<string>();
  function check(status: ShopLabel, expected?: MessageTemplate) {
    const current = shopNoticesFor(f.s, viewer, f.now);
    expect(shopLabel(f.parcel())).toBe(status);
    expect(current.map(m => m.template)).toEqual(expected ? [expected] : []);
    expect(shopNoticesFor(f.s, viewer, f.now)).toEqual(current);
    expect(shopNoticesFor(f.s, user(driver), f.now)).toEqual([]);
    expect(shopNoticesFor(f.s, user("u-shop-home"), f.now)).toEqual([]);
    if (expected) {
      expect(ids.has(current[0].id)).toBe(false);
      ids.add(current[0].id);
    }
    return current[0];
  }

  check("submitted");
  expect(board()).toMatchObject({ state: "finding", drivers: 2 });
  expect(nextShopReminderAt(f.s, viewer, f.now)).toBe(+f.now + 300_000);
  advance(299_999);
  check("submitted");
  expect(inbox()).toEqual([]);
  advance(1);
  const reminder = check("submitted", "raise_fee_shop");
  const feeAgorot = Number(reminder.values.amount);
  expect(board()).toMatchObject({ state: "no_takers", raiseToAgorot: feeAgorot });
  expect(feeAgorot).toBeGreaterThan(f.parcel().feeAgorot);
  expect(inbox()).toEqual(["raise_fee_shop"]);

  f.run(shop, { type: "raiseFee", parcelId, feeAgorot });
  check("submitted");
  expect(inbox()).toEqual([]);
  expect(f.parcel()).toMatchObject({ feeAgorot, amountDueAgorot: create.draft.itemAgorot + feeAgorot });
  expect(board()).toMatchObject({ state: "finding", since: f.now.toISOString() });
  expect(offersFor(f.s, user(driver), f.now)).toMatchObject([{ parcelIds, payAgorot: feeAgorot }]);
  expect(parcelFor(f.s, user(driver), parcelId)).toBeNull();

  advance(1000);
  f.run(driver, { type: "acceptOffer", ...f.offer(driver, parcelId) });
  check("confirmed", "pickup_accepted");
  expect(board()).toMatchObject({ state: "accepted", driver: { name: { en: "Karam" } } });
  expect(parcelFor(f.s, user(driver), parcelId)).toMatchObject({ serviceFeeAgorot: 0, serviceFeeBps: 0 });
  advance(1000);
  f.run(driver, pickupCancellation(f.parcel(parcelId)));
  check("submitted", "pickup_cancelled_shop");
  expect(board()).toMatchObject({ state: "finding", drivers: 1 });
  expect(offersFor(f.s, user(driver), f.now)).toEqual([]);
  expect(offersFor(f.s, user(other), f.now)).toMatchObject([{ parcelIds }]);
  advance(1000);
  f.run(other, { type: "acceptOffer", ...f.offer(other, parcelId) });
  check("confirmed", "pickup_accepted");
  expect(board()).toMatchObject({ state: "accepted", driver: { name: { en: "Dana" } } });
  advance(1000);
  f.run(other, { type: "markPickedUp", parcelId });
  check("picked_up");
  f.run(other, { type: "startDelivery", parcelIds });
  check("out_for_delivery");
  advance(300_000);
  f.run(other, { type: "completeDelivery", parcelId, ...proof,
    receipt: { ...receipt, amountAgorot: f.parcel().amountDueAgorot } });
  check("delivered_payout_pending");
  expect(inbox()).toEqual(["pickup_accepted", "pickup_cancelled_shop", "pickup_accepted", "delivered_shop"]);
  expect(ids.size).toBe(4);
});
