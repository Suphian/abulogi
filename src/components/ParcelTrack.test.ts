import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LanguageProvider } from "@/i18n";
import { describe, expect, it } from "vitest";
import type { TrackEvent } from "@/domain";
import { trackGroups } from "./ParcelTrack";

const now = new Date("2026-12-26T09:30:00Z");
const hub = { en: "Hebron hub", ar: "مركز الفرز في الخليل" };
const events = [
  { id: "pickup", type: "picked_up", at: "2026-12-25T21:30:00Z", place: { en: "Khalil Shoes", ar: "أحذية الخليل" } },
  { id: "hub", type: "arrived_hub", at: "2026-12-25T22:10:00Z", place: hub },
  { id: "left", type: "out_for_delivery", at: "2026-12-26T07:35:00Z", place: hub },
  { id: "update", type: "driver_update", at: "2026-12-26T08:20:00Z", update: { kind: "checkpoint" } },
] satisfies TrackEvent[];

describe.each(["en", "ar"] as const)("tracking in %s", lang => {
  it("uses Hebron midnight and keeps the latest real step lit above the forecast", () => {
    const input = [...events].reverse();
    const groups = trackGroups(input, "out_for_delivery", lang, now);
    expect(input[0].id).toBe("update");
    expect(groups.map(g => g.title)).toEqual(lang === "ar"
      ? ["أمس", "اليوم", "الخطوات القادمة"] : ["Yesterday", "Today", "Next"]);
    const steps = groups.flatMap(g => g.items);
    expect(steps.map(s => s.title)).toEqual(lang === "ar" ? [
      "استُلم الطرد من أحذية الخليل", "وصل الطرد إلى مركز الفرز في الخليل",
      "غادر الطرد مركز الفرز في الخليل", "متوقف عند حاجز", "التسليم",
    ] : [
      "Picked up from Khalil Shoes", "Arrived at Hebron hub", "Left the Hebron hub",
      "Held at a checkpoint", "Delivery",
    ]);
    expect(steps.map(s => s.state)).toEqual(["done", "done", "done", "current", "next"]);
    expect(steps.map(s => s.time)).toEqual(["23:30", "00:10", "09:35", "10:20", null]);
  });

  it.each(["delivered", "returned", "cancelled"] as const)("does not forecast steps after %s", status => {
    const groups = trackGroups([{ id: "last", at: now.toISOString(), type: status }], status, lang, now);
    expect(groups.flatMap(g => g.items).map(i => i.state)).toEqual(["current"]);
  });

  it("preserves the order of simultaneous events and the number of minutes late", () => {
    const groups = trackGroups([events[2], {
      ...events[3], at: events[2].at, update: { kind: "running_late", minutesLate: 15 },
    }], "out_for_delivery", lang, now);
    expect(groups[0].items[1]).toMatchObject({ state: "current", title: expect.stringContaining("15") });
  });
});

function title(step: ReturnType<typeof trackGroups>[number]["items"][number]) {
  const root = createElement(LanguageProvider, null, createElement(Fragment, null, step.title));
  return renderToStaticMarkup(root).replace(/<[^>]*>/g, "");
}

describe.each(["en", "ar"] as const)("buyer steps in %s", lang => {
  const en = lang === "en";
  const at = now.toISOString();
  const due: TrackEvent = { id: "due", at: null, type: "payment_due", amountAgorot: 11000 };
  const delivered: TrackEvent = { id: "arrival", at, type: "delivered" };
  const part: TrackEvent = { id: "part", at, type: "part_paid", amountAgorot: 10000 };
  const paid: TrackEvent = { id: "total", at, type: "paid", amountAgorot: 21000 };

  it("forecasts payment after delivery, with review first for a failed attempt", () => {
    const steps = trackGroups([...events, due], "attempt_failed", lang, now).at(-1)!.items;
    expect(steps.map(title)).toEqual(en
      ? ["Review the delivery attempt", "Delivery", "Payment ₪110"]
      : ["مراجعة محاولة التوصيل", "التسليم", "دفع ₪110"]);
    expect(steps.every(s => s.state === "next" && s.time === null)).toBe(true);
  });

  it("keeps the partial collection current above the dotted balance", () => {
    const steps = trackGroups([delivered, part, due], "delivered", lang, now).flatMap(g => g.items);
    expect(steps.map(title)).toEqual(en
      ? ["Delivered", "Part paid ₪100", "Payment ₪110"] : ["تم التسليم", "دفع جزئي ₪100", "دفع ₪110"]);
    expect(steps.map(s => s.state)).toEqual(["done", "current", "next"]);
  });

  it("marks a full payment good and current until a refund arrives", () => {
    const steps = trackGroups([delivered, paid], "delivered", lang, now)[0].items;
    expect(steps.map(title)).toEqual(en ? ["Delivered", "Paid ₪210"] : ["تم التسليم", "تم الدفع ₪210"]);
    expect(steps[0].state).toBe("done");
    expect(steps[1]).toMatchObject({ state: "current", tone: "good", time: "11:30" });
    const refund: TrackEvent = { id: "refund", at, type: "refunded", amountAgorot: 2505 };
    const last = trackGroups([delivered, paid, refund], "delivered", lang, now)[0].items.at(-1)!;
    expect(last.state).toBe("current");
    expect(title(last)).toBe(en ? "Refunded ₪25.05" : "تم ردّ ₪25.05");
  });

  it("marks prepaid orders as paid to the shop", () => {
    const steps = trackGroups([{ id: "shop", at, type: "paid_to_shop" }], "submitted", lang, now);
    expect(title(steps[0].items[0])).toBe(en ? "Paid to shop" : "مدفوع للمتجر");
    expect(steps[0].items[0]).toMatchObject({ tone: "good", state: "current" });
  });
});
