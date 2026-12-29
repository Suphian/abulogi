"use client";

import { Suspense } from "react";
import { Money, parcelLine, useParcelOptions } from "@/components";
import { isOverdue, parcelsFor, payableParcels, payoutsFor, shopsFor, shopTotals, statementCsv, type Payout } from "@/domain";
import { hasPayoutAccount } from "@/domain/signup";
import { formatDay, useLang } from "@/i18n";
import {
  Button, EmptyState, GroupedList, IconButton, Ltr, Skeleton, StateIcon, Tag, Workspace,
  type LineGroup, type WorkspaceProps,
} from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { BankDetails } from "./BankDetails";
import { downloadCsv } from "./download";
import { changeParams, useParcelPanel } from "./panels";
import { pendingAmount } from "./presentation";
import { PayoutDetails, refundLine } from "./PayoutDetails";
import { useShop } from "./shop";
import { words } from "./strings";
import { Totals } from "./Totals";

export function PayoutsScreen() {
  return <Suspense fallback={<Skeleton lines={5} />}><PayoutList /></Suspense>;
}

function PayoutList() {
  const { state, actor, shopId } = useShop();
  const { t, lang } = useLang();
  const desktop = useDesktop();
  const { side, select, params } = useParcelPanel();
  const options = useParcelOptions();
  const parcels = parcelsFor(state, actor).filter(p => p.shopId === shopId);
  const payouts = payoutsFor(state, actor).filter(p => p.shopId === shopId)
    .sort((a, b) => b.preparedAt.localeCompare(a.preparedAt));
  const totals = shopId && shopTotals(state, actor, shopId, options.now);
  const needsBank = shopsFor(state, actor).some(s => s.id === shopId && !hasPayoutAccount(s));
  const transfers = payouts.filter(item => item.status !== "paid");
  const history = payouts.filter(item => item.status === "paid");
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
    if (csv) downloadCsv(csv, "AbuLogi.csv");
  }

  function payoutRow(payout: Payout) {
    const paid = payout.status === "paid";
    return {
      key: payout.id, title: formatDay(payout.paidAt ?? payout.preparedAt, lang),
      note: payout.reference ? <Ltr>{payout.reference}</Ltr> : t(words[payout.status]),
      icon: <StateIcon label={t(words[payout.status])}
        shape={paid ? "done" : payout.status === "rejected" ? "stopped" : "empty"} />,
      end: paid && totals && history.length === 1 ? undefined : <Money agorot={payout.netAgorot} />,
      selected: payout.id === payoutId,
      onSelect: () => changeParams({ parcel: null, payout: payout.id }, true),
    };
  }

  const groups: LineGroup[] = [];
  const payable = new Set(shopId ? payableParcels(state, actor, shopId).map(p => p.id) : []);
  const pending = parcels.filter(p => payable.has(p.id) || p.entries.some(entry =>
    entry.stage !== "settled" && entry.stage !== "in_payout"));
  if (pending.length) {
    const overdue = new Set(pending.filter(p => totals && totals.overdueAgorot > 0 && isOverdue(p, state.settings, options.now)));
    pending.sort((a, b) => Number(overdue.has(b)) - Number(overdue.has(a)));
    groups.push({
      key: "pending", title: t(words.pending), count: pending.length,
      lines: pending.map(p => ({
        ...parcelLine(p, { ...options, ...select(p.id), shop: true }),
        key: p.id, note: <Ltr>{p.invoiceNumber}</Ltr>,
        end: <Money agorot={pendingAmount(p)} />,
        endNote: overdue.has(p) ? <Tag tone="bad">{t(words.overdue)}</Tag> : undefined,
      })),
    });
  }
  if (transfers.length) {
    groups.push({ key: "transfers", title: t(words.transfers), count: transfers.length,
      lines: transfers.map(payoutRow) });
  }
  const refunds = pending.flatMap(p => p.entries
    .filter(e => e.kind === "refund" && e.stage === "reconciled")
    .map(entry => refundLine(t(words.refund), entry, p.id, select(p.id))));
  if (refunds.length) {
    groups.push({ key: "refunds", title: t(words.includedRefunds), count: refunds.length,
      startsClosed: true, lines: refunds });
  }
  if (history.length) {
    groups.push({ key: "paid", title: t(words.paid), count: history.length,
      startsClosed: groups.length > 0 && selected?.status !== "paid",
      action: totals && <Money agorot={totals.paidAgorot} />, lines: history.map(payoutRow) });
  }
  return (
    <Workspace title={t(words.payouts)} side={side ?? payoutSide} actions={shopId && parcels.length > 0 && (desktop
      ? <Button variant={needsBank ? "secondary" : undefined} icon={<Icon name="download" />} onClick={download}>
          {t(words.statement)}
        </Button>
      : <IconButton icon={<Icon name="download" />} label={t(words.statement)} onClick={download} />
    )}>
      {desktop && needsBank && <BankDetails />}
      {totals && (groups.length > 0 || totals.owedAgorot !== 0) && <Totals totals={totals} />}
      {!desktop && needsBank && <BankDetails />}
      <GroupedList label={t(words.payouts)} groups={groups} empty={<EmptyState title={t(words.noPayouts)} />} />
    </Workspace>
  );
}
