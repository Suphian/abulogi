import { describe, expect, it } from "vitest";
import { createSeedState, driversFor, exceptionsFor, parcelFor, type Holder, type Parcel } from "@/domain";
import { sayText } from "@/domain/demoText";
import { updateText } from "@/components/ParcelTrack";
import { actionFacts, firstTrouble, holderName, lastDriverUpdate, mainAction, parcelTime } from "./panel";
import { visibleActions } from "./ParcelActions";

const now = new Date("2026-12-26T13:00:00Z");
let id = 0;
const state = createSeedState({ now: () => now, newId: () => String(++id) });
const actor = { kind: "user", userId: "u-dispatch" } as const;
const drivers = driversFor(state, actor);
const parcel = parcelFor(state, actor, "ABU-1020")!;

describe("dispatch requests", () => {
  function request(p: Parcel, lang: "en" | "ar" = "en", data = state) {
    const snapshot = { ...data, parcels: [p] };
    const shop = state.shops.find(s => s.id === p.shopId)!.name[lang];
    const items = exceptionsFor(snapshot, actor, now);
    const main = mainAction(p, items, visibleActions(p, () => true, false), true);
    if (!main) return null;
    const rows = actionFacts(p, main.action, main.item, shop, drivers, {
      state: snapshot, lang, say: text => sayText(text, lang),
    });
    return [main.action, ...rows.map(row => [row.label, row.value])];
  }

  it("pairs a shop question with the answer action before a delay", () => {
    expect(request(parcel)).toEqual(["resolveIssue", ["Question from", "Khutwa Shoes"],
      ["Message", "When will the order arrive?"]]);
    expect(request(parcel, "ar")).toEqual(["resolveIssue", ["سؤال من", "أحذية خطوة"], ["الرسالة", "متى يصل الطلب؟"]]);
  });

  it("identifies the shop for another employee's claim and dispatch for a staff claim", () => {
    const source = firstTrouble(parcel, exceptionsFor(state, actor, now))!;
    const employee = { ...state.users.find(u => u.id === "u-shop-shoes")!, id: "another-employee" };
    const claim = { ...source.issue!, openedBy: employee.id, kind: "claim" as const, topic: "damaged" as const };
    const data = { ...state, users: [...state.users, employee], issues: [claim] };
    expect(request(parcel, "en", data)).toContainEqual(["Claim from", "Khutwa Shoes"]);
    expect(request(parcel, "en", data)).toContainEqual(["Problem", "Damaged parcel"]);
    claim.openedBy = actor.userId;
    expect(request(parcel, "en", data)).toContainEqual(["Claim from", "Dispatch"]);
  });

  it("shows a failed attempt, a hold, a refusal and missing notes", () => {
    expect(request(parcelFor(state, actor, "ABU-1018")!)).toEqual(["scheduleRetry", ["Problem", "Delivery failed"],
      ["Reason", "No answer"], ["Reported by", "Karam"], ["Note", "None"]]);
    expect(request(parcelFor(state, actor, "ABU-1025")!)).toEqual(["liftHold",
      ["Problem", "Order needs checking"], ["Note", "Check the phone number"]]);
    expect(request(parcelFor(state, actor, "ABU-1027")!)).toEqual(["liftHold",
      ["Problem", "Buyer refused"], ["Reason", "I didn’t order it"]]);
  });

  it("identifies the requester and the reason or new day", () => {
    const at = now.toISOString();
    expect(request({ ...parcel, returnRequest: { at, by: "u-shop-shoes", reason: "Wrong size" } }))
      .toEqual(["startReturn", ["Problem", "Return requested"], ["Asked by", "Khutwa Shoes"], ["Reason", "Wrong size"]]);
    expect(request({ ...parcel, buyerReply: { state: "reschedule_requested", at, preferredDay: "2026-12-28" } }))
      .toEqual(["changeWindow", ["Asked by", "Jamal"], ["New day", expect.stringContaining("28 Dec")], ["Message", "None"]]);
  });

  it("identifies an order to check, a missing driver and a delay without a question", () => {
    expect(request(parcelFor(state, actor, "ABU-1031")!)).toEqual(["confirmParcel", ["Order", "To check"]]);
    expect(request(parcelFor(state, actor, "ABU-1038")!)).toEqual(["assignParcels", ["Problem", "No driver"]]);
    expect(request(parcel, "en", { ...state, issues: [] })).toEqual(["placeHold", ["Problem", "Delivery delay"]]);
  });
});

describe("parcel details", () => {
  it.each<[Holder, string, string]>([
    [{ kind: "shop" }, "Shop Khutwa Shoes", "متجر أحذية خطوة"],
    [{ kind: "hub" }, "Hebron sorting hub", "مركز الفرز في الخليل"],
    [{ kind: "carrier" }, "Carrier South Express", "شركة النقل سريع الجنوب"],
    [{ kind: "buyer" }, "Buyer", "المستلم"],
    [parcel.holder, "Driver Karam", "السائق كرم"],
  ])("uses custody even during reassignment: %j", (holder, en, ar) => {
    const p = { ...parcel, holder, assignee: null };
    expect(holderName(p, "Khutwa Shoes", drivers, state.settings, "en")).toBe(en);
    expect(holderName(p, "أحذية خطوة", drivers, state.settings, "ar")).toBe(ar);
  });

  it("keeps the promised range when late and uses delivery time once delivered", () => {
    expect(parcelTime(parcel, now, "en")).toBe("Today, 10:00–14:00");
    expect(parcelTime(parcel, now, "ar")).toBe("اليوم، \u206610:00–14:00\u2069");
    expect(parcelTime({ ...parcel, window: null }, now, "en")).toBe("Not set");
    expect(parcelTime({ ...parcel, window: null }, now, "ar")).toBe("غير محدد");
    const later = { ...parcel, window: { ...parcel.window!, day: "2026-12-28" } };
    expect(parcelTime(later, now, "en")).toContain("28 Dec");
    expect(parcelTime(later, now, "ar")).toContain("28");
    expect(parcelTime({ ...parcel, status: "delivered", deliveredAt: now.toISOString() }, now, "en")).toBe("Today, 15:00");
    expect(parcelTime({ ...parcel, status: "returning" }, now, "en")).toBe("None");
  });

  it("keeps the sender across reassignment and drops yesterday's update at Hebron midnight", () => {
    const p = { ...parcel, assignee: { kind: "driver", userId: "u-driver-2" } as const };
    const latest = lastDriverUpdate(p, now)!;
    expect(latest.by).toBe("u-driver-1");
    expect(updateText(latest.update!, "en")).toBe("Held at a checkpoint");
    expect(updateText(latest.update!, "ar")).toBe("متوقف عند حاجز");
    expect(lastDriverUpdate(p, new Date("2026-12-26T22:01:00Z"))).toBeUndefined();
    expect(lastDriverUpdate({ ...p, history: [] }, now)).toBeUndefined();
  });
});
