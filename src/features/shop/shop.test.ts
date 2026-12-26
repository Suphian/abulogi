import { describe, expect, it } from "vitest";
import {
  createSeedState, parcelFor, parcelsFor, payoutLineFor, payoutsFor, type Actor, type Parcel,
} from "@/domain";
import { amountFor, fieldsFor, parseMapPin, toDraft, westernDigits } from "./draft";
import { active, bucket, groups, parcelAmounts, payoutBreakdown, pendingAmount, pickupAvailable } from "./presentation";
import { shipmentPath } from "./shop";

let next = 0;
const state = createSeedState({ now: () => new Date("2026-12-25T08:00:00Z"), newId: () => String(++next) });
const actor: Actor = { kind: "user", userId: "u-shop-shoes" };
const parcels = parcelsFor(state, actor);
const submitted = parcels.find(p => p.status === "submitted")!;

describe("map pin", () => {
  it.each([
    " 31.5, 35.1 ", "٣١٫٥، ٣٥٫١", "https://maps.google.com/?q=31.5%2C35.1",
    "https://www.google.ps/maps/search/?api=1&query=31.5%2C%2035.1",
    "https://www.google.com/maps/place/31.5,35.1/@32,36,15z",
    "https://google.com/maps/@31.5,35.1,14z",
    "https://www.google.com/maps/place/Town/@32,36,14z/data=!4m2!3d31.5!4d35.1!16s",
    "https://www.google.com/maps/dir/?api=1&destination=31.5,35.1",
    "https://maps.google.com/maps?ll=31.5,35.1",
  ])("extracts the destination from %s", value => {
    expect(parseMapPin(value)).toEqual({ lat: 31.5, lng: 35.1 });
  });

  it.each([
    "", "a31,35", "90.01,0", "-91,0", "1,-180.1", "1,", "0x2,0", "NaN,1",
    "https://maps.app.goo.gl/example", "https://example.com/maps/@31,35,14z",
    "https://google.com.example/maps?q=31,35", "https://www.google.com/maps/search/%ZZ",
    "https://maps.google.com/?q=No+coordinates", "https://www.google.com/maps/@31,200,13z",
  ])("rejects a missing or unsafe coordinate pair in %s", value => {
    expect(parseMapPin(value)).toBeNull();
  });

  it("includes valid boundaries, zero and negative coordinates", () => {
    expect(parseMapPin("-90,180")).toEqual({ lat: -90, lng: 180 });
    expect(parseMapPin("0,0")).toEqual({ lat: 0, lng: 0 });
  });
});

describe("form data", () => {
  it("normalizes both Arabic digit sets while typing", () => {
    expect(westernDigits("طلب ١۵۰٫٢٥")).toBe("طلب 150.25");
  });

  it("round trips the saved locality, pin and exact agorot", () => {
    const area = state.areas.find(item => item.id === submitted.buyer.areaId);
    const fields = fieldsFor({ ...submitted, amountDueAgorot: 15009 });
    expect(fields.amountDueAgorot).toBe("150.09");
    expect(toDraft(fields, area)).toMatchObject({ buyer: submitted.buyer, amountDueAgorot: 15009 });
    expect(toDraft(fields, state.areas.find(item => item !== area)).buyer.locality.en).toBe("");
  });

  it("uses the selected payment method, including a switch back from prepaid", () => {
    const fields = { ...fieldsFor(), amountDueAgorot: "١٥٠٫٢٥" };
    expect(amountFor(fields)).toBe(15025);
    expect(amountFor({ ...fields, payment: "prepaid" })).toBe(0);
    expect(amountFor({ ...fields, amountDueAgorot: "4.555" })).toBeNull();
  });

  it("encodes a reference as one path segment", () => {
    expect(shipmentPath("A/2 ?")).toBe("/shop/shipments/A%2F2%20%3F");
  });
});

describe("parcel lists", () => {
  it("groups each visible parcel once and keeps closed parcels off home", () => {
    for (const p of parcels) {
      expect(groups.all.filter(key => key === bucket(p))).toHaveLength(1);
      expect(active.some(key => key === bucket(p))).toBe(!["delivered", "returned", "cancelled"].includes(p.status));
    }
    expect(parcelFor(state, actor, "ABU-1002")).toBeNull();
  });

  it("shows a refusal, hold or return ahead of ordinary waiting and movement", () => {
    const returning = parcels.find(p => p.status === "returning")!;
    const refused: Parcel = { ...submitted, buyerReply: { state: "refused", at: submitted.createdAt, reason: "Test" } };
    expect(bucket(refused)).toBe("refused");
    expect(bucket({ ...refused, status: "cancelled" })).toBe("cancelled");
    expect(bucket(parcels.find(p => p.hold)!)).toBe("problems");
    expect(bucket({ ...returning, status: "picked_up" })).toBe("returnAsked");
    expect(bucket(returning)).toBe("returning");
    expect(bucket({ ...returning, status: "returned" })).toBe("returned");
    expect(bucket(parcels.find(p => p.status === "picked_up" && p.holder.kind === "hub")!)).toBe("hub");
  });

  it("only selects parcels still available for pickup", () => {
    expect(pickupAvailable(submitted)).toBe(false);
    expect(pickupAvailable({ ...submitted, pickupRequested: false })).toBe(true);
    expect(pickupAvailable({ ...submitted, pickupRequested: false, status: "picked_up" })).toBe(false);
  });
});

describe("merchant money", () => {
  it("shows the expected proceeds, actual part payment, refund, and fee-only parcels", () => {
    expect(parcelAmounts(submitted).net).toBe(submitted.amountDueAgorot - submitted.feeAgorot);
    const part = parcels.find(p => p.money === "part_paid")!;
    expect(parcelAmounts(part).net).toBe(10000 - part.feeAgorot);
    const prepaid = parcels.find(p => p.payment === "prepaid")!;
    expect(parcelAmounts(prepaid).net).toBe(-prepaid.feeAgorot);
    expect(parcelAmounts({ ...submitted, status: "cancelled" })).toMatchObject({ fee: 0, net: 0 });
    expect(parcelAmounts({ ...submitted, status: "returned", returnFeeAgorot: 500 }).net).toBe(-500);
  });

  it("separates gross collection and individual refunds without deducting them twice", () => {
    const refunded = parcels.find(p => p.entries.some(entry => entry.kind === "refund"))!;
    const line = payoutLineFor(refunded);
    const breakdown = payoutBreakdown([line], parcels);
    expect(breakdown.collected).toBe(16000);
    expect(breakdown.refunds).toHaveLength(1);
    expect(breakdown.refunds[0].entry.amountAgorot).toBe(2000);
    expect(parcelAmounts(refunded).net).toBe(line.netAgorot);
  });

  it("keeps a later refund out of an already paid batch", () => {
    const phones = { kind: "user", userId: "u-shop-phones" } as const;
    const paid = payoutsFor(state, phones).find(batch => batch.status === "paid")!;
    const list = parcelsFor(state, phones);
    expect(payoutBreakdown(paid.lines, list)).toEqual({ collected: 9500, refunds: [] });
    const parcel = list.find(p => p.id === paid.lines[0].parcelId)!;
    const line = payoutLineFor(parcel);
    expect(line.netAgorot).toBe(-1500);
    expect(payoutBreakdown([line], list).collected).toBe(0);
    expect(pendingAmount(parcel)).toBe(-1500);
  });

  it("keeps money in transit visible when a refund is ready before the payment", () => {
    const parcel = parcels.find(p => p.entries.some(entry => entry.kind === "refund"))!;
    const entries = parcel.entries.map(entry => entry.kind === "payment" ? { ...entry, stage: "held" as const } : entry);
    expect(pendingAmount({ ...parcel, entries })).toBe(16000 - 2000 - parcel.feeAgorot);
  });
});
