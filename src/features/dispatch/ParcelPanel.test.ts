import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { createSeedState, execute, parcelFor } from "@/domain";
import { photosFor } from "@/domain/photos";
import { LanguageProvider } from "@/i18n";
import { ParcelPanel } from "./ParcelPanel";

const now = new Date("2026-12-26T13:00:00Z");
let seq = 0;
const env = { now: () => now, newId: () => String(++seq) };
const state = createSeedState(env);
const actor = { kind: "user", userId: "u-dispatch" } as const;
const result = execute(state, actor, { type: "addParcelPhoto", parcelId: "ABU-1022", photoId: "one", stage: "hub" }, env);
if (!result.ok) throw new Error(result.error.code);
const data = result.value;

vi.mock("@/data", () => ({
  useNow: () => now, useAppState: () => data, useActor: () => actor, useRun: () => vi.fn(),
  usePackagePhotos: (parcelId: string) => ({ ...photosFor(data, actor, parcelId), drafts: [] }),
}));

function render(id: string) {
  return renderToStaticMarkup(h(LanguageProvider, null, h(ParcelPanel, { parcel: parcelFor(data, actor, id)! })));
}

function text(html: string) {
  return html.replace(/<[^>]*>/g, "");
}

it("puts one labeled request above the same five details, three contacts and open tracking", () => {
  const html = render("ABU-1020");
  const visible = text(html);
  expect(html).toContain("/samples/parcel-box.webp");
  expect(visible).toContain("Parcel ABU-1020Open parcel");
  expect(visible).toContain("Winter bootsOut for deliveryLateSample photo");
  expect(visible).toContain("Needs actionQuestion fromKhutwa ShoesMessageWhen will the order arrive?Answer");
  expect(visible).toContain("DetailsNow withDriver KaramNext stepDeliver to the buyerDelivery timeToday, 10:00–14:00" +
    "Driver updateHeld at a checkpoint · 15 min agoPaymentNot paid ₪210");
  expect(visible).toMatch(/PeopleDriverKaram.*BuyerJamal.*ShopKhutwa Shoes.*Tracking.*DeliveryPayment ₪210/);
  expect(html.match(/aria-label="Contact /g)).toHaveLength(3);
  expect(html.match(/data-variant="primary"/g)).toHaveLength(1);
  expect(html).not.toMatch(/<details|wa\.me|href="tel:|google\.com\/maps/);
});

it("keeps the same rows even without a driver, window, update or dispatch action", () => {
  for (const p of data.parcels) {
    const visible = text(render(p.id));
    expect(visible).toMatch(/DetailsNow with.+Next step.+Delivery time.+Driver update.+Payment.+PeopleDriver.+Buyer.+Shop.+Tracking/);
  }
  expect(text(render("ABU-1031"))).toContain("Delivery timeNot setDriver updateNone");
  expect(text(render("ABU-1038"))).toContain("PeopleDriverNot assignedBuyer");
  expect(text(render("ABU-1015"))).not.toContain("Needs action");
});

it.each([
  ["ABU-1001", "Paid ₪150"], ["ABU-1002", "Refunded ₪15"], ["ABU-1007", "Refunded ₪78"],
  ["ABU-1008", "Paid ₪90"], ["ABU-1009", "Balance waived ₪5"], ["ABU-1010", "Paid to shop"],
  ["ABU-1013", "Part paid ₪100 of ₪150"], ["ABU-1015", "Paid ₪118"], ["ABU-1017", "Nothing due"],
  ["ABU-1020", "Not paid ₪210"], ["ABU-1022", "Paid to shop"], ["ABU-1030", "Nothing due"],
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
