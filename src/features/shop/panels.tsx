"use client";

import { useSearchParams } from "next/navigation";
import { useLang } from "@/i18n";
import { EmptyState, type WorkspaceProps } from "@/ui";
import { ShipmentDetails } from "./ShipmentDetails";
import { useShop } from "./shop";
import { words } from "./strings";

export function changeParams(changes: Record<string, string | null>, push = false) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(changes)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (url.href === window.location.href) return;
  if (push) window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

export function useParcelPanel() {
  const params = useSearchParams();
  const { t } = useLang();
  const { find } = useShop();
  const id = params.get("parcel");
  const parcel = id && find(id);
  const side: WorkspaceProps["side"] = id === null ? undefined : {
    title: parcel ? `\u2066${parcel.id}\u2069` : t(words.missing),
    closeLabel: t(words.back),
    onClose: () => changeParams({ parcel: null }),
    children: parcel ? <ShipmentDetails key={parcel.id} parcel={parcel} panel /> :
      <EmptyState title={t(words.missing)} />,
  };

  return {
    side, params,
    select: (parcelId: string) => ({
      selected: parcelId === id,
      onSelect: () => changeParams({ parcel: parcelId }, true),
    }),
  };
}
