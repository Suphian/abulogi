import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  createSeedState, dayBoard, dayOf, driversFor, shopsFor, type Actor, type Parcel, type ParcelStatus,
} from "@/domain";
import { sayText } from "@/domain/demoText";
import { formatBox, LanguageProvider } from "@/i18n";
import { Line } from "@/ui";
import { parcelGroups, parcelLine } from "./parcelLine";

const now = new Date("2026-12-26T09:00:00Z");
const actor: Actor = { kind: "user", userId: "u-dispatch" };
let id = 0;
const state = createSeedState({ now: () => now, newId: () => String(++id) });
const board = dayBoard(state, actor, dayOf(now), now)!;
const drivers = driversFor(state, actor);
const shops = shopsFor(state, actor);
const parcel = board.onTheWay[0];

function html(content: ReactNode) {
  return renderToStaticMarkup(createElement(LanguageProvider, null, content));
}

describe.each(["en", "ar"] as const)("parcel list in %s", lang => {
  const options = { now, lang, drivers, shops };
  it("separates all six stages without double-counting late rows", () => {
    const groups = parcelGroups(board);
    expect(groups.map(g => g.title[lang])).toEqual(lang === "ar"
      ? ["جارٍ البحث عن سائق", "تم تأكيد الاستلام", "تم الاستلام", "في الطريق", "مشاكل", "تم التسليم"]
      : ["Finding a driver", "Pickup confirmed", "Picked up", "On the way", "Problems", "Delivered"]);
    expect(groups[2].parcels).toEqual(board.collected);
    const ids = groups.flatMap(g => g.parcels.map(p => p.id));
    expect(ids.length).toBe(new Set(ids).size);
  });

  it("labels size, weight, shop, town, driver, amount and time in the line", () => {
    const [driver] = drivers;
    const sample: Parcel = {
      ...parcel, assignee: { kind: "driver", userId: driver.id }, shopId: shops[0].id,
      payment: "on_delivery", amountDueAgorot: 15000,
      window: { day: board.day, from: "10:00", to: "13:00" },
    };
    const line = parcelLine(sample, { ...options, late: true, href: "/parcel" });
    const markup = html(createElement(Line, line));
    for (const part of [parcel.id, formatBox(parcel, lang), shops[0].name[lang], driver.name[lang],
      parcel.buyer.locality[lang], "₪150", "10–13", lang === "ar" ? "متأخر" : "Late"]) {
      expect(markup).toContain(part);
    }
    expect(line.href).toBe("/parcel");
    expect(parcel.weightGrams).toBeGreaterThan(0);
    expect(parcelLine(sample, { ...options, shop: true }).person).toBeUndefined();
    const prepaid = parcelLine({ ...sample, payment: "prepaid", amountDueAgorot: sample.feeAgorot }, options);
    expect(html(createElement(Line, prepaid))).toContain("₪20");
  });

  it("names the buyer in the shop's own list, where size and weight would look the same on every row", () => {
    const line = html(parcelLine(parcel, { ...options, shop: true }).title);
    expect(line).toContain(sayText(parcel.buyer.name, lang));
    expect(line).not.toContain(formatBox(parcel, lang));
  });

  it("never shows what is inside, even on a parcel saved with it", () => {
    const older: Parcel = { ...parcel, contents: "Blue lamp", weightGrams: undefined };
    for (const shop of [true, false]) {
      expect(html(createElement(Line, parcelLine(older, { ...options, shop })))).not.toContain("Blue lamp");
    }
  });

  it("keeps the hold reason visible, and shows an empty avatar", () => {
    const at = "2026-12-26T07:00:00Z";
    const sample: Parcel = {
      ...parcel, status: "submitted", holder: { kind: "shop" }, holderSince: at, assignee: null,
    };
    expect(html(parcelLine(sample, options).icon)).toContain('data-shape="dashed"');
    const line = parcelLine({ ...sample, hold: { reason: "road_closed", at, by: "demo" } }, options);
    expect(html(line.tags)).toContain(lang === "ar" ? "الطريق مغلق" : "Road closed");
    expect(html(line.icon)).toContain('data-shape="stopped"');
    expect(html(line.person)).toContain(lang === "ar" ? "بلا سائق" : "No driver");
  });

  it.each([
    ["submitted", "dashed"], ["confirmed", "empty"], ["picked_up", "third"], ["out_for_delivery", "moving"],
    ["delivered", "done"], ["attempt_failed", "stopped"], ["returning", "back"], ["returned", "closed"], ["cancelled", "closed"],
  ] satisfies [ParcelStatus, string][])("maps %s to its distinct status shape", (status, shape) => {
    const line = parcelLine({ ...parcel, status }, options);
    expect(html(line.icon)).toContain('data-shape="' + shape + '"');
  });
});
