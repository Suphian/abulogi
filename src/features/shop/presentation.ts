import { balanceOf, isEditable, payoutLineFor, type Parcel, type PayoutLine } from "@/domain";

export const filters = ["all", "problem", "returns", "waiting", "moving", "delivered"] as const;
export type Filter = typeof filters[number] | "returned";

export function shipmentFilter(path: string, value: string | null): Filter {
  if (path === "/shop/returns") return "returns";
  if (value === "returned") return value; // Old bookmarks for completed returns only.
  return filters.find(key => key === value) ?? "all";
}

export function shipmentQuery(filter: Filter, query: string) {
  const params = new URLSearchParams();
  if (filter !== "all") params.set("filter", filter);
  if (query) params.set("q", query);
  return params.size ? "?" + params : "";
}

export function filterHref(filter: Filter, query: string) {
  if (filter === "returns") return "/shop/returns" + shipmentQuery("all", query);
  return "/shop/shipments" + shipmentQuery(filter, query);
}

export function bucket(p: Parcel) {
  if (p.status === "returned" || p.status === "cancelled" || p.status === "delivered") return p.status;
  if (p.status === "returning") return "returning";
  if (p.returnRequest) return "returnAsked";
  if (p.buyerReply.state === "refused") return "refused";
  if (p.hold || p.status === "attempt_failed" || p.buyerReply.state === "reschedule_requested") return "problems";
  if (p.status === "submitted") return "check";
  if (p.status === "confirmed") return "pickup";
  return p.holder.kind === "hub" ? "hub" : "moving";
}

const attention = ["problems", "refused", "returnAsked", "returning"] as const;
const active = [...attention, "pickup", "check", "moving", "hub"] as const;
const finished = ["delivered", "returned", "cancelled"] as const;
const groups = {
  all: [...active, ...finished],
  waiting: ["pickup", "check"],
  moving: ["moving", "hub"],
  problem: attention,
  delivered: ["delivered"],
  returns: ["returnAsked", "returning", "returned"],
  returned: ["returned"],
} as const;

export function shipmentSections(parcels: Parcel[], filter: Filter, query: string, selected: string | null) {
  const byStatus = new Map<ReturnType<typeof bucket>, Parcel[]>();
  for (const parcel of parcels) {
    const key = bucket(parcel);
    const items = byStatus.get(key);
    if (items) items.push(parcel);
    else byStatus.set(key, [parcel]);
  }
  const foldHistory = filter === "all" && !query && active.some(key => byStatus.has(key));
  return groups[filter].flatMap(key => {
    const items = byStatus.get(key);
    if (!items) return [];
    const startsClosed = foldHistory && finished.some(item => item === key) && !items.some(p => p.id === selected);
    return [{ key, items, startsClosed }];
  });
}

export function pickupAvailable(parcel: Parcel) {
  return isEditable(parcel) && !parcel.pickupRequested;
}

export function parcelAmounts(parcel: Parcel) {
  const { dueAgorot, paidAgorot, refundedAgorot } = balanceOf(parcel);
  const back = parcel.status === "returning" || parcel.status === "returned";
  const fee = back ? parcel.returnFeeAgorot : parcel.status === "cancelled" ? 0 : parcel.feeAgorot;
  const amount = parcel.status === "delivered" ? paidAgorot - refundedAgorot :
    back || parcel.status === "cancelled" ? 0 : dueAgorot;
  return { back, fee, net: amount - fee };
}

// A payment can still be with the driver when a second payment or a refund
// reaches finance. Show both on the pending line, excluding earlier batches.
export function pendingAmount(parcel: Parcel) {
  const ready = payoutLineFor(parcel);
  const inTransit = parcel.entries.filter(entry =>
    entry.stage === "held" || entry.stage === "handed_over" || entry.stage === "short");
  return inTransit.reduce((net, entry) => net + entry.amountAgorot, ready.netAgorot);
}

// Only entries included in this batch count. A later refund belongs on a different statement.
export function payoutBreakdown(lines: PayoutLine[], parcels: Parcel[]) {
  const included = new Set(lines.flatMap(line => line.entryIds));
  const refunds = parcels.flatMap(parcel => parcel.entries
    .filter(entry => entry.kind === "refund" && included.has(entry.id))
    .map(entry => ({ parcelId: parcel.id, entry })));
  const collected = lines.reduce((sum, line) => sum + line.collectedAgorot, 0)
    + refunds.reduce((sum, { entry }) => sum + entry.amountAgorot, 0);
  return { collected, refunds };
}
