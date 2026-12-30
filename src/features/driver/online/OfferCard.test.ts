import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { DriverOffer } from "@/domain";
import { LanguageProvider } from "@/i18n";
import { OfferCard } from "./OfferCard";

vi.mock("@/data", () => ({
  useAppState: () => ({ parcels: [] }),
  useNow: () => new Date("2026-12-27T08:00:00Z"),
}));

it("ties each pair of large actions to its own trip without exposing parcel IDs or offer terms", () => {
  const hebron = { en: "Hebron", ar: "الخليل" };
  const offer: DriverOffer = {
    id: "private-offer", terms: "private-terms", parcelIds: ["ABU-51"], sizes: ["small"],
    pickups: [{ name: { en: "Shop", ar: "المحل" }, town: hebron, parcelIds: ["ABU-51"] }],
    dropoffs: [{ town: hebron, parcelIds: ["ABU-51"] }],
    payAgorot: 2000, addedKm: 0, finishAt: "2026-12-28T10:00:00Z",
  };
  const render = (item: DriverOffer) => h(OfferCard, { offer: item, onAnswer: vi.fn() });
  const html = renderToStaticMarkup(h(LanguageProvider, null, render(offer),
    render({ ...offer, pickupAt: "2026-12-28T08:00:00Z" })));
  expect(html).not.toMatch(/private-offer|private-terms|ABU-51/);
  const ids = [...html.matchAll(/aria-describedby="([^"]+)"/g)].map(match => match[1]);
  expect(ids).toHaveLength(4);
  expect(ids).toEqual([ids[0], ids[0], ids[2], ids[2]]);
  expect(ids[0]).not.toBe(ids[2]);
  for (const id of [ids[0], ids[2]]) expect(html).toContain('id="' + id + '"');
  const buttons = html.match(/<button\b[^>]*>/g) ?? [];
  expect(buttons).toHaveLength(4);
  buttons.forEach((button, i) => {
    expect(button).toContain('data-size="large"');
    expect(button).toContain(i % 2 ? 'data-variant="secondary"' : 'data-variant="primary"');
  });
  const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  expect(text).toMatch(/You earn ₪20 Pickup time ASAP .*Accept Reject You earn ₪20 Pickup time Tomorrow, 10:00 .*Accept Reject/);
});
