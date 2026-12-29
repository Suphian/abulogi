import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { dispatch, driver, fixture, shop, user, waiting, window } from "@/domain/fixtures";
import { LanguageProvider } from "@/i18n";
import { useDriverDay } from "./driver";
import { StopsList } from "./StopsList";

const f = fixture();
vi.mock("@/data", () => ({
  useActor: () => user(driver), useAppState: () => f.s, useNow: () => f.now,
  useCurrentUser: () => f.s.users.find(u => u.id === driver),
}));

function List() {
  const day = useDriverDay()!;
  return h(StopsList, { day, parcelsView: true, selected: null, map: false, open: vi.fn() });
}

it("numbers the current delivery before a later pickup and shares one number at that pickup", () => {
  const delivery = f.out();
  const book = () => waiting(f, shop, { pickupAt: window.day + "T14:00:00Z" });
  const a = book(), b = book();
  f.run(dispatch, { type: "assignParcels", assignee: { kind: "driver", userId: driver }, parcelIds: [a, b] });
  const html = renderToStaticMarkup(h(LanguageProvider, null, h(List)));
  const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  expect(text).toContain("1. " + delivery);
  expect(text).toContain("2. " + a);
  expect(text).toContain("2. " + b);
  expect(text.indexOf(delivery)).toBeLessThan(text.indexOf(a));
});
