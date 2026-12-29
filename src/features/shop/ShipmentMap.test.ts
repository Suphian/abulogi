import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { createSeedState, parcelFor, type Parcel } from "@/domain";
import { pickupOf } from "@/domain/pickups";
import { townPins } from "@/domain/places";
import { LanguageProvider } from "@/i18n";
import type { LiveMapProps } from "@/ui/map";
import { ShipmentMap } from "./ShipmentMap";

let id = 0;
const state = createSeedState({ now: () => new Date("2026-12-26T09:00:00Z"), newId: () => String(++id) });
const actor = { kind: "user", userId: "u-shop-shoes" } as const;
const draw = vi.hoisted(() => vi.fn<(props: LiveMapProps) => null>(() => null));
vi.mock("./shop", () => ({ useShop: () => ({ state, actor }) }));
vi.mock("@/ui/map", () => ({ LiveMap: draw }));

function map(id: string, changes: Partial<Parcel> = {}) {
  const parcel = { ...parcelFor(state, actor, id)!, ...changes };
  draw.mockClear();
  renderToStaticMarkup(h(LanguageProvider, null, h(ShipmentMap, { parcel })));
  return draw.mock.calls[0][0];
}

it("shows only where it is collected and the shipment's pin, without the driver's route or location", () => {
  const parcel = parcelFor(state, actor, "ABU-1020")!;
  expect(map(parcel.id)).toMatchObject({
    routes: [], vehicles: [],
    points: [
      { key: "pickup", kind: "place", at: pickupOf(state, parcel).at, tag: "Pickup location", title: "Store · Hebron" },
      { key: "buyer", at: parcel.buyer.mapPin, tag: "Buyer" },
    ],
  });
});

it("starts at the shipment's own place, or in the middle of its town when nobody pinned it", () => {
  const parcel = parcelFor(state, actor, "ABU-1031")!;
  const warehouse = pickupOf(state, parcel);
  expect(warehouse.at).not.toEqual(state.shops.find(shop => shop.id === parcel.shopId)!.at);
  expect(map(parcel.id).points[0]).toMatchObject({ kind: "place", at: warehouse.at, title: "Warehouse · Halhul" });
  const halhul = state.areas.find(area => area.id === "halhul")!;
  expect(map(parcel.id, { pickup: { ...warehouse, at: undefined } }).points[0])
    .toMatchObject({ kind: "area", at: halhul.center, title: "Warehouse · Halhul" });
});

it("labels an unpinned destination as an area and prefers the town over the wider area", () => {
  expect(map("ABU-1022").points[1]).toMatchObject({ kind: "area", at: townPins["Ein Sara"], tag: "Delivery area" });
  const halhul = state.areas.find(area => area.id === "halhul")!;
  expect(map("ABU-1004").points[1]).toMatchObject({ kind: "area", at: halhul.center, tag: "Delivery area" });
});
