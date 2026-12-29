"use client";

import { Money, parcelLine, useParcelOptions } from "@/components";
import {
  balanceOf, moneyLedger, parcelsFor, matchedShares, payoutsFor, remittancesFor, type Parcel,
} from "@/domain";
import { balanceFollowUpsFor, followUpStages } from "@/domain/balanceFollowUps";
import { formatDay, ledgerKind } from "@/i18n";
import { EmptyState, GroupedList, Ltr, StateIcon, type LineGroup, type WorkspaceProps } from "@/ui";
import { followUp as f } from "./balances/strings";
import { change, Missing, useOffice } from "./common";
import { useHandoverLine } from "./Handover";
import { OfficeWorkspace as Workspace } from "./OfficeWorkspace";
import { useBatchLine, useShopLines } from "./SettlementsScreen";
import { places, w } from "./strings";

export function PlaceRows({ place, side }: { place: string; side: WorkspaceProps["side"] }) {
  const { t, state, actor, params, allowed, now, lang } = useOffice();
  const options = useParcelOptions();
  const batchLine = useBatchLine();
  const handoverLine = useHandoverLine();
  const shopLines = useShopLines();
  const label = place === "overdue" ? w.overdue : Object.hasOwn(places, place) && places[place as keyof typeof places];
  const back = { href: "/office/money", label: t(w.back) };
  if (!label) return <Workspace title={t(w.money)} back={back}><Missing /></Workspace>;
  const title = t(label);
  const parcels = parcelsFor(state, actor);
  const open = (values: Record<string, string>) => change({
    parcel: null, shop: null, line: null, payout: null, handover: null, action: null, ...values,
  });
  function parcelAmount(parcel: Parcel, amount: number) {
    return { key: parcel.id, ...parcelLine(parcel, { ...options, selected: params.get("parcel") === parcel.id,
      onSelect: () => open({ parcel: parcel.id }) }), end: <Money agorot={amount} /> };
  }
  if (place === "buyersStillOweAgorot" && allowed("assignBalance")) {
    const balances = balanceFollowUpsFor(state, actor, now);
    const byId = new Map(parcels.map(p => [p.id, p]));
    const groups = followUpStages.flatMap(stage => {
      const lines = balances.filter(item => item.stage === stage).map(item => {
        const parcel = byId.get(item.parcelId)!;
        // Keep the parcel number and the collector visible even on a narrow phone.
        return {
          ...parcelAmount(parcel, item.balanceAgorot), id: undefined, person: undefined,
          title: <><Ltr>{item.parcelId}</Ltr>{t(f.separator)}<bdi>{item.person ? t(item.person.name) : t(f.unassigned)}</bdi></>,
          endNote: item.dueDay && formatDay(item.dueDay, lang),
        };
      });
      return lines.length ? [{ key: stage, title: t(f[stage]), count: lines.length, lines }] : [];
    });
    return <Workspace title={t(f.title)} side={side} back={back}>
      <GroupedList label={t(f.title)} groups={groups} empty={<EmptyState title={t(w.noTasks)} />} />
    </Workspace>;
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
    case "driverOwedAgorot":
      lines = remittancesFor(state, actor).filter(r => r.driverOwedAgorot && !r.driverPaid)
        .map(r => handoverLine(r, () => open({ handover: r.id }), place));
      break;
    case "feesEarnedAgorot":
    case "driverEarningsAgorot":
      lines = parcels.flatMap(p => {
        const shares = matchedShares(p);
        const amount = place === "feesEarnedAgorot" ? shares.serviceFeeAgorot : shares.feeAgorot;
        return amount ? [parcelAmount(p, amount)] : [];
      });
      break;
    default: {
      lines = moneyLedger(state, actor).filter(r => r.kind === "refund").map(row => ({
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
