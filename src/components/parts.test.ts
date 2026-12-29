import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createSeedState, driversFor, parcelsFor, type Actor } from "@/domain";
import { LanguageProvider } from "@/i18n";
import { ContactFields, WhatsAppField } from "./ContactFields";
import { Money, When } from "./format";
import { ContactLinks, MapLink, PersonLinks, PhoneLink, type Contact } from "./links";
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
    expect(phone).toContain('dir="ltr">+970 59 900 0001</bdi>');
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

  it("opens the WhatsApp number a person gave, with its own code", () => {
    const chat = (whatsapp?: string, phone = "0599000001") =>
      render(createElement(PersonLinks, { phone, whatsapp })).match(/wa\.me\/(\d+)/)?.[1];
    expect(chat("+972599000001")).toBe("972599000001");
    expect(chat("+972520000001")).toBe("972520000001");
    expect(chat("+962790000001")).toBe("962790000001");
    expect(chat(undefined, "0520000001")).toBe("972520000001");
    expect(chat(undefined, "022220000")).toBeUndefined();
  });

  it("gives each contact its own button and shows nothing for a missing one", () => {
    const links = (contact: Contact, chat?: boolean) =>
      [...render(createElement(ContactLinks, { contact, chat })).matchAll(/href="([^"]+)".*?<bdi[^>]*>([^<]+)/g)]
        .map(([, href, text]) => [href, text]);
    const phone = ["tel:0599000001", "+970 59 900 0001"];
    expect(links({ phone: "0599000001" })).toEqual([phone]);
    expect(links({ phone: "0599000001", whatsapp: "+972520000001", email: "buyer@example.test" })).toEqual([
      phone, ["https://wa.me/972520000001", "+972 52 000 0001"], ["mailto:buyer@example.test", "buyer@example.test"],
    ]);
    // The same number under +972 is one number, shown with the code that was picked.
    expect(links({ phone: "0599000001", whatsapp: "+972599000001" })).toEqual([["tel:+972599000001", "+972 59 900 0001"]]);
    expect(links({ whatsapp: "+970569000002" })).toEqual([["https://wa.me/970569000002", "+970 56 900 0002"]]);
    expect(links({ email: "a?cc=b@example.test" })).toEqual([["mailto:a%3Fcc%3Db@example.test", "a?cc=b@example.test"]]);
    expect(links({})).toEqual([]);
    expect(render(createElement(PhoneLink, {}))).toBe("");
  });

  it("can offer WhatsApp for the phone itself", () => {
    const links = render(createElement(ContactLinks, { contact: { phone: "0599000001" }, chat: true }));
    expect(links).toContain("https://wa.me/970599000001");
    expect(links).toContain("Message on WhatsApp");
    expect(render(createElement(ContactLinks, { contact: { email: "buyer@example.test" }, chat: true }))).not.toContain("wa.me");
  });

  it("asks for a second WhatsApp number or an email only when there is one or somebody wants it", () => {
    const closed = render(createElement(ContactFields, { whatsapp: {}, email: {} }));
    for (const name of ["Different WhatsApp", "Email"]) expect(closed).toContain(name);
    expect(closed).not.toContain("<input");
    expect(render(createElement(WhatsAppField, { defaultValue: "" }))).not.toContain("Email");

    const open = render(createElement(WhatsAppField, { defaultValue: "+962790000001" }));
    expect(open).toMatch(/<input[^>]*name="whatsapp"[^>]*value="79 000 0001"/);
    expect(open).toMatch(/aria-checked="true"[^>]*>.*Jordan.*\+962/);
    expect(open).not.toContain("Different WhatsApp");

    const email = render(createElement(ContactFields, { email: { value: "buyer", onChange: () => {}, error: "Wrong" } }));
    expect(email).toMatch(/<input[^>]*type="email"[^>]*aria-invalid="true"[^>]*value="buyer"/);
    expect(email).not.toContain("autofocus");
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
