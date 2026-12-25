import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createSeedState, parcelsFor } from "@/domain";
import { LanguageProvider } from "@/i18n";
import { Money, When } from "./format";
import { PhoneLink, MapLink } from "./links";
import { TwoTimelines } from "./parcels";
import { ShopStatusPill } from "./status";

vi.mock("@/data", () => ({ useNow: () => new Date("2026-12-26T08:05:00Z") }));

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

  it("separates parcel events from money events even when the payout is pending", () => {
    let id = 0;
    const state = createSeedState({ now: () => new Date("2026-12-26T08:05:00Z"), newId: () => String(++id) });
    const [sample] = parcelsFor(state, { kind: "user", userId: "u-shop-shoes" });
    const parcel = {
      ...sample, status: "delivered", money: "collected", hold: null,
      history: [
        { id: "a", by: "demo", at: "2026-12-26T08:00:00Z", type: "delivered", track: "parcel" },
        { id: "b", by: "demo", at: "2026-12-26T08:01:00Z", type: "payment_collected", track: "money", amountAgorot: 15000 },
      ],
    } satisfies typeof sample;
    expect(render(createElement(ShopStatusPill, { parcel }))).toContain("Delivered · payout pending");
    const [delivery, money] = render(createElement(TwoTimelines, { parcel })).split("</section>");
    expect(delivery).toContain("08:00");
    expect(delivery).not.toContain("₪150");
    expect(money).toContain("₪150");
    expect(money).not.toContain("08:00");
  });
});
