"use client";

import { Money, SimulatedNote, When } from "@/components";
import {
  isOverdue, parcelsFor, payableParcels, payoutLineFor, payoutsFor, shopTotals,
  type Payout, type Shop,
} from "@/domain";
import { Button, Chips, EmptyState, GroupedList, Ltr, Row, StateIcon, Workspace, type LineGroup } from "@/ui";
import { Icon } from "@/ui/icons";
import { change, Office, useAction, useOffice } from "./common";
import { ParcelDetails } from "./ParcelDetails";
import { PayoutDetails, ShopDetails } from "./PayoutDetails";
import { batches, w } from "./strings";

export function SettlementsScreen() {
  return <Office roles={["owner", "finance", "payout_approver"]}><Settlements /></Office>;
}

export function useBatchLine() {
  const { shops, params, t } = useOffice();
  return (batch: Payout, onSelect: () => void) => {
    const shop = shops.find(s => s.id === batch.shopId);
    return {
      key: batch.id, title: shop ? t(shop.name) : <Ltr>{batch.shopId}</Ltr>,
      icon: <StateIcon shape={batch.status === "paid" ? "done" : batch.status === "rejected" ? "stopped" : batch.status === "approved" ? "third" : "empty"} />,
      note: <When at={batch.paidAt ?? batch.preparedAt} />,
      meta: [{ key: "count", value: <>{t(w.parcels)} {batch.lines.length}</>, width: 110 }],
      endNote: batch.reference ? <Ltr>{batch.reference}</Ltr> : t(batches[batch.status]),
      end: <Money agorot={batch.netAgorot} />, selected: params.get("payout") === batch.id, onSelect,
    };
  };
}

export function useShopLines() {
  const { state, actor, shops, params, t, now } = useOffice();
  const overdue = new Set(parcelsFor(state, actor).filter(p => isOverdue(p, state.settings, now)).map(p => p.shopId));
  return (due: boolean, choose: (s: Shop) => void) => shops.flatMap(shop => {
    if (due && !overdue.has(shop.id)) return [];
    const ready = payableParcels(state, actor, shop.id);
    const amount = due ? shopTotals(state, actor, shop.id, now)!.overdueAgorot
      : ready.reduce((sum, p) => sum + payoutLineFor(p).netAgorot, 0);
    return [{
      key: shop.id, icon: <Icon name="shop" />, title: t(shop.name),
      note: <>{t(w.ready)} {ready.length}</>,
      end: <Money agorot={amount} />, selected: params.get("shop") === shop.id,
      onSelect: () => choose(shop),
    }];
  });
}

const clear = { shop: null, payout: null, reject: null, parcel: null, line: null };

function Settlements() {
  const { state, actor, allowed, params, panel, shops, t, self } = useOffice();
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
    ...(finance ? [{ value: "ready", label: t(w.ready) }] : []),
    ...Object.entries(batches).map(([value, text]) => ({ value, label: t(text) })),
    ...(finance ? [{ value: "overdue", label: t(w.overdueAmount) }] : [])];
  const groups: LineGroup[] = [];
  const choose = (s: Shop) => change({ ...clear, shop: s.id });
  if (finance && (status === "all" || status === "ready")) {
    const lines = shopLines(false, choose);
    if (lines.length) groups.push({ key: "ready", title: t(w.ready), count: lines.length, lines });
  }
  for (const key of Object.keys(batches) as Payout["status"][]) {
    if (status !== "all" && status !== key) continue;
    const lines = payouts.filter(p => p.status === key && (!params.has("review") || p.preparedBy !== self.id))
      .reverse().map(p => makeBatch(p, () => change({ ...clear, payout: p.id })));
    if (lines.length) groups.push({ key, title: t(batches[key]), count: lines.length, lines });
  }
  if (finance && (status === "overdue" || status === "all")) {
    const lines = shopLines(true, s => change({ ...clear, shop: s.id, status: "overdue" }));
    if (lines.length) groups.push({ key: "overdue", title: t(w.overdue), count: lines.length, lines,
      action: allowed("sendOverdueNotices") && <Button variant="secondary" onClick={() =>
        submit({ type: "sendOverdueNotices" }, { confirm: { title: w.sendNotices,
          detail: <SimulatedNote>{t(w.simulatedMessages)}</SimulatedNote> } })}>
        {done && <Icon name="check" play />}{t(w.sendNotices)}
      </Button> });
  }
  return <Workspace title={t(w.settlements)} side={side}
    bar={<Chips label={t(w.status)} value={status} options={options} onChange={status => change({ ...clear, status, review: null })} />}>
    {feedback}
    <GroupedList label={t(w.settlements)} groups={groups} empty={<EmptyState
      title={t(status === "overdue" ? w.noOverdue : status === "ready" ? w.noShops : w.noPayouts)}
      action={status !== "all" && <Button variant="secondary" onClick={() => change({ ...clear, status: null, review: null })}>{t(w.clear)}</Button>} />} />
    {groups.some(group => group.key === "overdue") &&
      <Row className="px-4 py-2"><SimulatedNote>{t(w.simulatedMessages)}</SimulatedNote></Row>}
  </Workspace>;
}
