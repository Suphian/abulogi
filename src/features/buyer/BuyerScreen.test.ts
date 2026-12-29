import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { dispatch, draft, driver, finance, fixture, proof, receipt } from "@/domain/fixtures";
import { showTrackingNumber } from "@/domain/trackingNumber";
import { LanguageProvider } from "@/i18n";
import { BuyerScreen } from "./BuyerScreen";

let f: ReturnType<typeof fixture>;
const buyer = () => ({ kind: "buyer", token: f.parcel().buyerToken } as const);

vi.mock("@/data", () => ({
  useNow: () => f.now, useAppState: () => f.s, useActor: () => buyer(), useRun: () => vi.fn(),
}));

beforeEach(() => {
  f = fixture();
  f.out();
});

function page(token = buyer().token) {
  return renderToStaticMarkup(h(LanguageProvider, null, h(BuyerScreen, { token })));
}

function summary() {
  return page().split("</header>")[0].replace(/<[^>]*>/g, " ");
}

it("opens with parcel status and exposes tracking, notifications, reply and service actions", () => {
  const html = page();
  expect(html).toContain('href="#tracking"');
  expect(html).toContain('href="#support"');
  expect(html).toContain('href="tel:' + f.s.settings.supportPhone + '"');
  const visible = html.replace(/<[^>]*>/g, "");
  expect(visible).toContain("For help, call +970 59 900 0000.");
  expect(visible).not.toContain(f.s.settings.supportPhone);
  const number = showTrackingNumber(f.parcel().trackingNumber);
  expect(visible).toMatch(new RegExp(`On the way.*12:00–15:00.*Due on delivery.*₪150.*Khutwa ShoesSmall · 0.9 kg${number}`));
  expect(visible).toMatch(/On the way.*Delivery notifications.*Confirm availability.*Reschedule delivery/);
  expect(visible).toMatch(/Tracking history.*Message support.*Submit a complaint.*Rate service/);
  f.run(buyer(), { type: "buyerReschedule", preferredDay: "2026-12-26" });
  expect(summary()).toMatch(/Original time.*12:00–15:00/);
  expect(page()).toContain("awaiting confirmation");
  expect(page()).toContain("Keep the original time");
});

it("never shows what is inside a package saved while shops still had to say so", () => {
  f = { ...f, s: { ...f.s, parcels: f.s.parcels.map(p => ({ ...p, contents: "Blue vase" })) } };
  expect(page()).toContain("Khutwa Shoes");
  expect(page()).not.toContain("Blue vase");
});

it("shows only the number of stops ahead and removes it while a delivery is on hold", () => {
  expect(summary()).toContain("You’re next");
  const other = f.out({ ...draft, invoiceNumber: "second" });
  f.run(dispatch, { type: "reorderStops", driverId: driver, parcelIds: [other, f.parcel().id] });
  expect(summary()).toContain("1 stop before you");
  expect(page()).not.toMatch(/Other order|ABU-2/);
  f.run(buyer(), { type: "buyerRefuse", reason: "Wrong order" });
  expect(summary()).toContain("Delivery on hold");
  expect(summary()).not.toMatch(/stop before you|You’re next/);
});

it("distinguishes prepayment from an amount to collect at the door", () => {
  f = fixture();
  f.out({ ...draft, payment: "prepaid", itemAgorot: 0, prepaidAgorot: 20000 });
  expect(summary()).toMatch(/Due on delivery.*₪20/);
  const visible = page().replace(/<[^>]*>/g, "");
  expect(visible).toMatch(/ItemPaidDelivery₪20Total₪20/);
  expect(visible).not.toMatch(/₪200|2.5%|You get/);
});

it("keeps the handoff time and outstanding balance separate from later payments", () => {
  const parcelId = f.parcel().id;
  f.run(driver, { type: "completeDelivery", parcelId, ...proof, partReason: "Private note",
    receipt: { ...receipt, amountAgorot: 10000 } });
  expect(summary()).toMatch(/Delivered.*12:00.*Balance due.*₪50/);
  f.now.setTime(+f.now + 600_000);
  f.run(finance, { type: "recordPayment", parcelId,
    receipt: { ...receipt, amountAgorot: 5000, method: "electronic", number: "PRIVATE" } });
  expect(summary()).toMatch(/Delivered.*12:00.*Balance due.*₪0/);
  expect(summary()).not.toMatch(/12:00–15:00|12:10/);
  expect(page()).not.toMatch(/Private note|PRIVATE/);
});

it("shows support replies, complaints and ratings even after delivery without exposing the signature", () => {
  f.run(driver, { type: "completeDelivery", parcelId: f.parcel().id, receipt, ...proof });
  f.run(buyer(), { type: "buyerSupport", note: "Can I get a receipt?" });
  f.run(buyer(), { type: "buyerComplaint", note: "Bent box" });
  f.run(buyer(), { type: "buyerRating", stars: 3 });
  expect(page()).not.toContain("Message support");
  f.run(dispatch, { type: "resolveIssue", issueId: f.s.issues[0].id, resolution: "Ask your shop" });
  const html = page();
  expect(html).toMatch(/Can I get a receipt.*Support reply.*Ask your shop.*Ask a follow-up/);
  expect(html).toMatch(/Bent box.*Awaiting a reply.*Rating saved.*3 out of 5/);
  expect(html).not.toMatch(/Submit a complaint|Confirm availability|Reschedule delivery/);
  expect(html).not.toContain(proof.signaturePath);
  expect(page("invalid")).not.toMatch(/Ask your shop|Bent box|ABU-1|href=/);
});
