import { pickupCancellation } from "@/domain/dispatch";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { driverChatsFor } from "@/domain/driverChat";
import { create, dispatch, draft, driver, finance, fixture, proof, receipt, shop } from "@/domain/fixtures";
import { localNumber } from "@/domain/phone";
import { showTrackingNumber } from "@/domain/trackingNumber";
import { LanguageProvider } from "@/i18n";
import type { LiveMapProps } from "@/ui/map";
import { BuyerScreen } from "./BuyerScreen";

let f: ReturnType<typeof fixture>;
const buyer = () => ({ kind: "buyer", token: f.parcel().buyerToken } as const);
const drawn = vi.hoisted(() => ({ token: "", map: null as LiveMapProps | null }));

vi.mock("@/data", () => ({
  useNow: () => f.now, useAppState: () => f.s, useActor: () => ({ kind: "buyer", token: drawn.token }), useRun: () => vi.fn(),
}));
vi.mock("@/ui/map", async original => ({ ...await original<object>(), LiveMap: (props: LiveMapProps) => {
  drawn.map = props;
  return "[map]";
} }));

beforeEach(() => {
  f = fixture();
  f.out();
});

function page(token = buyer().token) {
  Object.assign(drawn, { token, map: null });
  return renderToStaticMarkup(h(LanguageProvider, null, h(BuyerScreen, { token })));
}

/** The words in reading order, with [map] where the map is. */
function words(token?: string) {
  return page(token).replace(/<[^>]*>/g, "|").replace(/\|+/g, "|").replaceAll("&amp;", "&");
}

/** The summary alone. The notifications below it repeat what to pay. */
const summary = () => words().split("|Shop|")[1].split("|Tracking history")[0];

const parcelIds = ["ABU-1"];
const assign = { type: "assignParcels", parcelIds, assignee: { kind: "driver", userId: driver } } as const;
/** Every digit on the page in one row, so no spacing or code can hide a phone number. */
const digits = () => page().replace(/\D/g, "");
const numberOf = (phone: string) => localNumber(phone)!.slice(1);

it("answers what, where and when first, then who brings it, then asks, sums up and folds the rest away", () => {
  const text = words();
  expect(text).toContain(showTrackingNumber(f.parcel().trackingNumber));
  expect(text).toMatch(/\|On the way\|Arrives today by 15:00\|On its way to you\|\[map\]\|Karam\|/);
  expect(text).toMatch(/\|Karam\|Your driver\|Ford Transit\| · \|DEMO-01\|Message\|Call\|.*Confirm availability/);
  expect(text).toMatch(/Confirm availability.*Reschedule delivery.*Refuse delivery.*Shop\|.*Total\|/);
  expect(text).toMatch(/Total\|.*Tracking history.*Delivery notifications.*Help & feedback/);
  expect(text).toMatch(/Help & feedback.*Message support.*Submit a complaint.*Rate service/);
  expect(text).toContain("For help, call |+970 59 900 0000|.");
  expect(text).not.toContain(f.s.settings.supportPhone);
  const html = page();
  expect(html).toContain('href="tel:' + f.s.settings.supportPhone + '"');
  expect(html.match(/<details/g)).toHaveLength(3);
  expect(html).not.toContain('open=""');
  f.run(buyer(), { type: "buyerReschedule", preferredDay: "2026-12-26" });
  expect(page()).toContain("awaiting confirmation");
  expect(page()).toContain("Keep the original time");
  expect(page()).not.toContain("Arrives");
});

it("sums up the package without saying what is inside", () => {
  f = fixture();
  const legacy = { ...draft, contents: "Blue kettle" };
  f.out(legacy);
  const { feeAgorot } = f.parcel();
  const [item, fee] = [15000 - feeAgorot, feeAgorot].map(agorot => "₪" + agorot / 100);
  expect(summary()).toBe(`Khutwa Shoes|Size|Small · 0.9 kg|Address|Hebron|Book shop|Item|${item}|Delivery|${fee}|Total|₪150| at the door`);
  expect(page()).not.toContain("Blue kettle");
});

it("shows what was paid, what is still owed and what came back", () => {
  const parcelId = f.parcel().id;
  f.run(driver, { type: "completeDelivery", parcelId, ...proof, partReason: "Private note",
    receipt: { ...receipt, amountAgorot: 10000 } });
  expect(summary()).toMatch(/Total\|₪150\|Paid\|₪100\|Still owed\|₪50$/);
  f.run(finance, { type: "recordPayment", parcelId, receipt: { ...receipt, amountAgorot: 5000, number: "PRIVATE" } });
  expect(summary()).toMatch(/Total\|₪150\|Paid\|₪150$/);
  f.run(finance, { type: "issueRefund", parcelId, number: "REF-1", amountAgorot: 2500, method: "cash", reason: "Private note" });
  expect(summary()).toMatch(/Paid\|₪150\|Refunded\|₪25$/);
  // The reasons and the shop's receipt number stay in the office.
  expect(page()).not.toMatch(/Private note|PRIVATE/);
});

it("charges delivery on a prepaid order and nothing on a refused one", () => {
  f = fixture();
  f.out({ ...draft, payment: "prepaid", itemAgorot: 0, prepaidAgorot: 20000 });
  expect(summary()).toMatch(/Item\|Paid\|Delivery\|₪20\|Total\|₪20\| at the door$/);
  expect(page()).not.toMatch(/₪200|2.5%|You get/);
  f = fixture();
  f.out();
  f.run(buyer(), { type: "buyerRefuse", reason: "Wrong order" });
  expect(words()).toMatch(/Delivery on hold\|With the driver\|.*You refused delivery\|Wrong order/);
  expect(summary()).toMatch(/Address\|Hebron\|Book shop$/);
  expect(words()).not.toMatch(/Confirm availability|Arrives/);
});

it("says when it arrives and who brings it once a driver has it, and takes both back when the driver cancels", () => {
  f = fixture();
  f.run(shop, { ...create, draft: { ...draft, pickupAt: "2026-12-26T08:00:00Z" } });
  const { name, phone } = f.s.users.find(user => user.id === driver)!;
  expect(words()).toMatch(/\|Finding a driver\|At the shop\|\[map\]/);
  f.run(dispatch, assign);
  // The driver waits outside, but is not on the way to this door yet.
  f.run(driver, { type: "shareLocation", at: { lat: 31.5561, lng: 35.1012 }, source: "phone" });
  expect(words()).toMatch(/Pickup confirmed\|Arrives tomorrow by 13:00\|At the shop\|\[map\]\|Karam\|.*DEMO-01\|Message\|Call\|/);
  expect(drawn.map).toMatchObject({ vehicles: [], points: [{ kind: "area", tag: "Hebron" }] });
  f.run(driver, pickupCancellation(f.parcel()));
  expect(words()).toMatch(/\|Finding a driver\|At the shop\|\[map\]/);
  expect(words()).not.toMatch(/Arrives|Karam|Your driver|DEMO-01|\|Message\||\|Call\|/);
  expect(drawn.map).toMatchObject({ vehicles: [], routes: [] });
  expect(page()).not.toContain(name.en);
  expect(digits()).not.toContain(numberOf(phone!));
});

it("puts what the driver says before the plan, and says when it was over", () => {
  f = fixture();
  f.out();
  f.run(driver, { type: "sendDriverUpdate", parcelIds, update: { kind: "checkpoint" } });
  expect(words()).toMatch(/On the way\|Arrives today by 15:00\|Held at a checkpoint\|On its way/);
  // The driver knows better than the plan, so their message takes the place of the promise.
  f.run(driver, { type: "sendDriverUpdate", parcelIds, update: { kind: "running_late", minutesLate: 30 } });
  expect(words()).toMatch(/On the way\|Running 30 min late\|On its way/);
  f.now.setTime(Date.parse("2026-12-25T13:05:00Z"));
  expect(words()).toMatch(/On the way\|Running 30 min late\|On its way/);
  f = fixture();
  f.out();
  f.now.setTime(Date.parse("2026-12-25T13:05:00Z"));
  expect(words()).toMatch(/On the way\|Running late\|On its way/);
  f.run(driver, { type: "completeDelivery", parcelId: "ABU-1", receipt, ...proof });
  expect(words()).toMatch(/Delivered\|[^|]*25 Dec[^|]*15:05\|Delivered in Hebron\|/);
  expect(words()).not.toMatch(/Confirm availability|\[map\]/);
});

it("says what the driver answered once: beside Message until it is read, then in the status", () => {
  const [{ key }] = driverChatsFor(f.s, buyer());
  const above = () => words().split("|Tracking history")[0];
  f.run(buyer(), { type: "sendChat", contact: key, text: "Where are you?" });
  f.run(driver, { type: "sendDriverUpdate", parcelIds, update: { kind: "checkpoint" } });
  expect(above()).toMatch(/On the way\|Arrives today by 15:00\|On its way.*Message\|Call\|.*1 new message\|Held at a checkpoint\|1\|/);
  expect(above().match(/Held at a checkpoint/g)).toHaveLength(1);
  f.run(buyer(), { type: "readChat", contact: key });
  expect(above()).toMatch(/On the way\|Arrives today by 15:00\|Held at a checkpoint\|On its way/);
  expect(above().match(/Held at a checkpoint/g)).toHaveLength(1);
});

it("gives the map the driver only while this package is next, and never a route, a name or another stop", () => {
  const street = { lat: 31.5561, lng: 35.1012 };
  const seen = () => f.run(driver, { type: "shareLocation", at: street, source: "phone" });
  const second = f.out({ ...draft, invoiceNumber: "two", size: "large", buyer: { ...draft.buyer, landmark: "Other door" } });
  seen();
  f.run(dispatch, { type: "reorderStops", driverId: driver, parcelIds: [second, "ABU-1"] });
  expect(words()).toContain("|1 stop before you|");
  expect(drawn.map).toMatchObject({ vehicles: [], routes: [] });
  f.run(driver, { type: "completeDelivery", parcelId: second, receipt, ...proof });
  // This position is from before that door, so it could still be that door.
  expect(words()).not.toMatch(/before you|You’re next/);
  expect(drawn.map).toMatchObject({ vehicles: [], routes: [] });
  f.now.setMinutes(f.now.getMinutes() + 5);
  seen();
  expect(words()).toContain("|You’re next|");
  expect(drawn.map).toMatchObject({ vehicles: [{ at: street, label: "Driver" }], routes: [] });
  const { name, phone } = f.s.users.find(user => user.id === driver)!;
  expect(JSON.stringify(drawn.map)).not.toContain(name.en);
  for (const secret of ["Other order", "Other door", second]) expect(page()).not.toContain(secret);
  expect(digits()).not.toContain(numberOf(phone!));
  f.run(driver, { type: "completeDelivery", parcelId: "ABU-1", receipt: { ...receipt, number: "C-02" }, ...proof });
  page();
  expect(drawn.map).toBeNull();
});

it("shows support replies, complaints and ratings even after delivery without exposing the signature", () => {
  f.run(driver, { type: "completeDelivery", parcelId: f.parcel().id, receipt, ...proof });
  f.run(buyer(), { type: "buyerSupport", note: "Can I get a receipt?" });
  f.run(buyer(), { type: "buyerComplaint", note: "Bent box" });
  f.run(buyer(), { type: "buyerRating", stars: 3 });
  expect(page()).not.toContain("Message support");
  f.run(dispatch, { type: "resolveIssue", issueId: f.s.issues[0].id, resolution: "Ask your shop" });
  const html = page();
  // An open question unfolds the help part by itself.
  expect(html).toMatch(/open=""[^>]*><summary>Help/);
  expect(html).toMatch(/Can I get a receipt.*Support reply.*Ask your shop.*Ask a follow-up/);
  expect(html).toMatch(/Bent box.*Awaiting a reply.*Rating saved.*3 out of 5/);
  expect(html).not.toMatch(/Submit a complaint|Confirm availability|Reschedule delivery/);
  expect(html).not.toContain(proof.signaturePath);
  expect(page("invalid")).not.toMatch(/Ask your shop|Bent box|ABU-1|href=/);
});
