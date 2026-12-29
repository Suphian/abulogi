import { describe, expect, it } from "vitest";
import { balanceOf, parcelFor, buyerView, trackFor, type Actor, type ParcelStatus } from "./index";
import { dispatch, draft, driver, finance, fixture, other, proof, receipt, shop, user } from "./fixtures";
import { buyerPayment } from "./money";
import { scopeState } from "./scope";

function delivery() {
  const f = fixture();
  const parcelId = f.out({ ...draft, itemAgorot: 19000 });
  const token = f.parcel().buyerToken;
  const buyer: Actor = { kind: "buyer", token };
  function tracking(actor: Actor = buyer) {
    return trackFor(f.s, actor, parcelId);
  }
  function deliver(amountAgorot: number) {
    f.run(driver, { type: "completeDelivery", parcelId, ...proof, receipt: { ...receipt, amountAgorot },
      partReason: "Private reason" });
  }
  return { f, parcelId, token, buyer, tracking, deliver };
}

describe("buyer payments on the parcel timeline", () => {
  it("adds a forecast to an existing browser parcel without changing it", () => {
    const { f, tracking, token } = delivery();
    const saved = JSON.stringify(f.s);
    const expected = { at: null, type: "payment_due", amountAgorot: 21000 };
    for (const id of [driver, dispatch, finance, shop]) expect(tracking(user(id)).at(-1)).toMatchObject(expected);
    expect(buyerView(JSON.parse(saved), token)?.track).toEqual(tracking());
    expect(tracking().at(-1)).toMatchObject(expected);
    expect(JSON.stringify(f.s)).toBe(saved);
  });

  it("puts a full collection after the matching handoff even when all steps share a timestamp", () => {
    const { f, tracking, deliver } = delivery();
    deliver(21000);
    expect(tracking().slice(-2)).toMatchObject([
      { type: "delivered", at: f.now.toISOString() }, { type: "paid", at: f.now.toISOString(), amountAgorot: 21000 },
    ]);
    expect(buyerPayment(f.parcel())).toEqual({ status: "paid", amount: 21000 });
    expect(tracking(user(driver))).toEqual(tracking());
  });

  it("uses the outstanding balance until the last installment, then shows the full total", () => {
    const { f, tracking, parcelId, deliver, token } = delivery();
    deliver(10000);
    expect(buyerPayment(f.parcel())).toEqual({ status: "part_paid", amount: 10000, total: 21000 });
    expect(tracking().slice(-3)).toMatchObject([
      { type: "delivered" }, { type: "part_paid", amountAgorot: 10000 },
      { type: "payment_due", amountAgorot: 11000, at: null },
    ]);
    for (const amountAgorot of [4000, 7000]) {
      f.now.setTime(+f.now + 60_000);
      f.run(finance, { type: "recordPayment", parcelId, receipt: { ...receipt, amountAgorot,
        number: "PRIVATE-" + amountAgorot, method: "electronic" } });
      const own = tracking(user(driver));
      expect(trackFor(scopeState(f.s, user(driver), f.now), user(driver), parcelId)).toEqual(own);
      const buyerState = scopeState(f.s, { kind: "buyer", token }, f.now);
      expect(buyerState.parcels[0].money).toBe(amountAgorot === 4000 ? "to_collect" : "closed");
      expect(balanceOf(parcelFor(f.s, user(driver), parcelId)!).balanceAgorot).toBe(amountAgorot === 4000 ? 7000 : 0);
      const visible = own.filter(e => "amountAgorot" in e);
      expect(visible).toMatchObject([{ type: "part_paid", amountAgorot: 10000 }]);
    }
    expect(tracking().slice(-3)).toMatchObject([
      { type: "part_paid", amountAgorot: 10000 }, { type: "part_paid", amountAgorot: 4000 },
      { type: "paid", amountAgorot: 21000, at: f.now.toISOString() },
    ]);
    expect(buyerView(f.s, token)?.track).toEqual(tracking());
    expect(tracking(user(finance))).toEqual(tracking());
    expect(tracking(user(shop))).toEqual(tracking());
    for (const event of tracking().slice(-3)) expect(Object.keys(event).sort()).toEqual(["amountAgorot", "at", "id", "type"]);
    expect(JSON.stringify(tracking())).not.toMatch(/PRIVATE|Private reason|C-01|electronic|u-driver|u-finance/);
  });

  it("puts prepayment immediately after submission and keeps the shop payout separate", () => {
    const f = fixture();
    const id = f.out({ ...draft, payment: "prepaid", itemAgorot: 0 });
    f.run(driver, { type: "completeDelivery", parcelId: id, ...proof,
      receipt: { ...receipt, number: "PP", amountAgorot: draft.feeAgorot } });
    const steps = buyerView(f.s, f.parcel().buyerToken)!.track;
    expect(steps.map(e => e.type)).toEqual(["submitted", "paid_to_shop", "confirmed", "picked_up", "out_for_delivery", "delivered", "paid"]);
    expect(steps[1].at).toBe(steps[0].at);
    expect(steps.at(-1)).toMatchObject({ type: "paid", amountAgorot: 2000 });
    const history = trackFor(fixture(true).s, user(shop), "ABU-1001");
    expect(history.filter(e => "amountAgorot" in e)).toMatchObject([{ type: "paid", amountAgorot: 17000 }]);
    expect(history.at(-1)?.type).toBe("paid");
  });

  it("shows refunds individually without recreating a debt or disclosing them to drivers", () => {
    const { f, tracking, parcelId, deliver, token } = delivery();
    deliver(21000);
    const original = tracking(user(driver));
    for (const amountAgorot of [2500, 18500]) {
      f.now.setTime(+f.now + 60_000);
      f.run(finance, { type: "issueRefund", parcelId, number: "REF-" + amountAgorot,
        amountAgorot, method: "cash", reason: "Private refund note" });
      expect(tracking(user(driver))).toEqual(original);
      expect(tracking().at(-1)).toMatchObject({ type: "refunded", amountAgorot, at: f.now.toISOString() });
      expect(tracking(user(finance))).toEqual(tracking());
      expect(buyerView(f.s, token)?.track).toEqual(tracking());
      expect(JSON.stringify(tracking())).not.toMatch(/REF-|Private refund note|cash/);
    }
    expect(buyerPayment(f.parcel())).toEqual({ status: "refunded", amount: 21000 });
  });

  it("keeps the partial receipt and drops the forecast when the balance is waived", () => {
    const { f, tracking, parcelId, deliver } = delivery();
    deliver(10000);
    f.run(finance, { type: "waiveBalance", parcelId, reason: "Waived by office" });
    expect(tracking().at(-1)).toMatchObject({ type: "part_paid", amountAgorot: 10000 });
    expect(tracking(user(driver))).toEqual(tracking());
    expect(buyerPayment(f.parcel())).toEqual({ status: "waived", amount: 11000 });
  });

  it.each<[ParcelStatus, boolean]>([
    ["submitted", true], ["confirmed", true], ["picked_up", true], ["out_for_delivery", true],
    ["attempt_failed", true], ["delivered", true], ["cancelled", false], ["returning", false], ["returned", false],
  ])("only forecasts collectable balances for %s", (status, forecast) => {
    const { f, parcelId, buyer } = delivery();
    const view = { ...f.s, parcels: [{ ...f.parcel(), status }] };
    expect(trackFor(view, buyer, parcelId).some(e => e.type === "payment_due")).toBe(forecast);
  });

  it("excludes another driver, another shop and a buyer with a different link", () => {
    const f = fixture(true);
    const id = "ABU-1013";
    expect(trackFor(f.s, user(driver), id).at(-1)).toMatchObject({ type: "payment_due", amountAgorot: 5000 });
    expect(trackFor(f.s, user(other), id)).toEqual([]);
    expect(trackFor(f.s, user("u-shop-phones"), id)).toEqual([]);
    expect(trackFor(f.s, { kind: "buyer", token: f.parcel("ABU-1020").buyerToken }, id)).toEqual([]);
  });
});
