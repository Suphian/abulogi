"use client";

import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { exceptionsFor, parcelFor } from "@/domain";
import { EmptyState } from "@/ui";
import { ParcelPanel } from "./ParcelPanel";
import { navigate, useDispatch } from "./shared";
import { s } from "./strings";

export function useListPanel() {
  const { state, actor, now, t } = useDispatch();
  const params = useSearchParams();
  const id = params.get("parcel");
  const parcel = id && parcelFor(state, actor, id);
  const exceptions = useMemo(() => exceptionsFor(state, actor, now), [state, actor, now]);
  const late = useMemo(() => new Set(exceptions.filter(i => i.kind === "late").map(i => i.parcel.id)), [exceptions]);
  const side = id ? {
    title: t(s.parcel) + " " + id, inlineTitle: !!parcel, closeLabel: t(s.close), onClose: () => navigate({ parcel: null }, true),
    children: parcel ? <ParcelPanel key={id} parcel={parcel} /> : <EmptyState title={t(s.missing)} />,
  } : undefined;
  function interaction(parcelId: string) {
    return { onSelect: () => navigate({ parcel: parcelId }), selected: parcelId === id, late: late.has(parcelId) };
  }
  return { side, interaction, exceptions, params };
}
