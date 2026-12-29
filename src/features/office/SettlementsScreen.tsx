"use client";

import { Money, SimulatedNote, When } from "@/components";
import { useWorkspaceMenu } from "@/components/Shell";
import {
  parcelsFor, payableParcels, payoutLineFor, payoutsFor,
  type Payout, type Shop,
} from "@/domain";
import { overdueByShop } from "@/domain/money";
import { plural } from "@/i18n";
import { Button, EmptyState, GroupedList, Ltr, StateIcon, type LineGroup } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { ResponsiveFilter } from "@/ui/responsive-filter";
import { change, Office, useAction, useOffice } from "./common";
import { OfficeWorkspace as Workspace } from "./OfficeWorkspace";
import { ParcelDetails } from "./ParcelDetails";
import { PayoutDetails, ShopDetails } from "./PayoutDetails";
import { batches, parcelCount, w } from "./strings";

export function SettlementsScreen() {
  return <Office roles={["owner", "finance", "payout_approver"]}><Settlements /></Office>;
}

export function useBatchLine() {
  const { shops, params, t, lang } = useOffice();
  return (batch: Payout, onSelect: () => void, grouped = false) => {
    const shop = shops.find(s => s.id === batch.shopId);
    return {
      key: batch.id, title: shop ? t(shop.name) : <Ltr>{batch.shopId}</Ltr>,
      icon: <StateIcon shape={batch.status === "paid" ? "done" : batch.status === "rejected" ? "stopped" : batch.status === "approved" ? "third" : "empty"} />,
      note: <When at={batch.paidAt ?? batch.preparedAt} />,
      meta: [{ key: "count", value: plural(batch.lines.length, parcelCount, lang), width: 110 }],
      endNote: batch.reference ? <Ltr>{batch.reference}</Ltr> : grouped ? null : t(batches[batch.status]),
      end: <Money agorot={batch.netAgorot} />, selected: params.get("payout") === batch.id, onSelect,
    };
  };
}

export function useShopLines() {
  const { state, actor, shops, params, t, lang, now } = useOffice();
  const overdue = overdueByShop(parcelsFor(state, actor), state.settings, now);
  return (due: boolean, choose: (s: Shop) => void) => shops.flatMap(shop => {
    if (due && !overdue.has(shop.id)) return [];
    const ready = payableParcels(state, actor, shop.id);
    const amount = due ? overdue.get(shop.id)!.amountAgorot
      : ready.reduce((sum, p) => sum + payoutLineFor(p).netAgorot, 0);
    const line = {
      key: shop.id, icon: <Icon name="shop" />, title: t(shop.name),
      note: !due && ready.length > 0 ? plural(ready.length, parcelCount, lang) : null,
      end: <Money agorot={amount} />, selected: params.get("shop") === shop.id,
      onSelect: () => choose(shop),
    };
    return [{ line, amount, count: ready.length }];
  });
}

const clear = { shop: null, payout: null, reject: null, parcel: null, line: null };

function Settlements() {
  const { state, actor, allowed, params, panel, shops, t, self } = useOffice();
  const { tasks } = useWorkspaceMenu();
  const desktop = useDesktop();
  const { submit, feedback, done } = useAction();
  const makeBatch = useBatchLine();
  const shopLines = useShopLines();
  const finance = allowed("preparePayout");
  const status = params.get("status") || "all";
  const id = params.get("payout");
  const parcel = params.get("parcel");
  const shop = params.get("shop");
  const payouts = payoutsFor(state, actor);
  const close = () => change(clear, true);
  const side = parcel !== null ? panel(parcel, t(w.parcel), <ParcelDetails id={parcel} />, () => change({ parcel: null }, true))
    : id !== null ? panel(id, t(w.payout), <PayoutDetails editable batch={payouts.find(p => p.id === id)} />, close)
    : finance && shop !== null ? panel(shop, t(w.shop), <ShopDetails editable shop={shops.find(s => s.id === shop)} />, close)
    : undefined;
  const options = [{ value: "all", label: t(w.all) },
    ...(finance ? [{ value: "overdue", label: t(w.overdueAmount) }, { value: "ready", label: t(w.ready) }] : []),
    ...Object.entries(batches).map(([value, text]) => ({ value, label: t(text) }))];
  const groups: LineGroup[] = [];
  const history: LineGroup[] = [];
  for (const key of Object.keys(batches) as Payout["status"][]) {
    if (status !== "all" && status !== key) continue;
    const lines = payouts.filter(p => p.status === key && (!params.has("review") || p.preparedBy !== self.id))
      .reverse().map(p => makeBatch(p, () => change({ ...clear, payout: p.id }), true));
    if (!lines.length) continue;
    const waiting = (key === "prepared" && tasks?.approveQueue) || (key === "approved" && tasks?.sendQueue);
    const secondary = status === "all" && !waiting;
    const title = key === "prepared" && waiting === lines.length ? w.approveQueue :
      key === "approved" && waiting ? w.sendQueue : batches[key];
    const target = secondary ? history : groups;
    target.push({ key, title: t(title), count: lines.length, lines,
      startsClosed: secondary && !lines.some(line => line.selected) });
  }
  if (finance && (status === "all" || status === "ready")) {
    const stores = shopLines(false, s => change({ ...clear, shop: s.id }));
    const ready = stores.filter(s => s.amount > 0).map(s => s.line);
    if (ready.length) groups.push({ key: "ready", title: t(w.prepareQueue), count: ready.length, lines: ready });
    // Shops with no positive balance still have downloadable statements.
    const others = stores.filter(s => s.amount <= 0).map(s => s.line);
    if (others.length && status === "all") history.push({
      key: "other", title: t(w.otherShops), count: others.length, lines: others,
      startsClosed: !others.some(line => line.selected),
    });
  }
  if (finance && (status === "overdue" || status === "all")) {
    const lines = shopLines(true, s => change({ ...clear, shop: s.id, status: "overdue" })).map(s => s.line);
    if (lines.length) groups.unshift({ key: "overdue", title: t(w.overdue), count: lines.length, lines,
      action: allowed("sendOverdueNotices") && <Button variant="secondary" onClick={() =>
        submit({ type: "sendOverdueNotices" }, { confirm: { title: w.sendNotices,
          detail: <SimulatedNote>{t(w.simulatedMessages)}</SimulatedNote> } })}>
        {done && <Icon name="check" play />}{t(w.notify)}
      </Button> });
  }
  const filter = <ResponsiveFilter label={t(w.status)} value={status} options={options}
    onChange={status => change({ ...clear, status, review: null })} />;
  return <Workspace title={t(w.settlements)} side={side} actions={!desktop && filter} bar={desktop && filter}>
    {feedback}
    <GroupedList key={status} label={t(w.settlements)} groups={[...groups, ...history]} empty={<EmptyState
      title={t(status === "overdue" ? w.noOverdue : status === "ready" ? w.noReady : w.noPayouts)}
      action={status !== "all" && <Button variant="secondary" onClick={() => change({ ...clear, status: null, review: null })}>{t(w.clear)}</Button>} />} />
  </Workspace>;
}
