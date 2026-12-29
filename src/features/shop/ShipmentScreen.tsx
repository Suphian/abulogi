"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useLang } from "@/i18n";
import { EmptyState, Ltr, Workspace } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { ParcelActions } from "./ParcelActions";
import { filterHref, shipmentFilter } from "./presentation";
import { ShipmentDetails } from "./ShipmentDetails";
import { useShop } from "./shop";
import { words } from "./strings";

export function ShipmentScreen({ id }: { id: string }) {
  const { t } = useLang();
  const parcel = useShop().find(id);
  const desktop = useDesktop();
  const params = useSearchParams();
  const filter = shipmentFilter(usePathname(), params.get("filter"));
  const back = filterHref(filter, params.get("q") ?? "");
  return (
    <Workspace title={parcel ? <Ltr>{parcel.id}</Ltr> : t(words.shipments)}
      actions={!desktop && parcel && <ParcelActions key={parcel.id} parcel={parcel} compact />}
      back={{ href: back, label: t(filter === "returns" ? words.returns : words.shipments) }}>
      <div className="mx-auto max-w-5xl p-4 lg:p-6">
        {parcel ? <ShipmentDetails key={parcel.id} parcel={parcel} /> : <EmptyState title={t(words.missing)} />}
      </div>
    </Workspace>
  );
}
