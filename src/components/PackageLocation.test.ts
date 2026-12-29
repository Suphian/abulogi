import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Lang } from "@/domain";
import type { Whereabouts } from "@/domain/whereabouts";
import { distance, type LiveMapProps } from "@/ui/map";
import { PackageLocation } from "./PackageLocation";

const now = new Date("2026-12-26T10:00:00Z");
const look = vi.hoisted(() => ({ lang: "en" as Lang, seconds: 0, ticking: false, map: null as LiveMapProps | null }));

vi.mock("@/data", () => ({ useNow: () => now }));
vi.mock("@/data/ticker", () => ({ useRouteTicker: (active: boolean) => {
  look.ticking = active;
  return look.seconds;
} }));
vi.mock("@/ui/map", async original => ({ ...await original<object>(), LiveMap: (props: LiveMapProps) => {
  look.map = props;
  return "[map]";
} }));
vi.mock("@/i18n", async original => {
  const i18n = await original<typeof import("@/i18n")>();
  return { ...i18n, useLang: () => ({ lang: look.lang, t: (text: { en: string; ar: string }, values?: object) =>
    i18n.translate(text, look.lang, values as never) }) };
});

beforeEach(() => Object.assign(look, { lang: "en", seconds: 0, map: null }));

const dura = { en: "Dura", ar: "دورا" }, center = { lat: 31.507, lng: 35.027 };
const door = { lat: 31.5112, lng: 35.0301 };
const at = { lat: door.lat + 0.018, lng: door.lng };
const place = (value: Whereabouts["place"], rest: Partial<Whereabouts> = {}): Whereabouts =>
  ({ place: value, town: null, at: null, stopsAhead: null, driver: null, ...rest });
const toYou = (rest: Partial<Whereabouts> = {}) => place("to_you", { town: dura, at: center, ...rest });
const following = (driver: Partial<NonNullable<Whereabouts["driver"]>> = {}) => toYou({ stopsAhead: 0, driver: {
  at, door, seenAt: now.toISOString(), old: false, simulated: true, vehicle: "motorbike", ...driver,
} });

/** The words on the page, with [map] where the map starts. */
function page(where: Whereabouts) {
  look.map = null;
  return renderToStaticMarkup(h(PackageLocation, { where })).replace(/<[^>]*>/g, "|").replace(/\|+/g, "|");
}

describe("where a package is, in words and on a map", () => {
  it.each<[Whereabouts, string, string]>([
    [place("waiting", { town: dura, at: center }), "|At the shop|[map]|", "|في المتجر|[map]|"],
    [place("coming", { town: dura, at: center }), "|At the shop|[map]|", "|في المتجر|[map]|"],
    [place("shop", { town: dura, at: center }), "|At the shop|[map]|", "|في المتجر|[map]|"],
    [place("driver"), "|With the driver|", "|مع السائق|"],
    [toYou(), "|On its way to you|[map]|", "|في الطريق إليك|[map]|"],
    [toYou({ stopsAhead: 2 }), "|2 stops before you|[map]|", "|قبلك محطتان|[map]|"],
    [following(), "|You’re next|[map]|", "|أنت التالي|[map]|"],
    [place("carrier"), "|With our delivery partner|", "|مع شركة النقل|"],
    [place("delivered", { town: dura }), "|Delivered in Dura|", "|تم التسليم في دورا|"],
    [place("going_back"), "|On its way back to the shop|", "|في طريق العودة إلى المتجر|"],
    [place("returned", { town: dura, at: center }), "|Back at the shop|[map]|", "|عاد إلى المتجر|[map]|"],
    [place("cancelled"), "|It never left the shop|", "|لم يغادر المتجر|"],
  ])("puts the words first, and a map only where there is a point: %o", (where, en, ar) => {
    expect(page(where)).toBe(en);
    look.lang = "ar";
    expect(page(where)).toBe(ar);
  });

  it("marks a town, never an address, and never draws a route", () => {
    page(place("waiting", { town: dura, at: center }));
    expect(look.map).toMatchObject({ routes: [], vehicles: [], focus: "all", note: undefined,
      points: [{ kind: "area", icon: "parcel", at: center, tag: "Dura" }] });
    page(toYou({ stopsAhead: 3 }));
    expect(look.map).toMatchObject({ routes: [], vehicles: [], points: [{ kind: "area", icon: "home", at: center, tag: "Dura" }] });
    expect(look.ticking).toBe(false);
  });

  it("moves a pretend driver towards the door, says so, and stops just short of it", () => {
    page(following());
    expect(look.ticking).toBe(true);
    expect(look.map).toMatchObject({ routes: [], note: "Driver positions are simulated",
      points: [{ kind: "place", icon: "home", at: door, tag: "You" }],
      vehicles: [{ at, kind: "motorbike", label: "Driver", tag: "now", stale: false }] });
    const left = () => distance(look.map!.vehicles[0].at, door);
    const start = left(), framed = look.map!.steady;
    look.seconds = 20;
    page(following());
    expect(start - left()).toBeCloseTo(180, 0);
    // The camera waits until about half of the way is done.
    expect(look.map!.steady).toBe(framed);
    look.seconds = 130;
    page(following());
    expect(look.map!.steady).not.toBe(framed);
    look.seconds = 9999;
    page(following());
    expect(left()).toBeGreaterThan(10);
    expect(left()).toBeLessThan(start * 0.03);
  });

  it("leaves a reported position where it is and says how old it is", () => {
    look.seconds = 300;
    const seenAt = new Date(+now - 12 * 60_000).toISOString();
    expect(page(following({ simulated: false, old: true, seenAt, door: null })))
      .toBe("|You’re next|Driver last seen 12 minutes ago|[map]|");
    expect(look.ticking).toBe(false);
    expect(look.map).toMatchObject({ note: undefined, points: [{ kind: "area", at: center, tag: "Dura" }],
      vehicles: [{ at, tag: "12 min ago", stale: true }] });
    look.lang = "ar";
    expect(page(following({ simulated: false, old: true, seenAt }))).toContain("|آخر ظهور للسائق قبل 12 دقيقة|");
    expect(look.map).toMatchObject({ points: [{ tag: "أنت" }], vehicles: [{ label: "سائقك" }] });
  });

  it("still shows the driver when neither the door nor the town can be placed", () => {
    page(following({ door: null }));
    expect(page({ ...following({ door: null }), at: null })).toContain("[map]");
    expect(look.map).toMatchObject({ points: [], vehicles: [{ at }] });
  });
});
