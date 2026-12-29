import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { createSeedState, execute, parcelFor, type Parcel } from "@/domain";
import { photosFor } from "@/domain/photos";
import { LanguageProvider } from "@/i18n";
import { ToastProvider } from "@/ui";
import { ParcelPanel } from "./ParcelPanel";
import { ParcelDetails } from "./ParcelScreen";

const now = new Date("2026-12-26T13:00:00Z");
let seq = 0;
const env = { now: () => now, newId: () => String(++seq) };
const state = createSeedState(env);
const actor = { kind: "user", userId: "u-dispatch" } as const;
const result = execute(state, actor, { type: "addParcelPhoto", parcelId: "ABU-1022", photoId: "one", stage: "delivery" }, env);
if (!result.ok) throw new Error(result.error.code);
const data = result.value;

vi.mock("@/data", () => ({
  useNow: () => now, useAppState: () => data, useActor: () => actor, useRun: () => vi.fn(),
  usePackagePhotos: (parcelId: string) => ({ ...photosFor(data, actor, parcelId), drafts: [] }),
}));

function render(id: string) {
  return renderToStaticMarkup(h(LanguageProvider, null, h(ParcelPanel, { parcel: parcelFor(data, actor, id)! })));
}

function page(id: string, changes?: Partial<Parcel>) {
  const parcel = { ...parcelFor(data, actor, id)!, ...changes };
  return renderToStaticMarkup(h(LanguageProvider, null, h(ToastProvider, { children: h(ParcelDetails, { parcel }) })));
}

function text(html: string) {
  return html.replace(/<[^>]*>/g, "");
}

it("uses the panel's one primary action, or none, on every parcel page", () => {
  const primary = (html: string) => [...html.matchAll(/data-variant="primary"[^>]*>([^<]+)</g)].map(m => m[1]);
  for (const { id } of data.parcels) {
    const html = page(id);
    expect(primary(html), id).toEqual(primary(render(id)));
    expect(primary(html).length, id).toBeLessThanOrEqual(1);
    expect(text(html), id).toMatch(/DetailsNow with.+Payment.+PeopleDriver.+Buyer.+Shop.+Tracking.+OrderInvoice.+Size.+Delivery fee/);
  }
  expect(primary(page("ABU-1038"))).toEqual(["Assign a driver"]);
  expect(primary(page("ABU-1027"))).toEqual(["Lift hold"]);
  expect(primary(page("ABU-1015"))).toEqual([]);
  expect(page("ABU-1029")).toContain('href="/dispatch?panel=areas"');
});

it("labels the full contacts and order, omits empty records and shows the active question once", () => {
  const html = page("ABU-1020");
  const visible = text(html);
  expect(visible.match(/When will the order arrive\?/g)).toHaveLength(1);
  expect(visible).toContain("Needs actionQuestion fromKhutwa ShoesMessageWhen will the order arrive?Answer");
  expect(visible).not.toMatch(/Issues|Attempts|Calls|Proof of delivery|Receipts|Return fee/);
  expect(visible).toMatch(/BuyerJamalPhone.+Address.+Map.+Buyer’s replyNo reply yetBuyer pageOpenCopy linkPrivate link · No message sent/);
  expect(visible).toMatch(/ShopKhutwa ShoesContact personSameerPhone.+Pickup locationStore · HebronLandmarkGround floor, next to the juice shopMap/);
  expect(html.match(/href="tel:/g)).toHaveLength(2);
  expect(html.match(/google.com\/maps\/search/g)).toHaveLength(2);
  expect(html.match(/map_action=pano/g)).toHaveLength(1);
  expect(html.match(/aria-label="Contact /g)).toHaveLength(3);
  expect(page("ABU-1020", { buyerToken: "" })).not.toMatch(/href="\/b\/|Copy link|Buyer page/);
});

it("keeps attempts, buyer replies, proof, receipts and returns as labeled records", () => {
  expect(text(page("ABU-1018"))).toContain("AttemptsReasonNo answerFromKaramWho acts nextDispatchTime");
  expect(text(page("ABU-1027"))).toContain("Buyer’s replyBuyer refusedReasonI didn’t order itTime");
  const delivery = page("ABU-1015");
  expect(text(delivery)).toContain("Proof of deliverySigned byKareemTime");
  expect(delivery).toContain('aria-label="Signature"');
  expect(text(delivery)).toContain("ReceiptsTypeBuyer paymentReceipt numberR-ABU-1015Amount₪141MethodCashStatus");
  const returned = text(page("ABU-1016", { returnFeeAgorot: 500 }));
  expect(returned).toContain("Return fee₪5");
  expect(returned).toContain("Returned to shopReceived byOmarTime");
});

it("puts one labeled request above the same five details, three contacts and open tracking", () => {
  const html = render("ABU-1020");
  const visible = text(html);
  expect(html).toContain("/samples/parcel-box.webp");
  expect(visible).toContain("Parcel ABU-1020Open parcel");
  expect(visible).toContain("Small · 1.8 kgOn the wayLateSample photo");
  expect(visible).toContain("Needs actionQuestion fromKhutwa ShoesMessageWhen will the order arrive?Answer");
  expect(visible).toContain("DetailsNow withDriver KaramNext stepDeliver to the buyerDelivery timeToday, 14:00–17:00" +
    "Driver updateHeld at a checkpoint · 15 min agoPaymentNot paid ₪230");
  expect(visible).toMatch(/PeopleDriverKaram.*BuyerJamal.*ShopKhutwa Shoes.*Tracking.*DeliveryPayment ₪230/);
  expect(html.match(/aria-label="Contact /g)).toHaveLength(3);
  expect(html.match(/data-variant="primary"/g)).toHaveLength(1);
  expect(html).not.toMatch(/<details|wa\.me|href="tel:|google\.com\/maps/);
});

it("keeps the same rows even without a driver, window, update or dispatch action", () => {
  for (const p of data.parcels) {
    const visible = text(render(p.id));
    expect(visible).toMatch(/DetailsNow with.+Next step.+Delivery time.+Driver update.+Payment.+PeopleDriver.+Buyer.+Shop.+Tracking/);
  }
  expect(text(render("ABU-1031"))).toContain("Delivery timeToday, 14:59–17:59Driver updateNone");
  expect(text(render("ABU-1038"))).toContain("PeopleDriverNot assignedBuyer");
  expect(text(render("ABU-1015"))).not.toContain("Needs action");
});

it.each([
  ["ABU-1001", "Paid ₪170"], ["ABU-1002", "Refunded ₪15"], ["ABU-1007", "Refunded ₪103"],
  ["ABU-1008", "Paid ₪115"], ["ABU-1009", "Balance waived ₪5"], ["ABU-1010", "Paid ₪20"],
  ["ABU-1013", "Part paid ₪120 of ₪170"], ["ABU-1015", "Paid ₪141"], ["ABU-1017", "Nothing due"],
  ["ABU-1020", "Not paid ₪230"], ["ABU-1022", "Not paid ₪20"], ["ABU-1030", "Nothing due"],
])("shows buyer payment for %s independently of payout", (id, value) => {
  expect(text(render(id))).toContain("Payment" + value + "People");
});

it("offers a camera input without an empty preview and attributes real photos in tracking", () => {
  const empty = render("ABU-1023");
  expect(empty).toContain('accept="image/*"');
  expect(empty).toContain('capture="environment"');
  expect(empty).toContain("Add photo");
  expect(empty).not.toContain("ui-photo-thumb");
  const saved = render("ABU-1022");
  expect(saved).toContain("ui-photo-thumb");
  expect(saved).not.toContain("Sample photo");
  expect(text(saved)).toContain("Photo added · Hala15:00");
});
