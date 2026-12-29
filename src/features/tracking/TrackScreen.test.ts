import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { create, dispatch, driver, fixture, proof, receipt, shop } from "@/domain/fixtures";
import { publicTracking } from "@/domain/publicTracking";
import { showTrackingNumber } from "@/domain/trackingNumber";
import { holderText, LanguageProvider } from "@/i18n";
import { TrackScreen } from "./TrackScreen";

let f: ReturnType<typeof fixture>;
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/data", () => ({
  useNow: () => f.now, useTrackingLookup: () => (input: string) => publicTracking(f.s, input), useCurrentUser: () => null, recipientCodes: {},
}));

beforeEach(() => { f = fixture(); });
afterEach(() => { vi.unstubAllGlobals(); });

function page(typed = f.parcel().trackingNumber) {
  const html = renderToStaticMarkup(h(LanguageProvider, null, h(TrackScreen, { typed })));
  return { html, text: html.replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ") };
}

it("shows progress and one button, with nothing private anywhere in the page", () => {
  f.out();
  // Saved while shops still had to say what is inside.
  f = { ...f, s: { ...f.s, parcels: f.s.parcels.map(p => ({ ...p, contents: "Blue vase" })) } };
  const { html, text } = page();
  const p = f.parcel();
  expect(text).toContain(`Khutwa Shoes ${showTrackingNumber(p.trackingNumber)}`);
  expect(text).toMatch(/On the way Where it is With the driver Delivery Fri 25 Dec, 12:00–15:00 Destination Hebron Contact driver/);
  expect(text).toContain("Today Finding a driver 12:00 Pickup confirmed 12:00 Picked up 12:00 On the way 12:00 Next Delivered Track");
  for (const secret of [p.id, p.buyerToken, "/b/", p.buyer.name, p.buyer.phone!, p.buyer.phone!.slice(-4), p.buyer.landmark,
    "Blue vase", p.invoiceNumber, "₪", "Karam", f.s.users.find(u => u.id === driver)!.phone!, driver]) {
    expect(html, secret).not.toContain(secret);
  }
  // Nothing here changes the parcel.
  expect(html.match(/<button/g)).toHaveLength(3); // Language, contact, and closing its window.
  expect(html).not.toContain("••");
  expect(text).not.toMatch(/Confirm availability|Reschedule|Refuse/);
});

it("starts with nobody to contact while finding a driver", () => {
  f.run(shop, create);
  const { text } = page();
  expect(text).toContain("Finding a driver Where it is At the shop");
  expect(text).toContain("Today Finding a driver 12:00 Next Pickup confirmed Picked up On the way Delivered Track");
  expect(text).not.toContain("Contact driver");
});

it("ends at the door, with nobody left to contact", () => {
  f.out();
  f.run(driver, { type: "completeDelivery", parcelId: "ABU-1", receipt, ...proof });
  expect(page().text).toMatch(/Delivered.*Where it is Delivered in Hebron/);
  expect(page().text).not.toContain("Contact driver");
});

it("says plainly that a cancelled or returned parcel is not coming, and drops its delivery time", () => {
  f.run(shop, create);
  f.run(shop, { type: "cancelParcel", parcelId: "ABU-1", reason: "Exchange" });
  expect(page().text).toMatch(/Cancelled This parcel won’t be delivered\./);
  f = fixture();
  f.out();
  f.run(driver, { type: "reportFailure", parcelId: "ABU-1", reason: "buyer_refused", owner: "dispatch" });
  expect(page().text).toMatch(/On the way 12:00 Delivery failed 12:00 Track/);
  f.run(dispatch, { type: "startReturn", parcelId: "ABU-1", reason: "Refused" });
  expect(page().text).toMatch(/Returning to shop This parcel won’t be delivered\./);
  expect(page().text).not.toContain("12:00–15:00");
  f.run(driver, { type: "handBackReturn", parcelId: "ABU-1", receivedBy: "Seller" });
  expect(page().text).toMatch(/Returned to shop This parcel won’t be delivered\..*Where it is At the shop/);
});

it("does not promise the old delivery time once the delivery failed or is on hold", () => {
  const says = (heading: string) => expect(page().text)
    .toMatch(new RegExp(heading + " Where it is .* Original time Fri 25 Dec, 12:00–15:00"));
  f.out();
  expect(page().text).toContain("Delivery Fri 25 Dec, 12:00–15:00");
  f.run({ kind: "buyer", token: f.parcel().buyerToken }, { type: "buyerRefuse", reason: "Wrong order" });
  says("Delivery on hold");
  f = fixture();
  f.out();
  f.run(driver, { type: "reportFailure", parcelId: "ABU-1", reason: "buyer_not_home", owner: "dispatch" });
  says("Delivery failed");
});

it.each(["en", "ar"] as const)("says who holds each sample parcel in %s", lang => {
  vi.stubGlobal("document", { documentElement: { lang, dataset: {} } });
  f = fixture(true);
  for (const p of f.s.parcels) {
    const { text } = page(p.trackingNumber);
    expect(text, p.id).toContain(lang === "en" ? "Where it is" : "مكان الطرد");
    const where = p.holder.kind === "buyer" ? p.buyer.locality : holderText[p.holder.kind];
    expect(text, p.id).toContain(where[lang]);
  }
});

it("opens an address typed with spaces or Arabic digits, and explains one it cannot find", () => {
  f.out();
  const shown = showTrackingNumber(f.parcel().trackingNumber);
  const arabic = shown.replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
  // Next passes this part of the address still encoded.
  for (const typed of [shown, arabic]) expect(page(encodeURIComponent(typed)).text).toContain("Khutwa Shoes");
  const missing = page(encodeURIComponent("1111 2222 3333"));
  expect(missing.html).toContain('value="1111 2222 3333"');
  expect(missing.text).toMatch(/We can’t find this number\. Check it and try again\..*opens only in the browser that created it/);
  for (const odd of ["%E0%A4%A", "ABU-1", f.parcel().buyerToken]) expect(page(odd).text).toContain("We can’t find this number");
  expect(page("").text).not.toMatch(/can’t find|only in the browser/);
});
