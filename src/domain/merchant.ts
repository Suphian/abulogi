import { active, shopOf } from "./access";
import { balanceOf } from "./money";
import { parcelsFor } from "./reads";
import { dayOf } from "./rules";
import type { Actor, AppState } from "./types";

function ownShop(state: AppState, actor: Actor) {
  const user = active(state, actor);
  return user && shopOf(state, user)?.id;
}

export function inventoryFor(state: AppState, actor: Actor) {
  const shop = ownShop(state, actor);
  return (state.inventory ?? []).filter(i => shop && i.shopId === shop)
    .sort((a, b) => a.quantity - a.threshold - (b.quantity - b.threshold) || a.sku.localeCompare(b.sku));
}

// Prepaid invoices have no recorded order value. Count them separately.
export function salesFor(state: AppState, actor: Actor, since: string) {
  const shop = ownShop(state, actor);
  const days = new Map<string, number>();
  let prepaid = 0, paid = 0, refunds = 0, balance = 0, count = 0;
  for (const p of parcelsFor(state, actor)) {
    if (!shop || p.shopId !== shop || p.status !== "delivered" || !p.deliveredAt) continue;
    const day = dayOf(new Date(p.deliveredAt));
    if (day < since) continue;
    days.set(day, (days.get(day) ?? 0) + 1);
    count++;
    if (p.payment === "prepaid") { prepaid++; continue; }
    const b = balanceOf(p);
    paid += b.paidAgorot;
    refunds += b.refundedAgorot;
    balance += b.balanceAgorot;
  }
  return { count, prepaid, paid, refunds, balance, days: [...days].sort(([a], [b]) => b.localeCompare(a)) };
}
