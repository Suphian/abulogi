"use client";

import { Money, parcelLine, useParcelOptions } from "@/components";
import {
  balanceOf, moneyLedger, parcelsFor, payableParcels, payoutsFor, remittancesFor, type Parcel,
} from "@/domain";
import { ledgerKind } from "@/i18n";
import { EmptyState, GroupedList, Ltr, StateIcon, type LineGroup, type WorkspaceProps } from "@/ui";
import { change, Missing, useOffice } from "./common";
import { useHandoverLine } from "./Handover";
import { OfficeWorkspace as Workspace } from "./OfficeWorkspace";
import { useBatchLine, useShopLines } from "./SettlementsScreen";
import { places, w } from "./strings";

export function PlaceRows({ place, side }: { place: string; side: WorkspaceProps["side"] }) {
  const { t, shops, state, actor, params } = useOffice();
  const options = useParcelOptions();
  const batchLine = useBatchLine();
  const handoverLine = useHandoverLine();
  const shopLines = useShopLines();
  const label = place === "overdue" ? w.overdue : Object.hasOwn(places, place) && places[place as keyof typeof places];
  const back = { href: "/office/money", label: t(w.back) };
  if (!label) return <Workspace title={t(w.money)} back={back}><Missing /></Workspace>;
  const title = t(label);
  const payable = new Set(shops.flatMap(s => payableParcels(state, actor, s.id).map(p => p.id)));
  const parcels = parcelsFor(state, actor);
  const open = (values: Record<string, string>) => change({
    parcel: null, shop: null, line: null, payout: null, handover: null, action: null, ...values,
  });
  function parcelAmount(parcel: Parcel, amount: number) {
    return { key: parcel.id, ...parcelLine(parcel, { ...options, selected: params.get("parcel") === parcel.id,
      onSelect: () => open({ parcel: parcel.id }) }), end: <Money agorot={amount} /> };
  }
  let lines: LineGroup["lines"];
  switch (place) {
    case "buyersStillOweAgorot":
      lines = parcels.filter(p => p.status === "delivered" && balanceOf(p).balanceAgorot)
        .map(p => parcelAmount(p, balanceOf(p).balanceAgorot));
      break;
    case "withDriversAgorot":
    case "withCarrierAgorot":
      lines = parcels.flatMap(p => {
        const entries = p.entries.filter(e => e.stage === "held" &&
          (place === "withCarrierAgorot" ? e.by === "carrier" : e.by !== "carrier" && e.method === "cash"));
        return entries.length ? [parcelAmount(p, entries.reduce((sum, e) => sum + e.amountAgorot, 0))] : [];
      });
      break;
    case "waitingForMatchAgorot":
    case "shortAgorot":
      lines = remittancesFor(state, actor).filter(r => r.status === "short" ||
        (place === "waitingForMatchAgorot" && r.status === "submitted"))
        .map(r => handoverLine(r, () => open({ handover: r.id }), place));
      // Electronic payments wait for the bank from the moment they are made.
      if (place === "waitingForMatchAgorot") lines = [...lines, ...parcels.flatMap(p => {
        const entries = p.entries.filter(e => e.stage === "held" && e.by !== "carrier" && e.method === "electronic");
        return entries.length ? [parcelAmount(p, entries.reduce((sum, e) => sum + e.amountAgorot, 0))] : [];
      })];
      break;
    case "overdue":
    case "readyForShopsAgorot":
      lines = shopLines(place === "overdue", shop => open({ shop: shop.id }))
        .filter(s => place === "overdue" || s.count > 0).map(s => s.line);
      break;
    case "inPayoutsAgorot":
    case "paidToShopsAgorot":
      lines = payoutsFor(state, actor).filter(p => place === "paidToShopsAgorot" ? p.status === "paid"
        : p.status === "prepared" || p.status === "approved").map(p => batchLine(p, () => open({ payout: p.id })));
      break;
    default: {
      const charged = new Set(parcels.filter(p => p.feePayoutId || payable.has(p.id)).map(p => p.id));
      lines = moneyLedger(state, actor).filter(r => place === "refundedAgorot" ? r.kind === "refund" :
        r.kind === "fee" && charged.has(r.parcelId!)).map(row => ({
          key: row.id, icon: <StateIcon shape={row.kind === "refund" ? "back" : "closed"} />,
          title: <Ltr>{row.parcelId}</Ltr>, note: t(ledgerKind[row.kind]), endNote: row.number && <Ltr>{row.number}</Ltr>,
          end: <Money agorot={Math.abs(row.amountAgorot)} />, selected: params.get("parcel") === row.parcelId,
          onSelect: () => open({ parcel: row.parcelId! }),
        }));
    }
  }
  return <Workspace title={t(w.money)} side={side} back={back}>
    <GroupedList label={title} groups={lines.length ? [{ key: place, title, count: lines.length, lines }] : []}
      empty={<EmptyState title={title} detail={t(w.empty)} />} />
  </Workspace>;
}
