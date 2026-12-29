import { describe, expect, it } from "vitest";
import { createSeedState, type Message, type MessageTemplate } from "@/domain";
import { messageDays } from "./days";
import { previewMessage, recipientName, renderMessage, templates } from "./templates";

let seq = 0;
const now = () => new Date("2026-12-25T12:00:00Z");
const { messages } = createSeedState({ now, newId: () => String(++seq) });
const values = {
  parcelId: "ABU-101", shop: "Demo shop", shopAr: "متجر تجريبي", support: "0599000000",
  window: "2026-12-26 10:00-13:00", amount: "15025", label: "ABU-101", count: "2",
  roles: "merchant, driver", expiresAt: now().toISOString(), parcelIds: "ABU-101, ABU-102",
  windows: "2026-12-26 10:00-13:00, 2026-12-26 12:00-14:00", day: "2026-12-26", time: "11:00",
  kind: "running_late", minutesLate: "30", reason: "road_closed", next: "dispatch",
  reference: "TR-7", number: "R-9", signedBy: "A", receivedBy: "B", balance: "2500",
};

function check(message: Message) {
  const en = renderMessage(message, "en");
  const ar = renderMessage(message, "ar");
  expect(en).toMatch(/[a-z]/i);
  expect(ar).toMatch(/[ء-ي]/);
  for (const result of [en, ar]) {
    expect(result).not.toMatch(/[{}]|undefined|null|NaN|Invalid Date|\w_\w/);
    if (message.to.kind === "buyer") expect(result).toContain(message.values.support);
  }
}

describe("message wording", () => {
  it("renders the actual seed payloads in both languages", () => {
    expect(messages.length).toBeGreaterThan(0);
    messages.forEach(check);
    for (const message of messages) {
      for (const lang of ["en", "ar"] as const) {
        const display = [recipientName(message, lang), renderMessage(message, lang)].join(" ")
          .replace(/\b(?:TR-|RF-)?ABU-\d+\b/g, "");
        expect(display, message.template).not.toMatch(lang === "en" ? /\p{Script=Arabic}/u : /[a-z]/i);
      }
    }
  });
  it("leaves only the help number out of a preview", () => {
    for (const lang of ["en", "ar"] as const) {
      for (const message of messages) {
        const full = renderMessage(message, lang), preview = previewMessage(message, lang);
        if (message.to.kind !== "buyer") expect(preview).toBe(full);
        else {
          expect(preview.length).toBeGreaterThan(20);
          expect(full.startsWith(preview + " ")).toBe(true);
          expect(preview).not.toContain(message.values.support);
          expect(full.slice(preview.length)).toContain(message.values.support);
        }
      }
    }
  });
  it("translates free-text samples without exposing internal reasons to buyers", () => {
    const delay = { ...values, reason: "مراجعة الرقم" };
    expect(templates.delay_dispatch(delay, "en")).toContain("Check the phone number");
    expect(templates.delay_buyer(delay, "en")).not.toContain("Check the phone number");
    expect(templates.delivered_shop({ ...values, signedBy: "Huda" }, "ar")).toContain("هدى");
    expect(templates.returned_shop({ ...values, receivedBy: "User text" }, "ar")).toContain("User text");
  });
  it.each(Object.keys(templates) as MessageTemplate[])("renders %s", template => {
    const buyer = template.includes("buyer");
    check({ ...messages[0], to: { ...messages[0].to, kind: buyer ? "buyer" : "shop" }, template, values });
  });
  it("pairs windows, formats agorot, and hides private details", () => {
    expect(templates.driver_assigned(values, "ar")).toMatch(/ABU-101.*10:00–13:00.*ABU-102.*12:00–14:00/);
    expect(templates.buyer_confirm_request(values, "en")).toContain("₪150.25");
    expect(templates.driver_update_buyer(values, "ar")).toContain("30");
    expect(templates.driver_update_buyer({ ...values, kind: "checkpoint" }, "en")).toContain("Held at a checkpoint");
    expect(templates.delay_buyer({ ...values, reason: "no_money", note: "private" }, "en"))
      .not.toMatch(/private|unable to pay/i);
    expect(templates.payout_paid({ ...values, reference: "" }, "en")).not.toContain("Transfer");
  });
  it("tells the recipient the new total when the delivery fee changes", () => {
    const update: Message = { ...messages.find(m => m.to.kind === "buyer")!, template: "fee_changed_buyer",
      channel: "sms", link: "/b/a1b2", values: { ...values, tracking: "482739150648", amount: "22500" } };
    const read = (message: Message, lang: "en" | "ar") => renderMessage(message, lang).replace(/[\u2066\u2069]/g, "");
    expect(read(update, "en")).toBe("The delivery fee changed. You now pay ₪225 at the door. "
      + "Track your parcel from Demo shop: 4827 3915 0648 /b/a1b2 For help, call 0599000000.");
    expect(read(update, "ar")).toBe("تغيّرت أجرة التوصيل. المطلوب عند الاستلام الآن ₪225. "
      + "تتبّع طردك من متجر تجريبي: 4827 3915 0648 /b/a1b2 للمساعدة اتصل على 0599000000.");
    expect(previewMessage(update, "en")).toMatch(/Demo shop: \u20664827 3915 0648\u2069\.$/);
    // In an email the number itself is the link.
    expect(read({ ...update, channel: "email" }, "en")).toContain("Demo shop: 4827 3915 0648. For help");
  });
  it("names recipients and gives accurate advice about prepayment, refusals and delays", () => {
    const shop = messages.find(m => m.to.kind === "shop")!;
    const dispatch = messages.find(m => m.to.kind === "dispatch")!;
    const buyer = messages.find(m => m.to.kind === "buyer")!;
    expect(recipientName(shop, "ar")).toBe(shop.values.shopAr);
    expect(recipientName(dispatch, "en")).toBe("Dispatch");
    expect(recipientName(buyer, "ar")).toBe(buyer.to.name);
    expect(templates.buyer_out_for_delivery({ ...values, amount: "0" }, "en")).toContain("Nothing to pay");
    expect(templates.delay_buyer({ ...values, reason: "buyer_refused" }, "en")).toContain("recorded your refusal");
    expect(templates.delay_buyer({ ...values, reason: "no_answer" }, "ar")).toContain("التواصل معك");
  });
  it("orders by event time, breaks ties by insertion and filters without mutating the log", () => {
    const make = (id: string, at: string) => ({ ...messages[0], id, at });
    const log = [make("1", "2026-12-26T00:00Z"), make("2", "2026-12-25T20:00Z"), make("3", "2026-12-26T00:00Z")];
    expect(messageDays(log, "all").map(([day, items]) => [day, items.map(m => m.id)]))
      .toEqual([["2026-12-26", ["3", "1"]], ["2026-12-25", ["2"]]]);
    expect(log[0].id).toBe("1");
    const buyers = messageDays(messages, "buyer").flatMap(([, list]) => list);
    expect(buyers).toHaveLength(messages.filter(m => m.to.kind === "buyer").length);
    expect(buyers.every(m => m.to.kind === "buyer" && m.link?.startsWith("/b/"))).toBe(true);
  });
});
