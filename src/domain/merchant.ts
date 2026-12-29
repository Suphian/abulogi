import { active, shopOf } from "./access";
import { csv } from "./csv";
import { sayText } from "./demoText";
import { balanceOf } from "./money";
import { parcelFor, parcelsFor } from "./reads";
import { dayOf, isEditable, isOpen, mobile, nextInvoiceNumber, normalized } from "./rules";
import type { Actor, AppState, Parcel } from "./types";

function ownShop(state: AppState, actor: Actor) {
  const user = active(state, actor);
  return user && shopOf(state, user)?.id;
}

/** The invoice number AbuLogi gives the shop's next parcel. */
export function nextInvoiceFor(state: AppState, actor: Actor) {
  const shop = ownShop(state, actor);
  return shop ? nextInvoiceNumber(state.parcels, shop) : null;
}

export function shipmentGroups(state: AppState, actor: Actor, by: "routes" | "customers") {
  const shop = ownShop(state, actor);
  const groups = new Map<string, Parcel[]>();
  if (!shop) return [];
  for (const p of parcelsFor(state, actor)) {
    if (p.shopId !== shop || (by === "routes" && !isOpen(p))) continue;
    const { areaId, locality, phone, name } = p.buyer;
    const key = by === "routes" ? JSON.stringify([areaId, locality.en, locality.ar])
      : JSON.stringify([mobile(phone) ?? phone, name.trim().toLowerCase()]);
    const group = groups.get(key) ?? [];
    group.push(p);
    groups.set(key, group);
  }
  return Array.from(groups, ([key, parcels]) => ({
    key, parcels: parcels.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  })).sort((a, b) => b.parcels[0].createdAt.localeCompare(a.parcels[0].createdAt));
}

export function customersFor(state: AppState, actor: Actor, query = "") {
  const term = mobile(query) ?? normalized(query);
  // A match on a past shipment should still open the customer's full shop history.
  const all = shipmentGroups(state, actor, "customers")
    .filter(({ parcels }) => !term || parcels.some(({ buyer, id, invoiceNumber }) => [
      sayText(buyer.name, "en"), sayText(buyer.name, "ar"), buyer.locality.en, buyer.locality.ar,
      mobile(buyer.phone) ?? buyer.phone, id, invoiceNumber,
    ].some(field => normalized(field).includes(term))))
    .map(group => ({ ...group, latest: group.parcels[0] }));
  const active = all.flatMap(group => {
    const latest = group.parcels.find(isOpen);
    return latest ? [{ ...group, latest }] : [];
  }).sort((a, b) => b.latest.createdAt.localeCompare(a.latest.createdAt));
  return { all, active, repeat: all.filter(group => group.parcels.length > 1) };
}

export function inventoryFor(state: AppState, actor: Actor, editingId?: string) {
  const shop = ownShop(state, actor);
  // While editing, the same order can reuse the units already reserved for it.
  const parcel = editingId && parcelFor(state, actor, editingId);
  const reserved = parcel && parcel.shopId === shop && isEditable(parcel) ? parcel.stock : undefined;
  return (state.inventory ?? []).filter(i => shop && i.shopId === shop)
    .map(i => reserved?.sku === i.sku ? { ...i, quantity: i.quantity + reserved.quantity } : i)
    .sort((a, b) => a.quantity - a.threshold - (b.quantity - b.threshold) || a.sku.localeCompare(b.sku));
}

export function codFor(state: AppState, actor: Actor) {
  const shop = ownShop(state, actor);
  const open = parcelsFor(state, actor).flatMap(p => {
    if (!shop || p.shopId !== shop || p.payment !== "on_delivery") return [];
    const { balanceAgorot } = balanceOf(p);
    if (!balanceAgorot) return [];
    const paused = p.returnRequest || p.hold || p.status === "attempt_failed" ||
      p.buyerReply.state === "refused" || p.buyerReply.state === "reschedule_requested";
    const stage = p.status === "delivered" ? "remaining" : paused ? "paused" : "expected";
    return [{ id: p.id, invoice: p.invoiceNumber, stage, balanceAgorot }];
  });
  function group(stage: string) {
    const orders = open.filter(o => o.stage === stage);
    return { orders, total: orders.reduce((sum, o) => sum + o.balanceAgorot, 0) };
  }
  return { remaining: group("remaining"), expected: group("expected"), paused: group("paused") };
}

// Unknown prepaid invoice values are missing, not zero-value sales.
export function salesFor(state: AppState, actor: Actor, since: string, until?: string) {
  const shop = ownShop(state, actor);
  const days = new Map<string, number>();
  const orders = [];
  let prepaid = 0, paid = 0, refunds = 0, balance = 0, waived = 0, units = 0;
  let recorded = 0, prepaidTotal = 0, missingValues = 0;
  for (const p of parcelsFor(state, actor)) {
    if (!shop || p.shopId !== shop || p.status !== "delivered" || !p.deliveredAt) continue;
    const day = dayOf(new Date(p.deliveredAt));
    if (day < since || (until && day > until)) continue;
    days.set(day, (days.get(day) ?? 0) + 1);
    const b = balanceOf(p);
    const invoiceAgorot = p.payment === "prepaid" ? p.prepaidAgorot : p.amountDueAgorot;
    orders.push({ id: p.id, invoice: p.invoiceNumber, day, payment: p.payment, stock: p.stock, invoiceAgorot, ...b });
    if (invoiceAgorot === undefined) missingValues++;
    else recorded += invoiceAgorot;
    units += p.stock?.quantity ?? 0;
    if (p.payment === "prepaid") { prepaid++; prepaidTotal += p.prepaidAgorot ?? 0; continue; }
    paid += b.paidAgorot;
    refunds += b.refundedAgorot;
    balance += b.balanceAgorot;
    waived += b.waivedAgorot;
  }
  orders.sort((a, b) => b.day.localeCompare(a.day));
  return { count: orders.length, prepaid, paid, refunds, balance, waived, units, orders,
    recorded, prepaidTotal, missingValues,
    days: [...days].sort(([a], [b]) => b.localeCompare(a)) };
}

export function salesCsv(report: ReturnType<typeof salesFor>) {
  return csv([["Delivery date", "Parcel", "Invoice", "Payment", "Product code", "Units",
    "Collected ILS", "Refund ILS", "Waived ILS", "Balance ILS", "Net COD ILS", "Invoice value ILS"],
    ...report.orders.map(o => [o.day, o.id, o.invoice, o.payment, o.stock?.sku, o.stock?.quantity,
      ...[o.paidAgorot, o.refundedAgorot, o.waivedAgorot, o.balanceAgorot, o.paidAgorot - o.refundedAgorot]
        .map(amount => o.payment === "prepaid" ? undefined : (amount / 100).toFixed(2)),
      o.invoiceAgorot === undefined ? undefined : (o.invoiceAgorot / 100).toFixed(2)])]);
}
