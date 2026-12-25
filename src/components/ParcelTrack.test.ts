import { describe, expect, it } from "vitest";
import type { TrackEvent } from "@/domain";
import { trackGroups } from "./ParcelTrack";

const now = new Date("2026-12-26T09:30:00Z");
const hub = { en: "Hebron hub", ar: "مركز الفرز في الخليل" };
const events: TrackEvent[] = [
  { id: "pickup", type: "picked_up", at: "2026-12-25T21:30:00Z", place: { en: "Khalil Shoes", ar: "أحذية الخليل" } },
  { id: "hub", type: "arrived_hub", at: "2026-12-25T22:10:00Z", place: hub },
  { id: "left", type: "out_for_delivery", at: "2026-12-26T07:35:00Z", place: hub },
  { id: "update", type: "driver_update", at: "2026-12-26T08:20:00Z", update: { kind: "checkpoint" } },
];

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
