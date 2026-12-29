import { describe, expect, it } from "vitest";
import { pickupCancellation } from "./dispatch";
import { create, dispatch, draft, driver, fixture, freeze, other, proof, receipt, shop, window } from "./fixtures";
import { buyerView, execute, type AppState, type Buyer, type ParcelEventType, type ParcelStatus } from "./index";
import { checkRecipient, driverReachable, publicTracking } from "./publicTracking";
import { showTrackingNumber } from "./trackingNumber";

const minute = 60_000;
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
      where: "driver", contact: { ask: "digits", lockedUntil: null },
      steps: [
        { status: "submitted", at }, { status: "confirmed", at }, { status: "picked_up", at },
        { status: "out_for_delivery", at }, { status: "delivered", at: null },
      ],
    });
  });

  it("never names the recipient, the driver, the goods or the money, on any sample parcel", () => {
    const { s } = fixture(true);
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
    expect(view()).toMatchObject({ where: "buyer", contact: null });
  });

  it("says when a parcel was cancelled or went back, and closes contact", () => {
    const cancelled = fixture();
    cancelled.run(shop, create);
    cancelled.run(shop, { type: "cancelParcel", parcelId: "ABU-1", reason: "Private reason" });
    const gone = publicTracking(cancelled.s, cancelled.parcel().trackingNumber)!;
    expect(gone).toMatchObject({ status: "cancelled", where: "shop", contact: null });
    expect(gone.steps.map(step => step.status)).toEqual(["submitted", "cancelled"]);
    const { f, view } = delivery();
    f.run(driver, { type: "reportFailure", parcelId: "ABU-1", reason: "buyer_refused", owner: "dispatch", note: "Private note" });
    f.run(dispatch, { type: "startReturn", parcelId: "ABU-1", reason: "Private reason" });
    expect(view()).toMatchObject({ status: "returning", contact: null });
    f.run(driver, { type: "handBackReturn", parcelId: "ABU-1", receivedBy: "Seller" });
    expect(view()).toMatchObject({ status: "returned", where: "shop", contact: null });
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
    expect(view().contact?.ask).toBe("digits");
    f.run(driver, pickupCancellation(f.parcel(id)));
    expect(view()).toEqual(waiting);
    expect(checkRecipient(f.s, trackingNumber, "0099", f.now).result.status).toBe("incorrect");
    f.now.setTime(+f.now + minute);
    assign(other);
    expect(view().contact?.ask).toBe("digits");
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
    expect(!!publicTracking({ ...f.s, parcels: [p] }, number)?.contact).toBe(expected);
    for (const assignee of [null, { kind: "carrier" as const }]) {
      expect(driverReachable({ ...p, assignee })).toBe(false);
      expect(publicTracking({ ...f.s, parcels: [{ ...p, assignee }] }, number)?.contact).toBeNull();
    }
  });
});

describe("checking that it is the recipient", () => {
  /** Answers one after another, a second apart, keeping what each one leaves behind. */
  function visitor(buyer: Partial<Record<"phone" | "whatsapp" | "email", string>> = {}) {
    const { f, number } = delivery();
    let state: AppState = { ...f.s, parcels: [{ ...f.parcel(), buyer: { ...f.parcel().buyer, ...buyer } as Buyer }] };
    const now = new Date(f.now);
    const path = "/b/" + f.parcel().buyerToken;
    function answer(text: string, typed = number) {
      now.setSeconds(now.getSeconds() + 1);
      const next = checkRecipient(freeze(state), typed, text, now);
      state = next.state;
      return next.result;
    }
    return { answer, now, number, path, before: f.s, get state() { return state; },
      get ask() { return publicTracking(state, number)?.contact; } };
  }
  const incorrect = { status: "incorrect" };

  it.each(["0099", "٠٠٩٩", "۰۰۹۹", " 00 99 ", "0599000099", "+970 599 000 099"])("opens the private page for %s", text => {
    const v = visitor();
    expect(v.answer(text)).toEqual({ status: "valid", path: v.path });
  });

  it.each(["", "99", "099", "9900", "0098", "Safa", "safa@example.test"])("gives the same short no to %j", text => {
    expect(visitor().answer(text)).toEqual(incorrect);
  });

  it("does not say which part was wrong", () => {
    const v = visitor();
    expect(v.answer("0099", "482739150648")).toEqual(incorrect);
    expect(v.answer("0098")).toEqual(incorrect);
    // A driver who was taken off a moment ago can no longer be reached, even with the right digits.
    const parcels = v.state.parcels.map(p => ({ ...p, assignee: null }));
    const late = { ...v.state, parcels };
    expect(checkRecipient(late, v.number, "0099", v.now)).toEqual({ state: late, result: incorrect });
  });

  it("accepts the phone or the WhatsApp number, and the email only when there is no number", () => {
    const both = visitor({ phone: "0599000099", whatsapp: "0569001234", email: "safa@example.test" });
    expect(both.ask).toMatchObject({ ask: "digits" });
    expect(both.answer("safa@example.test")).toEqual(incorrect);
    expect(both.answer("1234")).toMatchObject({ status: "valid" });
    expect(both.answer("0099")).toMatchObject({ status: "valid" });
    const chat = visitor({ phone: "", whatsapp: "0569001234" });
    expect(chat.ask).toMatchObject({ ask: "digits" });
    expect(chat.answer("1234")).toMatchObject({ status: "valid" });
    const mail = visitor({ phone: "", email: "Safa@Example.test" });
    expect(mail.ask).toMatchObject({ ask: "email" });
    for (const wrong of ["", "0099", "other@example.test", "safa"]) expect(mail.answer(wrong)).toEqual(incorrect);
    expect(mail.answer(" safa@example.TEST ")).toMatchObject({ status: "valid" });
  });

  it("never opens for a parcel without any contact", () => {
    const v = visitor({ phone: "" });
    expect(v.ask).toBeNull();
    for (const text of ["", "0000", " "]) expect(v.answer(text)).toEqual(incorrect);
  });

  it("makes them wait five minutes after five wrong answers, even with the right one", () => {
    const v = visitor();
    for (let i = 0; i < 4; i++) expect(v.answer("0000")).toEqual(incorrect);
    const locked = v.answer("0000");
    const until = new Date(v.now.getTime() + 5 * minute).toISOString();
    expect(locked).toEqual({ status: "locked", until });
    expect(v.ask).toEqual({ ask: "digits", lockedUntil: until });
    // Trying during the wait neither opens it nor makes it longer.
    expect(v.answer("0099")).toEqual({ status: "locked", until });
    expect(v.answer("0000")).toEqual({ status: "locked", until });
    v.now.setTime(Date.parse(until) - 1000);
    expect(v.answer("0099")).toEqual({ status: "valid", path: v.path });
  });

  it("starts a new count after the wait and after a right answer", () => {
    const v = visitor();
    for (let i = 0; i < 5; i++) v.answer("0000");
    v.now.setTime(v.now.getTime() + 5 * minute);
    for (let i = 0; i < 4; i++) expect(v.answer("0000")).toEqual(incorrect);
    expect(v.answer("0099")).toMatchObject({ status: "valid" });
    expect(v.ask).toEqual({ ask: "digits", lockedUntil: null });
    for (let i = 0; i < 4; i++) expect(v.answer("0000")).toEqual(incorrect);
    expect(v.answer("0000")).toMatchObject({ status: "locked" });
  });

  it("counts for the parcel however the number is typed, and leaves everything else alone", () => {
    const v = visitor();
    const spelled = [v.number, showTrackingNumber(v.number), v.number.replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[Number(d)])];
    for (let i = 0; i < 4; i++) v.answer("0000", spelled[i % 3]);
    expect(v.answer("0000", spelled[1])).toMatchObject({ status: "locked" });
    const { recipientChecks, ...rest } = v.state;
    expect(rest).toEqual(v.before);
    expect(recipientChecks).toHaveLength(1);
    expect(JSON.stringify(recipientChecks)).not.toContain("0000");
    // One parcel's wait never blocks another.
    const f = fixture(true);
    const [one, two] = ["ABU-1020", "ABU-1023"].map(id => f.parcel(id));
    let state = f.s;
    for (let i = 0; i < 5; i++) state = checkRecipient(state, one.trackingNumber, "xxxx", f.now).state;
    expect(publicTracking(state, one.trackingNumber)?.contact?.lockedUntil).toBeTruthy();
    expect(checkRecipient(state, two.trackingNumber, two.buyer.phone!.slice(-4), f.now).result).toMatchObject({ status: "valid" });
  });
});
