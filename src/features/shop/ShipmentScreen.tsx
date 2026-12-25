"use client";

import { useLang } from "@/i18n";
import { EmptyState, Ltr, Workspace } from "@/ui";
import { ShipmentDetails } from "./ShipmentDetails";
import { useShop } from "./shop";
import { words } from "./strings";

export function ShipmentScreen({ id }: { id: string }) {
  const { t } = useLang();
  const parcel = useShop().find(id);
  return (
    <Workspace title={parcel ? <Ltr>{parcel.id}</Ltr> : t(words.shipments)} width="reading"
      back={{ href: "/shop/shipments", label: t(words.shipments) }}>
      {parcel ? <ShipmentDetails key={parcel.id} parcel={parcel} /> : <EmptyState title={t(words.missing)} />}
    </Workspace>
  );
}
