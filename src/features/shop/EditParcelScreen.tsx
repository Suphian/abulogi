"use client";

import { isEditable } from "@/domain";
import { useLang } from "@/i18n";
import { EmptyState, Workspace } from "@/ui";
import { ParcelForm } from "./ParcelForm";
import { shipmentPath, useShop } from "./shop";
import { words } from "./strings";

export function EditParcelScreen({ id }: { id: string }) {
  const { t } = useLang();
  const parcel = useShop().find(id);
  return (
    <Workspace title={t(words.editParcel)} width="reading"
      back={{ label: t(words.back), href: parcel ? shipmentPath(id) : "/shop/shipments" }}>
      {!parcel ? <EmptyState title={t(words.missing)} /> :
        isEditable(parcel) ? <ParcelForm key={id} parcel={parcel} /> : <EmptyState title={t(words.locked)} />}
    </Workspace>
  );
}
