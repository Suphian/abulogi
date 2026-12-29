import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { dayOf, type Message } from "@/domain";
import { conversationsFor, type ConversationEntry } from "@/domain/conversations";
import { create, dispatch, fixture, owner, shop, user } from "@/domain/fixtures";
import { conversationDays } from "./days";
import { MessageText } from "./MessageDetail";

it("shows each conversation once on its latest day and keeps open questions in the pending view", () => {
  const threads = conversationsFor(fixture(true).s, user(dispatch));
  const groups = conversationDays(threads, "all");
  expect(groups.flatMap(([, rows]) => rows)).toEqual(threads);
  for (const [day, rows] of groups) {
    expect(rows.every(row => dayOf(new Date(row.last.at)) === day)).toBe(true);
  }
  for (const kind of ["buyer", "shop", "driver"]) {
    const selected = conversationDays(threads, kind).flatMap(([, rows]) => rows);
    expect(selected.length).toBeGreaterThan(0);
    expect(selected).toEqual(threads.filter(t => t.kind === kind));
  }
  const pending = conversationDays(threads, "pending").flatMap(([, rows]) => rows);
  expect(pending.length).toBeGreaterThan(0);
  expect(pending).toEqual(threads.filter(t => t.entries.some(e => e.type === "question" && e.open)));
});

it.each(["en", "ar"] as const)("links only permitted parcel IDs inside a multi-stop notice in %s", language => {
  const original = fixture(true).s.messages.find(m => m.template === "driver_assigned")!;
  const message = { ...original, values: { ...original.values, parcelIds: "ABU-101, ABU-102", count: "2",
    windows: "2026-12-26 10:00-12:00, 2026-12-26 13:00-15:00" } };
  const links = new Map([["ABU-101", "/dispatch/parcels/ABU-101"]]);
  const html = renderToStaticMarkup(createElement(MessageText, { message, language, links }));
  expect(html).toContain('href="/dispatch/parcels/ABU-101"');
  expect(html).toContain("ABU-102");
  expect(html.match(/<a /g)).toHaveLength(1);
  expect(renderToStaticMarkup(createElement(MessageText, { message, language }))).not.toContain("<a ");
});

it.each(["en", "ar"] as const)("makes the tracking tappable the way each app allows it in %s", language => {
  const f = fixture();
  f.run(shop, { ...create, sendTracking: true });
  const { trackingNumber, buyerToken } = f.parcel();
  const link = "/b/" + buyerToken;
  const shown = trackingNumber.replace(/(.{4})(.{4})(.{4})/, "$1 $2 $3");
  const draw = (message: Message) => renderToStaticMarkup(createElement(MessageText, { message, language, links: new Map() }));
  const read = (who: string) => conversationsFor(f.s, user(who)).flatMap(t => t.entries)
    .find((entry): entry is Extract<ConversationEntry, { type: "message" }> => entry.type === "message")!.message;
  const sent = read(dispatch);
  for (const template of ["tracking_buyer", "fee_changed_buyer"] as const) {
    const message = { ...sent, template, values: { ...sent.values, amount: "22500" } };
    // Only web addresses can be tapped in WhatsApp and text messages, so one follows the number.
    for (const channel of ["sms", "whatsapp"] as const) {
      const html = draw({ ...message, channel });
      expect(html).toContain(`<bdi class="whitespace-nowrap" dir="ltr">${shown}</bdi> `
        + `<bdi dir="ltr"><a class="ui-profile-link" href="${link}">${link}</a>`);
      // A full stop after the address could end up inside the link.
      expect(html.split("</a>")[1]).toMatch(language === "en" ? /^<\/bdi> For help/ : /^<\/bdi> للمساعدة/);
      expect(html.match(/<a /g)).toHaveLength(1);
    }
    const email = draw({ ...message, channel: "email" });
    expect(email).toContain(`href="${link}">${shown}</a>`);
    expect(email.match(/<a /g)).toHaveLength(1);
    expect(email.replace(/<[^>]*>/g, "")).not.toContain(link);
  }
  // The owner may read the message, but gets neither the private link nor the number.
  const seen = read(owner);
  for (const template of ["tracking_buyer", "fee_changed_buyer"] as const) {
    const html = draw({ ...seen, template, values: { ...seen.values, amount: "22500" } });
    expect(html).not.toMatch(/\/b\/|<a |\d{4} \d{4}|\d{12}/);
    expect(html).toContain(language === "en" ? "Track your parcel from Khutwa Shoes. For help" : "تتبّع طردك من أحذية خطوة. للمساعدة");
  }
});
