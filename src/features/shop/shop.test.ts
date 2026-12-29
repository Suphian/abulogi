import { describe, expect, it } from "vitest";
import {
  createSeedState, execute, isEditable, parcelFor, parcelsFor, payoutLineFor, payoutsFor, type Actor, type Env, type Parcel,
} from "@/domain";
import { contactOf } from "@/domain/customers";
import { previewOrders } from "@/domain/orders";
import { orders } from "./bulk/parse";
import { batch, headers } from "./bulk/strings";
import { amountFor, buyerFields, fieldsFor, parseMapPin, toDraft, westernDigits } from "./draft";
import { pickupQrPath } from "./pickupQr";
import {
  bucket, filterHref, filters, parcelAmounts, payoutBreakdown, pendingAmount,
  shipmentFilter, shipmentQuery, shipmentSections,
} from "./presentation";
import { shipmentPath } from "./shop";

let next = 0;
const env: Env = { now: () => new Date("2026-12-25T08:00:00Z"), newId: () => String(++next) };
const state = createSeedState(env);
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
  it("imports exact item and fee amounts, keeping a prepaid invoice out of the door total", () => {
    const columns = Object.values(headers).map(h => h.ar);
    const cells = ["تجريبي", "0599000011", "الخليل", "الخليل", "المدرسة", "صغير", "٠٫٩"];
    const rows = orders([
      { line: 1, fields: columns },
      { line: 2, fields: ["NEW-1", ...cells, "عند الاستلام", "٢٠٠٫١٠", "٢٠٫٢٥"] },
      { line: 3, fields: ["NEW-2", ...cells, "مدفوع", "٢٠٠٫١٠", "٢٠٫٢٥"] },
      { line: 4, fields: ["NEW-3", ...cells, "مدفوع", "90", "1.234"] },
    ], state.areas);
    expect(rows.map(r => r.problem)).toEqual([null, null, null]);
    expect(rows[0].draft).toMatchObject({ itemAgorot: 20010, feeAgorot: 2025 });
    expect(rows[1].draft).toMatchObject({ itemAgorot: 0, prepaidAgorot: 20010, feeAgorot: 2025 });
    expect(previewOrders(state, actor, rows.map(r => r.draft), env.now())).toEqual([
      null, null, { code: "bad_amount", field: "feeAgorot" },
    ]);
  });

  it.each([
    [["Amount"], ["90"]],
    [["Item price", "Pickup time"], ["90", "2026-12-26 11:00"]],
    [["Item price", "Delivery fee", "Pickup time"], ["90", "  ", "2026-12-26 11:00"]],
  ])("flags missing delivery fees with columns %j", (extra, values) => {
    const columns = Object.values(headers).slice(0, 9).map(h => h.en);
    const cells = ["NEW-4", "Sample", "0599000011", "Hebron", "Hebron", "School", "Small", "0.9", "prepaid"];
    const [row] = orders([{ line: 1, fields: [...columns, ...extra] }, { line: 2, fields: [...cells, ...values] }], state.areas);
    expect(row.problem).toEqual(batch.needsFee);
    expect(row.draft.feeAgorot).toBeNaN();
    expect(row.draft.pickupAt).toBe(extra.includes("Pickup time") ? "2026-12-26 11:00" : undefined);
    expect(previewOrders(state, actor, [row.draft], env.now())).toEqual([{ code: "bad_amount", field: "feeAgorot" }]);
  });

  it("leaves the saved pickup untouched and preserves its exact time when another field changes", () => {
    const pickup = { id: "gate", landmark: "", name: { en: "Gate", ar: "البوابة" }, at: { lat: 31.55, lng: 35.1 } };
    const pickupAt = "2026-12-26T19:15:37.500Z";
    const original = { ...submitted, pickup, pickupAt, weightGrams: 4000 };
    const fields = fieldsFor(original);
    expect(fields).toMatchObject({ pickup: "", pickupAt: "2026-12-26T21:15", pickupMode: "scheduled", weight: "4" });
    const draft = toDraft({ ...fields, itemAgorot: "250" }, undefined, original);
    expect(draft.pickup).toBeUndefined();
    expect(draft).toMatchObject({ pickupAt, itemAgorot: 25000, weightGrams: 4000 });
    expect(toDraft({ ...fields, pickupAt: "2026-12-27T11:30", weight: "٣" }, undefined, original))
      .toMatchObject({ pickupAt: "2026-12-27T09:30:00.000Z", weightGrams: 3000 });
  });

  it("normalizes both Arabic digit sets while typing", () => {
    expect(westernDigits("طلب ١۵۰٫٢٥")).toBe("طلب 150.25");
  });

  it("lets the buyer finish a town-only address and preserves the choice through a contact edit", () => {
    const area = state.areas.find(item => item.id === submitted.buyer.areaId)!;
    const fields = { ...fieldsFor(submitted), mapPin: "", landmark: "" };
    const { buyer } = toDraft(fields, area);
    expect(buyer.general).toBe(true);
    expect(buyer.mapPin).toBeUndefined();
    const updated = { ...submitted, buyer: { ...buyer, landmark: "Blue door" } };
    const typed = { ...fieldsFor(updated), name: "Sample Buyer" };
    expect(toDraft(typed, area, updated).buyer.general).toBe(true);
    expect(toDraft({ ...typed, mapPin: "31.539, 35.049" }, area, updated).buyer.general).toBeUndefined();
  });

  it("round trips the saved locality, pin and exact agorot", () => {
    const area = state.areas.find(item => item.id === submitted.buyer.areaId);
    const fields = fieldsFor({ ...submitted, amountDueAgorot: 15009 });
    expect(fields.itemAgorot).toBe("130.09");
    expect(toDraft(fields, area)).toMatchObject({ buyer: submitted.buyer, itemAgorot: 13009, feeAgorot: 2000 });
    expect(toDraft(fields, state.areas.find(item => item !== area)).buyer.locality.en).toBe("");
  });

  it("round trips every way to reach the buyer, and shows one number under one code once", () => {
    const { phone, ...buyer } = submitted.buyer;
    const contact = (saved: object) => {
      const fields = fieldsFor({ ...submitted, buyer: { ...buyer, ...saved } });
      const again = toDraft(fields).buyer;
      return [fields.phone, fields.whatsapp, fields.email, again.phone, again.whatsapp, again.email];
    };
    expect(contact({ phone })).toEqual([phone, "", "", phone, undefined, undefined]);
    expect(contact({ phone, whatsapp: "+972520000001" })).toEqual([phone, "+972520000001", "", phone, "+972520000001", undefined]);
    expect(contact({ email: "a@example.test" })).toEqual(["", "", "a@example.test", undefined, undefined, "a@example.test"]);
    const other = "+972" + phone!.slice(1);
    expect(contact({ phone, whatsapp: other })).toEqual([other, "", "", other, undefined, undefined]);
  });

  it("fills in everything a saved customer has and clears what they lack", () => {
    const area = state.areas.find(item => item.id === submitted.buyer.areaId);
    const filled = { ...fieldsFor(submitted), ...buyerFields(contactOf(submitted.buyer)) };
    expect(toDraft(filled, area).buyer).toEqual(submitted.buyer);
    expect(buyerFields({ name: "Safa", email: "safa@example.test" })).toEqual({
      name: "Safa", phone: "", whatsapp: "", email: "safa@example.test", areaId: "", locality: "", landmark: "", mapPin: "",
    });
  });

  it("leaves the place blank when a saved customer's town is no longer served", () => {
    const { buyer } = submitted;
    const none = { areaId: "", locality: "", landmark: "", mapPin: "" };
    expect(buyerFields(buyer, state.areas)).toEqual(buyerFields(buyer));
    const closed = state.areas.map(area => ({ ...area, active: area.id !== buyer.areaId }));
    expect(buyerFields(buyer, closed)).toEqual({ ...buyerFields(buyer), ...none });
    const renamed = { ...buyer, locality: { en: "Old town", ar: "بلدة قديمة" } };
    expect(buyerFields(renamed, state.areas)).toEqual({ ...buyerFields(buyer), ...none });
    expect(buyerFields({ name: "Safa", landmark: "Bakery" }, state.areas).landmark).toBe("Bakery");
  });

  it("reads the weight as whole grams in either digit set and never guesses one", () => {
    const area = state.areas[0];
    expect(fieldsFor({ ...submitted, weightGrams: 1125 }).weight).toBe("1.125");
    expect(fieldsFor({ ...submitted, weightGrams: undefined }).weight).toBe("");
    const grams = (weight: string) => toDraft({ ...fieldsFor(), weight }, area).weightGrams;
    expect(["1.5", "٢٫٥", "", "heavy"].map(grams)).toEqual([1500, 2500, 0, 0]);
  });

  it("copies nothing about what is inside from an older parcel", () => {
    const fields = fieldsFor({ ...submitted, contents: "Blue lamp" });
    expect(JSON.stringify([fields, toDraft(fields)])).not.toContain("Blue lamp");
  });

  it("uses the selected payment method, including a switch back from prepaid", () => {
    const fields = { ...fieldsFor(), itemAgorot: "١٥٠٫٢٥" };
    expect(amountFor(fields)).toBe(15025);
    expect(amountFor({ ...fields, payment: "prepaid" })).toBe(0);
    expect(amountFor({ ...fields, itemAgorot: "4.555" })).toBeNull();
  });

  it("leaves the invoice number to AbuLogi until the merchant types one", () => {
    function created(invoiceNumber: string) {
      const area = state.areas.find(item => item.id === submitted.buyer.areaId);
      const draft = toDraft({ ...fieldsFor(submitted), invoiceNumber }, area);
      const result = execute(state, actor, { type: "createParcel", submitKey: "form", draft }, env);
      return result.ok && result.value.parcels.at(-1)?.invoiceNumber;
    }
    expect(created(fieldsFor().invoiceNumber)).toBe("INV-238");
    // A draft saved before AbuLogi numbered parcels.
    expect(created("")).toBe("INV-238");
    expect(created("SHOP-7")).toBe("SHOP-7");
  });

  it("encodes a reference as one path segment", () => {
    expect(shipmentPath("A/2 ?")).toBe("/shop/shipments/A%2F2%20%3F");
  });
});

describe("parcel lists", () => {
  it.each([
    ["/shop", null, "all"],
    ["/shop/shipments", null, "all"],
    ["/shop/returns", null, "returns"],
    ["/shop", "problem", "problem"],
    ["/shop/shipments", "returned", "returned"],
    ["/shop/shipments", "unknown", "all"],
  ])("keeps the existing filter for %s with %s", (path, value, expected) => {
    expect(shipmentFilter(path, value)).toBe(expected);
  });

  it.each(filters)("retains %s and the search across a reload", filter => {
    const url = new URL(filterHref(filter, "فاتورة #2"), "https://example.test");
    expect(shipmentFilter(url.pathname, url.searchParams.get("filter"))).toBe(filter);
    expect(url.searchParams.get("q")).toBe("فاتورة #2");
  });

  it.each([...filters, "returned"] as const)("returns from a shipment to the %s list with the same search", filter => {
    const query = "فاتورة #2 & 3";
    const url = new URL(shipmentPath(submitted.id) + shipmentQuery(filter, query), "https://example.test");
    const back = shipmentFilter(url.pathname, url.searchParams.get("filter"));
    expect(filterHref(back, url.searchParams.get("q") ?? "")).toBe(filterHref(filter, query));
  });

  it("keeps unfiltered shipment links clean and gives returns their own list URL", () => {
    expect(shipmentQuery("all", "")).toBe("");
    expect(shipmentQuery("returns", "")).toBe("?filter=returns");
    expect(filterHref("returns", "ABU-1001")).toBe("/shop/returns?q=ABU-1001");
  });

  it("shows each parcel once, starting with problems and folding completed work", () => {
    const all = shipmentSections(parcels, "all", "", null);
    expect(all[0]).toMatchObject({ key: "problems", startsClosed: false });
    expect(all.flatMap(section => section.items.map(p => p.id)).sort()).toEqual(parcels.map(p => p.id).sort());
    expect(all.find(section => section.key === "delivered")?.startsClosed).toBe(true);
    expect(parcelFor(state, actor, "ABU-1002")).toBeNull();
  });

  it("puts unanswered trips first in Waiting and Needs attention, and separates each trip stage", () => {
    const boards = new Map([[submitted.id, { state: "no_takers" as const, since: submitted.createdAt, drivers: 1 }]]);
    for (const filter of ["waiting", "problem", "all"] as const) {
      const sections = shipmentSections(parcels, filter, "", null, boards);
      expect(sections[0]).toMatchObject({ key: "noTakers", items: [submitted] });
    }
    expect(bucket(submitted)).toBe("finding");
    expect(bucket({ ...submitted, status: "confirmed" })).toBe("pickup");
    expect(bucket({ ...submitted, status: "picked_up" })).toBe("collectedAtShop");
    expect(bucket({ ...submitted, status: "out_for_delivery" })).toBe("moving");
  });

  it("keeps a lone shipment, a search result and a selected shipment visible", () => {
    const parcel = parcels.find(p => p.status === "delivered")!;
    expect(shipmentSections([], "all", "", null)).toEqual([]);
    expect(shipmentSections([parcel], "all", "", null)).toMatchObject([{ startsClosed: false }]);
    expect(shipmentSections(parcels, "all", "ABU", null).every(group => !group.startsClosed)).toBe(true);
    expect(shipmentSections(parcels, "all", "", parcel.id).find(g => g.key === "delivered")?.startsClosed).toBe(false);
  });

  it("includes requested, incoming and completed returns together", () => {
    const returning = parcels.find(p => p.status === "returning")!;
    const sample: Parcel[] = [
      submitted, { ...returning, status: "picked_up" }, returning, { ...returning, status: "returned" },
    ];
    expect(shipmentSections(sample, "returns", "", null).map(s => s.key))
      .toEqual(["returnAsked", "returning", "returned"]);
    expect(shipmentSections(sample, "returned", "", null).map(s => s.key)).toEqual(["returned"]);
  });

  it("shows a refusal, hold or return ahead of ordinary waiting and movement", () => {
    const returning = parcels.find(p => p.status === "returning")!;
    const refused: Parcel = { ...submitted, buyerReply: { state: "refused", at: submitted.createdAt, reason: "Test" } };
    expect(bucket(refused)).toBe("refused");
    expect(bucket({ ...refused, status: "cancelled" })).toBe("cancelled");
    expect(bucket({ ...submitted, hold: { reason: "other", at: submitted.createdAt, by: "u-dispatch" } })).toBe("problems");
    expect(bucket({ ...returning, status: "picked_up" })).toBe("returnAsked");
    expect(bucket(returning)).toBe("returning");
    expect(bucket({ ...returning, status: "returned" })).toBe("returned");
  });

  it("keeps the four stages distinct inside the waiting and moving lists", () => {
    const groups = (filter: "waiting" | "moving") =>
      shipmentSections(parcels, filter, "", null).map(group => [group.key, ...new Set(group.items.map(p => p.status))]);
    expect(groups("waiting")).toEqual([["finding", "submitted"], ["pickup", "confirmed"]]);
    expect(groups("moving")).toEqual([["collectedAtShop", "picked_up"], ["moving", "out_for_delivery"]]);
  });

  it("shows one QR code per shipment until the driver collects it", () => {
    const confirmed = parcels.find(p => p.status === "confirmed")!;
    const collected = parcels.find(p => p.status === "picked_up")!;
    const ids = [submitted, confirmed, collected].filter(isEditable).map(p => p.id);
    expect(ids).toEqual([submitted.id, confirmed.id]);
    const path = shipmentPath(submitted.id) + "/label";
    expect(pickupQrPath([submitted.id])).toBe(path);
    expect(pickupQrPath(ids)).toBe(path + "?ids=" + ids.join("%2C"));
  });
});

describe("merchant money", () => {
  it("shows the expected proceeds, actual part payment, refund, and fee-only parcels", () => {
    expect(parcelAmounts(submitted).net).toBe(submitted.amountDueAgorot - submitted.feeAgorot - submitted.serviceFeeAgorot);
    const part = parcels.find(p => p.money === "part_paid")!;
    expect(parcelAmounts(part).net).toBe(9700);
    const prepaid = parcels.find(p => p.payment === "prepaid")!;
    expect(parcelAmounts(prepaid).net).toBe(-prepaid.serviceFeeAgorot);
    expect(parcelAmounts({ ...submitted, status: "cancelled" })).toMatchObject({ fee: 0, net: 0 });
    expect(parcelAmounts({ ...submitted, status: "returned", returnFeeAgorot: 500 }).net).toBe(-500);
  });

  it("separates gross collection and individual refunds without deducting them twice", () => {
    const refunded = parcels.find(p => p.entries.some(entry => entry.kind === "refund"))!;
    const line = payoutLineFor(refunded);
    const breakdown = payoutBreakdown([line], parcels);
    expect(breakdown.collected).toBe(18000);
    expect(breakdown.refunds).toHaveLength(1);
    expect(breakdown.refunds[0].entry.amountAgorot).toBe(2000);
    expect(parcelAmounts(refunded).net).toBe(line.netAgorot);
  });

  it("keeps a later refund out of an already paid batch", () => {
    const phones = { kind: "user", userId: "u-shop-phones" } as const;
    const paid = payoutsFor(state, phones).find(batch => batch.status === "paid")!;
    const list = parcelsFor(state, phones);
    expect(payoutBreakdown(paid.lines, list)).toEqual({ collected: 12000, refunds: [] });
    const parcel = list.find(p => p.id === paid.lines[0].parcelId)!;
    const next = payoutsFor(state, phones).find(batch => batch.status === "approved")!;
    const line = next.lines.find(line => line.parcelId === parcel.id)!;
    expect(line.netAgorot).toBe(-1500);
    expect(payoutBreakdown([line], list).collected).toBe(0);
    expect(pendingAmount(parcel)).toBe(0);
  });

  it("keeps money in transit visible when a refund is ready before the payment", () => {
    const parcel = parcels.find(p => p.entries.some(entry => entry.kind === "refund"))!;
    const entries = parcel.entries.map(entry => entry.kind === "payment" ? { ...entry, stage: "held" as const } : entry);
    expect(pendingAmount({ ...parcel, entries })).toBe(18000 - 2000 - parcel.feeAgorot - parcel.serviceFeeAgorot);
  });
});
