"use client";

import { placeLine } from "@/components/PickupPlace";
import { placeWords } from "@/components/PickupPlace/strings";
import { words as shared } from "@/components/strings";
import type { Parcel } from "@/domain";
import { pickupOf } from "@/domain/pickups";
import { townCentre, townPins } from "@/domain/places";
import { useLang } from "@/i18n";
import { LiveMap, type MapPoint } from "@/ui/map";
import { useShop } from "./shop";
import { words } from "./strings";

/** Where it is collected and where it goes, without exposing the driver's run. */
export function ShipmentMap({ parcel }: { parcel: Parcel }) {
  const { lang, t } = useLang();
  const { state } = useShop();
  const { buyer } = parcel;
  const pickup = pickupOf(state, parcel);
  const start = pickup.at ?? townCentre(pickup.locality, state.areas);
  const area = state.areas.find(item => item.id === buyer.areaId);
  const destination = buyer.mapPin ?? townPins[buyer.locality.en] ?? area?.center;
  const points: MapPoint[] = [];
  if (start) {
    points.push({
      key: "pickup", kind: pickup.at ? "place" : "area", at: start, icon: pickup.at ? "shop" : undefined,
      tag: t(placeWords.place), title: placeLine(pickup, t),
    });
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
