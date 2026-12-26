import { describe, expect, it } from "vitest";
import { createSeedState, driversFor, exceptionsFor, parcelFor, type Holder, type Parcel } from "@/domain";
import { sayText } from "@/domain/demoText";
import { updateText } from "@/components/ParcelTrack";
import { firstTrouble, lastDriverUpdate, parcelSentence, parcelTime, problemText } from "./panel";

const now = new Date("2026-12-26T13:00:00Z");
let id = 0;
const state = createSeedState({ now: () => now, newId: () => String(++id) });
const actor = { kind: "user", userId: "u-dispatch" } as const;
const drivers = driversFor(state, actor);
const parcel = parcelFor(state, actor, "ABU-1020")!;
const shop = { kind: "shop" } as const;
const hub = { kind: "hub" } as const;
const carrier = { kind: "carrier" } as const;
const hold = { reason: "road_closed", by: "u-dispatch", at: now.toISOString() } as const;

describe("the plain parcel panel", () => {
  it("puts the named update and shop question in context, in both languages", () => {
    const issue = firstTrouble(parcel, exceptionsFor(state, actor, now))!;
    expect(issue.kind).toBe("issue");
    for (const lang of ["en", "ar"] as const) {
      const en = lang === "en";
      const say = (text: string) => sayText(text, lang);
      const shopName = en ? "Khutwa Shoes" : "أحذية خطوة";
      expect(say(parcel.contents)).toBe(en ? "Winter boots" : "بوط شتوي");
      expect(parcelSentence(parcel, drivers, lang)).toBe(en ? "Driver Karam is taking it to the buyer"
        : "الطرد مع السائق كرم في الطريق إلى المستلم");
      const latest = lastDriverUpdate(parcel, drivers, now, lang)!;
      expect(latest.label).toBe(en ? "Karam’s last update" : "آخر تحديث من كرم");
      expect(updateText(latest.update, lang)).toBe(en ? "Held at a checkpoint" : "متوقف عند حاجز");
      const problem = problemText(issue, shopName, drivers, { state, lang, say });
      expect(problem).toMatchObject({
        label: en ? "Khutwa Shoes asked" : "سؤال من أحذية خطوة",
        detail: en ? "When will the order arrive?" : "متى يصل الطلب؟",
      });
      expect(problem?.actionLabel?.[lang]).toBe(en ? "Answer the shop" : "الرد على المتجر");
    }
  });

  it("names the shop for another employee's claim and dispatch for a staff report", () => {
    const source = firstTrouble(parcel, exceptionsFor(state, actor, now))!;
    const employee = { ...state.users.find(u => u.id === "u-shop-shoes")!, id: "another-employee" };
    const context = { state: { ...state, users: [...state.users, employee] }, lang: "en" as const, say: (text: string) => text };
    const claim = { ...source, issue: { ...source.issue!, openedBy: employee.id, kind: "claim" as const } };
    expect(problemText(claim, "Khutwa Shoes", drivers, context)?.label).toBe("Khutwa Shoes reported");
    claim.issue.openedBy = actor.userId;
    expect(problemText(claim, "Khutwa Shoes", drivers, context)?.label).toBe("Dispatch reported");
  });

  const cases: [Partial<Parcel>, string, string][] = [
    [{ status: "submitted", holder: shop, assignee: null }, "shop is waiting", "بانتظار تأكيد الطلب"],
    [{ status: "confirmed", holder: shop, assignee: null }, "no driver", "لم يُعيَّن سائق"],
    [{ status: "confirmed", holder: shop }, "Driver Karam will pick", "بانتظار السائق كرم"],
    [{ status: "confirmed", holder: shop, assignee: carrier }, "The carrier will pick", "بانتظار شركة النقل"],
    [{ status: "picked_up" }, "Driver Karam is taking it to the hub", "إلى مركز الفرز"],
    [{ status: "picked_up", holder: hub }, "Driver Karam will collect", "بانتظار السائق كرم لتوصيله"],
    [{ status: "picked_up", holder: hub, assignee: null }, "no delivery driver", "لم يُعيَّن سائق"],
    [{ status: "picked_up", retryUsed: true }, "another delivery attempt", "محاولة توصيل ثانية"],
    [{ holder: carrier, assignee: carrier }, "The carrier is taking it to the buyer", "مع شركة النقل"],
    [{ status: "attempt_failed" }, "with driver Karam after a failed delivery", "مع السائق كرم بعد تعذّر التسليم"],
    [{ status: "attempt_failed", holder: hub }, "at the hub after a failed delivery", "في مركز الفرز بعد تعذّر التسليم"],
    [{ status: "returning" }, "Driver Karam is taking it back", "في طريق العودة"],
    [{ status: "returning", holder: hub }, "from the hub back to the shop", "لإرجاعه للمتجر"],
    [{ status: "returning", holder: hub, assignee: null }, "no driver to take it back", "بانتظار سائق لإرجاعه"],
    [{ status: "returning", holder: carrier, assignee: carrier }, "The carrier is taking it back", "مع شركة النقل"],
    [{ status: "delivered", holder: { kind: "buyer" } }, "buyer received", "تسلّم المستلم"],
    [{ status: "returned", holder: shop }, "shop got the parcel back", "عاد الطرد إلى المتجر"],
    [{ status: "cancelled", holder: shop }, "cancelled before pickup", "أُلغي الطلب"],
    [{ returnRequest: { reason: "Wrong size", by: "shop", at: now.toISOString() } }, "until dispatch decides", "بانتظار قرار"],
  ];
  it.each(cases)("describes %j", (change, en, ar) => {
    const p = { ...parcel, ...change };
    expect(parcelSentence(p, drivers, "en")).toContain(en);
    expect(parcelSentence(p, drivers, "ar")).toContain(ar);
  });

  it.each<[Holder, string, string]>([
    [shop, "at the shop", "في المتجر"], [hub, "at the hub", "في مركز الفرز"],
    [carrier, "with the carrier", "مع شركة النقل"], [parcel.holder, "with driver Karam", "مع السائق كرم"],
  ])("keeps the actual holder during a hold %j", (holder, en, ar) => {
    const p = { ...parcel, hold, holder };
    expect(parcelSentence(p, drivers, "en")).toBe("It’s on hold " + en);
    expect(parcelSentence(p, drivers, "ar")).toBe("الطرد معلّق " + ar);
  });

  it("distinguishes overdue, delayed, due today, future and unset times", () => {
    const morning = new Date("2026-12-26T08:30:00Z");
    expect(parcelTime(parcel, morning, false, "en")).toBe("Due today, 10:00–14:00");
    expect(parcelTime(parcel, morning, false, "ar")).toBe("موعد التوصيل اليوم، \u206610:00–14:00\u2069");
    expect(parcelTime(parcel, morning, true, "en")).toBe("Running late. Due today, 10:00–14:00");
    expect(parcelTime(parcel, now, true, "en")).toBe("Late. Was due by 14:00");
    expect(parcelTime(parcel, now, true, "ar")).toBe("متأخر. كان الموعد حتى الساعة 14:00");
    const tomorrow = new Date("2026-12-26T22:01:00Z");
    expect(parcelTime(parcel, tomorrow, true, "en")).toContain("26 Dec");
    expect(parcelTime({ ...parcel, window: null }, now, false, "en")).toBe("No time set");
    expect(parcelTime({ ...parcel, window: null }, now, false, "ar")).toBe("لم يُحدّد الموعد");
    const later = { ...parcel, window: { ...parcel.window!, day: "2026-12-28" } };
    expect(parcelTime(later, now, false, "en")).toContain("28 Dec");
    expect(parcelTime(later, now, false, "ar")).toContain("28");
  });

  it("attributes updates to the sender even after reassignment, and drops them at Hebron midnight", () => {
    const p = { ...parcel, assignee: { kind: "driver", userId: "u-driver-2" } as const };
    expect(lastDriverUpdate(p, drivers, now, "en")?.label).toBe("Karam’s last update");
    expect(lastDriverUpdate(p, drivers, new Date("2026-12-26T22:01:00Z"), "ar")).toBeNull();
    expect(lastDriverUpdate({ ...p, history: [] }, drivers, now, "en")).toBeNull();
  });
});
