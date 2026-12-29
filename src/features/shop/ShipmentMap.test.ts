import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { createSeedState, parcelFor, shopsFor } from "@/domain";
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

function map(id: string) {
  const parcel = parcelFor(state, actor, id)!;
  draw.mockClear();
  renderToStaticMarkup(h(LanguageProvider, null, h(ShipmentMap, { parcel })));
  return draw.mock.calls[0][0];
}

it("shows only this shop and the shipment's pin, without the driver's route or location", () => {
  const parcel = parcelFor(state, actor, "ABU-1020")!;
  const shop = shopsFor(state, actor).find(item => item.id === parcel.shopId)!;
  expect(map(parcel.id)).toMatchObject({
    routes: [], vehicles: [],
    points: [
      { key: "shop", at: shop.at, tag: "Shop" },
      { key: "buyer", at: parcel.buyer.mapPin, tag: "Buyer" },
    ],
  });
});

it("labels an unpinned destination as an area and prefers the town over the wider area", () => {
  expect(map("ABU-1022").points[1]).toMatchObject({ kind: "area", at: townPins["Ein Sara"], tag: "Delivery area" });
  const halhul = state.areas.find(area => area.id === "halhul")!;
  expect(map("ABU-1004").points[1]).toMatchObject({ kind: "area", at: halhul.center, tag: "Delivery area" });
});
