import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { dispatch, driver, fixture, proof, receipt, shop, user, waiting, window } from "@/domain/fixtures";
import { LanguageProvider } from "@/i18n";
import { useDriverDay } from "./driver";
import { StopsList } from "./StopsList";

let f: ReturnType<typeof fixture>;
vi.mock("./NextStop", () => ({ NextStop: () => null }));
vi.mock("@/data", () => ({
  useActor: () => user(driver), useAppState: () => f.s, useNow: () => f.now,
  useCurrentUser: () => f.s.users.find(u => u.id === driver),
}));

function List({ parcelsView = true }: { parcelsView?: boolean }) {
  const day = useDriverDay()!;
  return h(StopsList, { day, parcelsView, map: false, open: vi.fn() });
}

it("numbers the current delivery before a later pickup and shares one number at that pickup", () => {
  f = fixture();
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

it("keeps the route number when a delivery between pickups is not ready yet", () => {
  f = fixture();
  const first = waiting(f);
  const later = waiting(f, shop, { pickupAt: window.day + "T14:00:00Z" });
  f.run(dispatch, { type: "assignParcels", assignee: { kind: "driver", userId: driver }, parcelIds: [first, later] });
  const html = renderToStaticMarkup(h(LanguageProvider, null, h(List)));
  const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  expect(text).toContain("1. " + first);
  expect(text).toContain("3. " + later);
});

function jobs(parcelsView = false) {
  return renderToStaticMarkup(h(LanguageProvider, null, h(List, { parcelsView })));
}

it("offers one Select button and keeps bulk controls off My jobs until requested", () => {
  f = fixture();
  const a = waiting(f), b = waiting(f);
  f.run(dispatch, { type: "assignParcels", assignee: { kind: "driver", userId: driver }, parcelIds: [a, b] });
  const html = jobs();
  expect(html.match(/>Select<\/button>/g)).toHaveLength(1);
  expect(html).not.toMatch(/type="checkbox"|Select all|>Picked up<\/button>/);
  expect(html).toContain('aria-label="My stops"');
  const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  expect(text).toContain("Safa Pickup · Hebron " + a);
  expect(text).not.toContain("1. Safa");
  expect(text).toContain("Safa Pickup · Hebron " + b);

  // Parcels keeps its permanent selection controls.
  const parcels = jobs(true);
  expect(parcels.match(/type="checkbox"/g)).toHaveLength(2);
  expect(parcels).toContain("Select all");
  expect(parcels).not.toContain(">Select</button>");
});

it("shows the delivery status and town, then folds completed work without offering selection", () => {
  f = fixture();
  const id = f.out();
  const html = jobs();
  expect(html).not.toContain(">Select</button>");
  expect(html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ")).toContain("1. Safa On the way · Hebron " + id);
  f.run(driver, { type: "completeDelivery", parcelId: id, ...proof, receipt });
  const done = jobs();
  expect(done).toContain("Done today");
  expect(done).toContain('aria-expanded="false"');
  expect(done).not.toMatch(/>Select<\/button>|type="checkbox"/);
});
