import { active, shopOf } from "./access";
import { csv, shekels } from "./csv";
import { sayText } from "./demoText";
import { buyerKey } from "./identity";
import { balanceOf, itemDue, sharesFor } from "./money";
import { phoneMatches } from "./phone";
import { parcelsFor } from "./reads";
import { dayOf, isOpen, nextInvoiceNumber, normalized } from "./rules";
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

function shipmentGroups(state: AppState, actor: Actor) {
  const shop = ownShop(state, actor);
  const groups = new Map<string, Parcel[]>();
  if (!shop) return [];
  for (const p of parcelsFor(state, actor)) {
    if (p.shopId !== shop) continue;
    const key = JSON.stringify([buyerKey(p.buyer), p.buyer.name.trim().toLowerCase()]);
    const group = groups.get(key) ?? [];
    group.push(p);
    groups.set(key, group);
  }
  return Array.from(groups, ([key, parcels]) => ({
    key, parcels: parcels.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  })).sort((a, b) => b.parcels[0].createdAt.localeCompare(a.parcels[0].createdAt));
}

export function customersFor(state: AppState, actor: Actor, query = "") {
  const term = normalized(query);
  // A match on a past shipment should still open the customer's full shop history.
  const all = shipmentGroups(state, actor)
    .filter(({ parcels }) => !term || parcels.some(({ buyer, id, invoiceNumber }) => [
      sayText(buyer.name, "en"), sayText(buyer.name, "ar"), buyer.locality.en, buyer.locality.ar,
      buyer.email, id, invoiceNumber,
    ].some(field => field && normalized(field).includes(term)) || phoneMatches(query, buyer.phone, buyer.whatsapp)))
    .map(group => ({ ...group, latest: group.parcels[0] }));
  const active = all.flatMap(group => {
    const latest = group.parcels.find(isOpen);
    return latest ? [{ ...group, latest }] : [];
  }).sort((a, b) => b.latest.createdAt.localeCompare(a.latest.createdAt));
  return { all, active, repeat: all.filter(group => group.parcels.length > 1) };
}

export function codFor(state: AppState, actor: Actor) {
  const shop = ownShop(state, actor);
  const open = parcelsFor(state, actor).flatMap(p => {
    if (!shop || p.shopId !== shop) return [];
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
  let prepaid = 0, paid = 0, refunds = 0, balance = 0, waived = 0;
  let driverFees = 0, serviceFees = 0, net = 0;
  let recorded = 0, prepaidTotal = 0, missingValues = 0;
  for (const p of parcelsFor(state, actor)) {
    if (!shop || p.shopId !== shop || p.status !== "delivered" || !p.deliveredAt) continue;
    const day = dayOf(new Date(p.deliveredAt));
    if (day < since || (until && day > until)) continue;
    days.set(day, (days.get(day) ?? 0) + 1);
    const b = balanceOf(p);
    const invoiceAgorot = p.payment === "prepaid" ? p.prepaidAgorot : itemDue(p);
    const shares = sharesFor(p);
    driverFees += shares.feeAgorot;
    serviceFees += shares.serviceFeeAgorot;
    net += shares.netAgorot;
    orders.push({ id: p.id, invoice: p.invoiceNumber, day, payment: p.payment, invoiceAgorot, ...b, ...shares });
    if (invoiceAgorot === undefined) missingValues++;
    else recorded += invoiceAgorot;
    if (p.payment === "prepaid") { prepaid++; prepaidTotal += p.prepaidAgorot ?? 0; }
    paid += b.paidAgorot;
    refunds += b.refundedAgorot;
    balance += b.balanceAgorot;
    waived += b.waivedAgorot;
  }
  orders.sort((a, b) => b.day.localeCompare(a.day));
  return { count: orders.length, prepaid, paid, refunds, balance, waived, orders,
    recorded, prepaidTotal, missingValues, driverFees, serviceFees, net,
    days: [...days].sort(([a], [b]) => b.localeCompare(a)) };
}

export function salesCsv(report: ReturnType<typeof salesFor>) {
  return csv([["Delivery date", "Parcel", "Invoice", "Payment",
    "Collected ILS", "Refund ILS", "Waived ILS", "Balance ILS", "Net COD ILS", "Invoice value ILS",
    "Driver ILS", "AbuLogi ILS", "Shop ILS"],
    ...report.orders.map(o => [o.day, o.id, o.invoice, o.payment,
      ...[o.paidAgorot, o.refundedAgorot, o.waivedAgorot, o.balanceAgorot, o.paidAgorot - o.refundedAgorot]
        .map(shekels),
      o.invoiceAgorot === undefined ? undefined : shekels(o.invoiceAgorot),
      ...[o.feeAgorot, o.serviceFeeAgorot, o.netAgorot].map(shekels)])]);
}
