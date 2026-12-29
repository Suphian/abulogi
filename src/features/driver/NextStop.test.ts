import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { dispatch, driver, fixture, shop, user, waiting } from "@/domain/fixtures";
import { scopeState } from "@/domain/scope";
import { LanguageProvider } from "@/i18n";
import { ToastProvider } from "@/ui";
import { useDriverDay } from "./driver";
import { NextStop } from "./NextStop";

let f: ReturnType<typeof fixture>;
const actor = user(driver);
vi.mock("@/data", () => ({
  useActor: () => actor, useNow: () => f.now, useAppState: () => scopeState(f.s, actor, f.now),
  useCurrentUser: () => f.s.users.find(u => u.id === driver), useRun: () => vi.fn(), usePackagePhotos: () => null,
}));
vi.mock("@/components/RunMap", () => ({ RunMap: () => "[map]" }));

function Stop({ map = false, selecting = false }) {
  return h(NextStop, { day: useDriverDay()!, map, selecting });
}

function screen(options: { map?: boolean; selecting?: boolean } = {}) {
  const html = renderToStaticMarkup(h(LanguageProvider, null, h(ToastProvider, null, h(Stop, options))));
  const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  expect(html).not.toMatch(/class="sr-only">(Call|Message|Navigate)</);
  if (!options.selecting) expect(html).toMatch(/<details><summary[^>]*>.*More actions/);
  expect(html.match(/data-variant="primary"/g) ?? []).toHaveLength(options.selecting ? 0 : 1);
  return { html, text };
}

beforeEach(() => { f = fixture(); });

it("keeps pickup progress with the shop and mounts the map only on request", () => {
  const parcels = [waiting(f), waiting(f, shop, { fragile: true })];
  f.run(dispatch, { type: "assignParcels", parcelIds: parcels, assignee: { kind: "driver", userId: driver } });
  const { html, text } = screen();
  expect(text).toMatch(/Next pickup Khutwa Shoes Store · Hebron .*Call Navigate .*Pick up 2 parcels/);
  expect(text).not.toContain("0 of 2");
  expect(text).not.toMatch(/\[map\]|Safa|Book shop|Collect/);
  expect(html).toContain("tel:0599000001");
  expect(screen({ map: true }).text).toContain("[map]");
  expect(screen({ selecting: true }).text).not.toContain("Pick up 2 parcels");
  f.run(driver, { type: "markPickedUp", parcelId: parcels[0] });
  expect(screen().text).toContain("1 of 2 picked up " + parcels[1]);
});

it("shows the recipient, money and one delivery action, keeping the personal number private", () => {
  const parcelId = waiting(f);
  f.run(dispatch, { type: "assignParcels", parcelIds: [parcelId], assignee: { kind: "driver", userId: driver } });
  f.run(driver, { type: "markPickedUp", parcelId });
  const { text, html } = screen();
  expect(text).toMatch(/Next delivery .*Safa Hebron · Book shop Message Call Navigate/);
  expect(text).toContain("Collect ₪150 Your fee ₪20 Start delivery");
  expect(html).not.toMatch(/tel:|599000099/);
  f.run(driver, { type: "startDelivery", parcelIds: [parcelId] });
  expect(screen().text).toContain("Complete delivery More actions Could not deliver");
});

it("returns to the shop without showing buyer instructions or the delivery deadline", () => {
  const parcelId = f.out();
  f.run(dispatch, { type: "startReturn", parcelId, reason: "Exchange" });
  const { text } = screen();
  expect(text).toMatch(/Next return Khutwa Shoes Store · Hebron .*Received by Hand back to shop/);
  expect(text).not.toMatch(/Safa|Book shop|Collect|By \d/);
});
