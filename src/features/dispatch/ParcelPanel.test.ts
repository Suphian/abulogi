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

it("presents one action, three contacts and one fold after the story of ABU-1020", () => {
  const html = render("ABU-1020");
  const visible = html.split("<details")[0].replace(/<[^>]*>/g, "");
  expect(html).toContain("/samples/parcel-box.webp");
  expect(visible).toMatch(/Winter bootsSample photoDriver Karam is taking it to the buyerLate\. Was due by 14:00/);
  expect(visible).toContain("Karam’s last updateHeld at a checkpoint · 15 min ago");
  expect(visible).toContain("Khutwa Shoes asked: When will the order arrive?Answer the shop");
  expect(visible).toMatch(/DriverKaram.*BuyerJamal.*ShopKhutwa Shoes.*Buyer pays ₪210/);
  expect(html.match(/aria-label="Contact /g)).toHaveLength(3);
  expect(html.match(/data-variant="primary"/g)).toHaveLength(1);
  expect(html.match(/<details/g)).toHaveLength(1);
  expect(html).not.toMatch(/wa\.me|href="tel:|google\.com\/maps/);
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
  expect(saved.split("<details")[1].replace(/<[^>]*>/g, "")).toContain("Photo added · Hala15:00");
});
