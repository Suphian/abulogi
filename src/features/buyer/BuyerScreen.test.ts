import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { dispatch, driver, fixture, proof, receipt } from "@/domain/fixtures";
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

it("opens with parcel status and exposes tracking, notifications, reply and service actions", () => {
  const html = page();
  expect(html).toContain('href="#tracking"');
  expect(html).toContain('href="#support"');
  expect(html).toContain('href="tel:' + f.s.settings.supportPhone + '"');
  const visible = html.replace(/<[^>]*>/g, "");
  expect(visible).toMatch(/Out for delivery.*Delivery notifications.*Confirm availability.*Reschedule delivery/);
  expect(visible).toMatch(/Tracking history.*Message support.*Submit a complaint.*Rate service/);
  f.run(buyer(), { type: "buyerReschedule", preferredDay: "2026-12-26" });
  expect(page()).toContain("awaiting confirmation");
  expect(page()).toContain("Keep the original time");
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
