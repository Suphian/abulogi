"use client";

import { Suspense } from "react";
import { Money, parcelLine, useParcelOptions } from "@/components";
import { isOverdue, parcelsFor, payableParcels, payoutLineFor, payoutsFor, statementCsv, type Payout } from "@/domain";
import { formatDay, useLang } from "@/i18n";
import {
  Button, EmptyState, GroupedList, Ltr, Skeleton, StateIcon, Tag, Workspace,
  type LineGroup, type WorkspaceProps,
} from "@/ui";
import { Icon } from "@/ui/icons";
import { changeParams, useParcelPanel } from "./panels";
import { parcelAmounts } from "./presentation";
import { PayoutDetails, RefundLine } from "./PayoutDetails";
import { useShop } from "./shop";
import { words } from "./strings";
import { Totals } from "./Totals";

export function PayoutsScreen() {
  return <Suspense fallback={<Skeleton lines={5} />}><PayoutList /></Suspense>;
}

function PayoutList() {
  const { state, actor, shopId } = useShop();
  const { t, lang } = useLang();
  const { side, select, params } = useParcelPanel();
  const options = useParcelOptions();
  const parcels = parcelsFor(state, actor).filter(p => p.shopId === shopId);
  const payouts = payoutsFor(state, actor).filter(p => p.shopId === shopId)
    .sort((a, b) => b.preparedAt.localeCompare(a.preparedAt));
  const payoutId = params.get("payout");
  const selected = payouts.find(p => p.id === payoutId);
  const payoutSide: WorkspaceProps["side"] = payoutId === null ? undefined : {
    title: t(words.payout), closeLabel: t(words.back),
    onClose: () => changeParams({ payout: null }),
    children: selected ? <PayoutDetails key={selected.id} payout={selected} parcels={parcels} select={select} />
      : <EmptyState title={t(words.missingPayout)} />,
  };

  function download() {
    const csv = shopId && statementCsv(state, actor, shopId);
    if (!csv) return;
    const href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = href;
    link.download = "AbuLogi.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 30000);
  }

  function payoutRow(payout: Payout) {
    const paid = payout.status === "paid";
    return {
      key: payout.id, title: formatDay(payout.paidAt ?? payout.preparedAt, lang),
      note: payout.reference ? <Ltr>{payout.reference}</Ltr> : t(words[payout.status]),
      icon: <StateIcon shape={paid ? "done" : payout.status === "rejected" ? "stopped" : "empty"} />,
      end: <Money agorot={payout.netAgorot} />, selected: payout.id === payoutId,
      onSelect: () => changeParams({ parcel: null, payout: payout.id }, true),
    };
  }

  const groups: LineGroup[] = [];
  if (payouts.length) {
    groups.push({ key: "payouts", title: t(words.payouts), count: payouts.length, lines: payouts.map(payoutRow) });
  }
  const payable = new Set(shopId ? payableParcels(state, actor, shopId).map(p => p.id) : []);
  const pending = parcels.filter(p => payable.has(p.id) || p.entries.some(entry =>
    entry.stage !== "settled" && entry.stage !== "in_payout"));
  if (pending.length) {
    groups.push({
      key: "pending", title: t(words.pending), count: pending.length,
      lines: pending.map(p => {
        const overdue = isOverdue(p, state.settings, options.now);
        return {
          ...parcelLine(p, { ...options, ...select(p.id), shop: true }),
          key: p.id, note: <Ltr>{p.invoiceNumber}</Ltr>,
          end: <Money agorot={payable.has(p.id) ? payoutLineFor(p).netAgorot : parcelAmounts(p).net} />,
          endNote: overdue ? <TextOverdue /> : undefined,
        };
      }),
    });
  }
  return (
    <Workspace title={t(words.payouts)} side={side ?? payoutSide} actions={shopId && parcels.length > 0 && (
      <Button icon={<Icon name="download" />} onClick={download}>{t(words.statement)}</Button>
    )}>
      <Totals />
      <GroupedList label={t(words.payouts)} groups={groups} empty={<EmptyState title={t(words.noPayouts)} />} />
      {pending.flatMap(p => p.entries.filter(e => e.kind === "refund" && e.stage === "reconciled")
        .map(entry => <RefundLine key={entry.id} parcelId={p.id} entry={entry} {...select(p.id)} />))}
    </Workspace>
  );
}

function TextOverdue() {
  const { t } = useLang();
  return <Tag tone="bad">{t(words.overdue)}</Tag>;
}
