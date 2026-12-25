import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createSeedState, driversFor, parcelsFor, type Actor } from "@/domain";
import { LanguageProvider } from "@/i18n";
import { Money, When } from "./format";
import { PhoneLink, MapLink, PersonLinks } from "./links";
import { BalanceLine, HolderText, MoneyTimeline, NextStepText } from "./parcels";
import { ShopStatusPill } from "./status";

const now = new Date("2026-12-26T08:05:00Z");
let seq = 0;
const state = createSeedState({ now: () => now, newId: () => String(++seq) });
const actor: Actor = { kind: "user", userId: "u-dispatch" };
vi.mock("@/data", () => ({
  useNow: () => now, useAppState: () => state, useActor: () => actor,
  useCurrentUser: () => state.users.find(user => user.id === actor.userId),
}));

function render(children: ReactNode) {
  return renderToStaticMarkup(createElement(LanguageProvider, null, children));
}

describe("shared parcel components", () => {
  it("isolates phone numbers and amounts and uses the Hebron clock", () => {
    const phone = render(createElement(PhoneLink, { phone: "059 900 0001" }));
    expect(phone).toContain('href="tel:0599000001"');
    expect(phone).toContain('<bdi dir="ltr">059 900 0001</bdi>');
    expect(render(createElement(Money, { agorot: 15050 }))).toBe('<bdi dir="ltr">₪150.50</bdi>');
    const time = render(createElement(When, { at: "2026-12-26T08:00:00Z", relative: true }));
    expect(time).toContain('title="Sat 26 Dec, 10:00"');
    expect(time).toContain("5 minutes ago");
  });

  it("prefers a pin, otherwise safely encodes place words in a separate tab", () => {
    const pin = render(createElement(MapLink, { pin: { lat: 31.5, lng: 35.1 }, place: "Hebron" }));
    expect(pin).toContain("https://www.google.com/maps/search/?api=1&amp;query=31.5%2C35.1");
    expect(pin).toContain('target="_blank"');
    expect(pin).toContain('rel="noopener noreferrer"');
    const words = render(createElement(MapLink, { place: "الخليل & a/b" }));
    expect(words).toContain(encodeURIComponent("الخليل & a/b"));
  });

  it("opens WhatsApp with the international form of a local demo number", () => {
    const links = render(createElement(PersonLinks, { phone: "059 900 0001" }));
    expect(links).toContain('href="tel:0599000001"');
    expect(links).toContain('href="https://wa.me/970599000001"');
  });

  it("keeps parcel events out of the money timeline when the payout is pending", () => {
    const [sample] = parcelsFor(state, { kind: "user", userId: "u-shop-shoes" });
    const parcel = {
      ...sample, status: "delivered", money: "collected", hold: null,
      history: [
        { id: "a", by: "demo", at: "2026-12-26T08:00:00Z", type: "delivered", track: "parcel" },
        { id: "b", by: "demo", at: "2026-12-26T08:01:00Z", type: "payment_collected", track: "money", amountAgorot: 15000 },
      ],
    } satisfies typeof sample;
    expect(render(createElement(ShopStatusPill, { parcel }))).toContain("Delivered · payout pending");
    const money = render(createElement(MoneyTimeline, { parcel }));
    expect(money).toContain("₪150");
    expect(money).not.toContain("10:00</time>");
  });

  it("shows custody independently from the next assignment and never names a driver to a shop", () => {
    const [driver, next] = driversFor(state, actor);
    const parcel = {
      ...parcelsFor(state, actor)[0], status: "picked_up" as const,
      holder: { kind: "driver" as const, userId: driver.id },
      assignee: { kind: "driver" as const, userId: next.id },
    };
    expect(render(createElement(HolderText, { parcel }))).toBe("With " + driver.name.en);
    expect(render(createElement(HolderText, { parcel, shop: true }))).toBe("With the driver");
    expect(render(createElement(NextStepText, { parcel }))).toBe("Take to the hub");
  });

  it("separates paid, outstanding, waived and refunded amounts", () => {
    const parcels = parcelsFor(state, actor);
    const part = parcels.find(p => p.money === "part_paid")!;
    const partial = render(createElement(BalanceLine, { parcel: part }));
    expect(partial).toContain("₪100");
    expect(partial).toContain("₪50");
    const waived = parcels.find(p => p.balanceWaived)!;
    expect(render(createElement(BalanceLine, { parcel: waived }))).toContain("Waived");
    const refund = parcels.find(p => p.money === "refunded")!;
    const refunded = render(createElement(BalanceLine, { parcel: refund }));
    expect(refunded).toContain("Refunded");
    expect(refunded).toContain('Still due <bdi dir="ltr">₪0</bdi>');
  });
});
