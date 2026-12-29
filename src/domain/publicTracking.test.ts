import { describe, expect, it } from "vitest";
import { pickupCancellation } from "./dispatch";
import { create, dispatch, draft, driver, fixture, other, proof, receipt, shop, window } from "./fixtures";
import { buyerView, execute, type ParcelEventType, type ParcelStatus } from "./index";
import { driverReachable, publicTracking } from "./publicTracking";
import { showTrackingNumber } from "./trackingNumber";

const town = draft.buyer.locality;
const trip: ParcelStatus[] = ["submitted", "confirmed", "picked_up", "out_for_delivery", "delivered"];

function delivery() {
  const f = fixture();
  f.out();
  const number = f.parcel().trackingNumber;
  return { f, number, view: () => publicTracking(f.s, number)! };
}

describe("what anyone with the number can see", () => {
  it("shows the status, the time, the shop, the town and the place, and nothing else", () => {
    const { f, view } = delivery();
    const at = f.now.toISOString();
    expect(view()).toEqual({
      number: f.parcel().trackingNumber, status: "out_for_delivery", onHold: false, window: { ...window, from: "12:00", to: "15:00" },
      shopName: f.s.shops.find(s => s.id === "shop-shoes")!.name, town,
      where: "driver", contact: true, supportPhone: "0599000000",
      steps: [
        { status: "submitted", at }, { status: "confirmed", at }, { status: "picked_up", at },
        { status: "out_for_delivery", at }, { status: "delivered", at: null },
      ],
    });
  });

  it("never names the recipient, the driver, the goods or the money, on any sample parcel", () => {
    const seed = fixture(true).s;
    // Shops used to say what is inside, and older parcels still do.
    const s = { ...seed, parcels: seed.parcels.map(p => ({ ...p, contents: "Blue vase" })) };
    const people = s.users.flatMap(u => [u.id, u.name.en, u.name.ar]);
    for (const p of s.parcels) {
      const view = publicTracking(s, p.trackingNumber)!;
      const text = JSON.stringify(view);
      // The two names it may show. One sample town contains a driver's name.
      const rest = [view.shopName, view.town].reduce((left, name) => left.replaceAll(JSON.stringify(name), ""), text);
      for (const secret of [p.id, p.buyerToken, p.buyer.name, p.buyer.phone, p.buyer.landmark, p.contents, p.invoiceNumber,
        p.submitKey, p.returnedTo?.name, p.hold?.note, p.returnRequest?.reason, ...people]) {
        if (secret) expect(rest, p.id).not.toContain(secret);
      }
      expect(text, p.id).not.toMatch(/agorot|payment|paid|refund|driver_update|minutesLate|"by"|note|lat"|lng"|u-/i);
      // The shop's own town stays out too. Its address may be somebody's home.
      const from = s.shops.find(shop => shop.id === p.shopId)!.address;
      if (from.en !== p.buyer.locality.en) expect(rest, p.id).not.toContain(from.en);
      // The page reads top to bottom: each step once, in order, up to where the parcel is now.
      const done = view.steps.filter(step => step.at);
      expect(done.at(-1)?.status, p.id).toBe(p.status);
      expect(done.map(step => step.at), p.id).toEqual(done.map(step => step.at).sort());
      expect(new Set(view.steps.map(step => step.status)).size, p.id).toBe(view.steps.length);
      for (const step of view.steps) expect(Object.keys(step), p.id).toEqual(["status", "at"]);
    }
  });

  it("keeps out money and quick driver messages that the private page shows", () => {
    const { f, view } = delivery();
    f.run(driver, { type: "sendDriverUpdate", parcelIds: ["ABU-1"], update: { kind: "checkpoint" } });
    f.run(driver, { type: "completeDelivery", parcelId: "ABU-1", receipt, ...proof });
    const own = buyerView(f.s, f.parcel().buyerToken)!.track.map(e => e.type);
    expect(own).toContain("driver_update");
    expect(own).toContain("paid");
    expect(view().steps.map(step => step.status)).toEqual(trip);
    expect(view()).toMatchObject({ where: "buyer", contact: false });
  });

  it("says when a parcel was cancelled or went back, and closes contact", () => {
    const cancelled = fixture();
    cancelled.run(shop, create);
    cancelled.run(shop, { type: "cancelParcel", parcelId: "ABU-1", reason: "Private reason" });
    const gone = publicTracking(cancelled.s, cancelled.parcel().trackingNumber)!;
    expect(gone).toMatchObject({ status: "cancelled", where: "shop", contact: false });
    expect(gone.steps.map(step => step.status)).toEqual(["submitted", "cancelled"]);
    const { f, view } = delivery();
    f.run(driver, { type: "reportFailure", parcelId: "ABU-1", reason: "buyer_refused", owner: "dispatch", note: "Private note" });
    f.run(dispatch, { type: "startReturn", parcelId: "ABU-1", reason: "Private reason" });
    expect(view()).toMatchObject({ status: "returning", contact: false });
    f.run(driver, { type: "handBackReturn", parcelId: "ABU-1", receivedBy: "Seller" });
    expect(view()).toMatchObject({ status: "returned", where: "shop", contact: false });
    expect(JSON.stringify([gone, view()])).not.toMatch(/Private|Seller/);
  });

  it("opens from a messy number and from nothing else", () => {
    const { f, number, view } = delivery();
    const { id, buyerToken, submitKey } = f.parcel();
    expect(publicTracking(f.s, " " + showTrackingNumber(number).replaceAll(" ", " - "))).toEqual(view());
    const next = String(Number(number) + 1);
    for (const wrong of ["", next, number.slice(1), number + "0", id, buyerToken, submitKey]) {
      expect(publicTracking(f.s, wrong), wrong).toBeNull();
    }
  });

  it("cannot be used as the private link", () => {
    const { f, number } = delivery();
    for (const token of [number, showTrackingNumber(number)]) {
      expect(buyerView(f.s, token)).toBeNull();
      for (const command of [{ type: "buyerConfirm" }, { type: "buyerRefuse", reason: "No" }] as const) {
        expect(execute(f.s, { kind: "buyer", token }, command, f.env)).toMatchObject({ ok: false });
      }
    }
  });
});

describe("the steps", () => {
  /** The steps for a parcel with this history: one event an hour, from 08:00. */
  function steps(status: ParcelStatus, history: ParcelEventType[]) {
    const { f, number } = delivery();
    const p = { ...f.parcel(), status, history: history.map((type, hour) => ({ id: "e" + hour, type, by: driver,
      track: "parcel" as const, at: new Date(Date.UTC(2026, 11, 25, 8 + hour)).toISOString() })) };
    return publicTracking({ ...f.s, parcels: [p] }, number)!.steps
      .map(step => step.status + (step.at ? " " + new Date(step.at).getUTCHours() : ""));
  }
  const out: ParcelEventType[] = ["submitted", "confirmed", "picked_up", "out_for_delivery"];
  const failed: ParcelEventType[] = [...out, "attempt_failed"];

  it("wait for a driver, then follow the one trip to the door", () => {
    expect(steps("submitted", ["submitted"])).toEqual(["submitted 8", "confirmed", "picked_up", "out_for_delivery", "delivered"]);
    expect(steps("confirmed", ["submitted", "edited", "confirmed", "assigned"]))
      .toEqual(["submitted 8", "confirmed 10", "picked_up", "out_for_delivery", "delivered"]);
    expect(steps("delivered", [...out, "driver_update", "delivered", "payment_collected"]))
      .toEqual(["submitted 8", "confirmed 9", "picked_up 10", "out_for_delivery 11", "delivered 13"]);
  });

  it("go back to waiting when a driver cancels, and show only the driver who came", () => {
    expect(steps("submitted", ["submitted", "confirmed"]))
      .toEqual(["submitted 8", "confirmed", "picked_up", "out_for_delivery", "delivered"]);
    expect(steps("confirmed", ["submitted", "confirmed", "confirmed"]))
      .toEqual(["submitted 8", "confirmed 10", "picked_up", "out_for_delivery", "delivered"]);
  });

  it("removes a cancelled pickup and contact until the next driver accepts", () => {
    const f = fixture();
    f.run(shop, create);
    const { id, trackingNumber } = f.parcel();
    const view = () => publicTracking(f.s, trackingNumber)!;
    const waiting = view();
    const assign = (userId: string) => f.run(dispatch, { type: "assignParcels", parcelIds: [id], assignee: { kind: "driver", userId } });
    assign(driver);
    expect(view().contact).toBe(true);
    f.run(driver, pickupCancellation(f.parcel(id)));
    expect(view()).toEqual(waiting);
    expect(view().contact).toBe(false);
    f.now.setTime(+f.now + 60_000);
    assign(other);
    expect(view().contact).toBe(true);
    expect(view().steps.filter(step => step.status === "confirmed")).toEqual([{ status: "confirmed", at: f.now.toISOString() }]);
    f.run(other, pickupCancellation(f.parcel(id)));
    f.run(shop, { type: "cancelParcel", parcelId: id, reason: "No longer needed" });
    expect(view().steps.map(step => step.status)).toEqual(["submitted", "cancelled"]);
  });

  it("show a problem without promising what comes after it", () => {
    expect(steps("attempt_failed", failed))
      .toEqual(["submitted 8", "confirmed 9", "picked_up 10", "out_for_delivery 11", "attempt_failed 12"]);
    expect(steps("picked_up", [...failed, "retry_scheduled"]))
      .toEqual(["submitted 8", "confirmed 9", "picked_up 10", "out_for_delivery", "delivered"]);
    expect(steps("out_for_delivery", [...failed, "retry_scheduled", "out_for_delivery"]))
      .toEqual(["submitted 8", "confirmed 9", "picked_up 10", "attempt_failed 12", "out_for_delivery 14", "delivered"]);
  });

  it("end at the shop for a return", () => {
    const back: ParcelEventType[] = [...failed, "return_started"];
    const so = ["submitted 8", "confirmed 9", "picked_up 10", "out_for_delivery 11", "attempt_failed 12", "returning 13"];
    expect(steps("returning", back)).toEqual([...so, "returned"]);
    expect(steps("returned", [...back, "returned"])).toEqual([...so, "returned 14"]);
  });
});

describe("when the driver can be contacted", () => {
  it.each<[ParcelStatus, boolean]>([
    ["submitted", false], ["confirmed", true], ["picked_up", true], ["out_for_delivery", true],
    ["attempt_failed", false], ["delivered", false], ["returning", false], ["returned", false], ["cancelled", false],
  ])("%s", (status, expected) => {
    const { f, number } = delivery();
    const p = { ...f.parcel(), status };
    expect(driverReachable(p)).toBe(expected);
    expect(publicTracking({ ...f.s, parcels: [p] }, number)?.contact).toBe(expected);
    for (const assignee of [null, { kind: "carrier" as const }]) {
      expect(driverReachable({ ...p, assignee })).toBe(false);
      expect(publicTracking({ ...f.s, parcels: [{ ...p, assignee }] }, number)?.contact).toBe(false);
    }
  });

  it("needs a way to send the recipient a code", () => {
    const { f, number } = delivery();
    const contactable = (buyer: object) =>
      publicTracking({ ...f.s, parcels: [{ ...f.parcel(), buyer: { ...f.parcel().buyer, ...buyer } }] }, number)?.contact;
    expect(contactable({ phone: "" })).toBe(false);
    expect(contactable({ phone: "", whatsapp: "+970569000134" })).toBe(true);
    expect(contactable({ phone: "", email: "safa@example.test" })).toBe(true);
  });
});
