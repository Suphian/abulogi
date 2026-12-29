"use client";

import { words as shared } from "@/components/strings";
import { shopsFor, type Parcel } from "@/domain";
import { townPins } from "@/domain/places";
import { useLang } from "@/i18n";
import { LiveMap, type MapPoint } from "@/ui/map";
import { useShop } from "./shop";
import { words } from "./strings";

/** Show the two places on the order, without exposing the driver's run. */
export function ShipmentMap({ parcel }: { parcel: Parcel }) {
  const { lang, t } = useLang();
  const { state, actor } = useShop();
  const { buyer } = parcel;
  const shop = shopsFor(state, actor).find(item => item.id === parcel.shopId);
  const area = state.areas.find(item => item.id === buyer.areaId);
  const destination = buyer.mapPin ?? townPins[buyer.locality.en] ?? area?.center;
  const points: MapPoint[] = [];
  if (shop?.at) {
    points.push({ key: "shop", kind: "place", icon: "shop", at: shop.at, tag: t(shared.shop), title: t(shop.name) });
  }
  if (destination) {
    points.push({
      key: "buyer", kind: buyer.mapPin ? "place" : "area", at: destination,
      icon: buyer.mapPin ? "user" : undefined,
      tag: t(buyer.mapPin ? words.buyer : words.deliveryArea), title: t(buyer.locality),
    });
  }
  if (!points.length) return null;

  return (
    <div className="h-56 min-w-0 [--ui-map-height:100%] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-auto lg:min-h-64">
      <LiveMap label={t(words.shipmentMap)} lang={lang} focus="all" points={points}
        routes={[]} vehicles={[]} words={{
          zoomIn: t(shared.zoomIn), zoomOut: t(shared.zoomOut),
          recenter: t(shared.recenter), mapUnavailable: t(shared.mapUnavailable),
        }} />
    </div>
  );
}
