import type { BoardStatus, Parcel, PayoutLine } from "@/domain";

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

export function bucket(p: Parcel, board?: BoardStatus | null) {
  if (p.status === "returned" || p.status === "cancelled" || p.status === "delivered") return p.status;
  if (p.status === "returning") return "returning";
  if (p.returnRequest) return "returnAsked";
  if (p.buyerReply.state === "refused") return "refused";
  if (p.hold || p.status === "attempt_failed" || p.buyerReply.state === "reschedule_requested") return "problems";
  if (p.status === "submitted") return board?.state === "no_takers" ? "noTakers" : "finding";
  if (p.status === "confirmed") return "pickup";
  if (p.status === "picked_up") return "collectedAtShop";
  return "moving";
}

const attention = ["problems", "refused", "returnAsked", "returning"] as const;
const waiting = ["finding", "pickup"] as const;
const moving = ["collectedAtShop", "moving"] as const;
const active = ["noTakers", ...attention, ...waiting, ...moving] as const;
const finished = ["delivered", "returned", "cancelled"] as const;
const groups = {
  all: [...active, ...finished],
  waiting: ["noTakers", ...waiting], moving,
  problem: ["noTakers", ...attention],
  delivered: ["delivered"],
  returns: ["returnAsked", "returning", "returned"],
  returned: ["returned"],
} as const;

export function shipmentSections(parcels: Parcel[], filter: Filter, query: string, selected: string | null,
  boards?: ReadonlyMap<string, BoardStatus | null>) {
  const byStatus = new Map<ReturnType<typeof bucket>, Parcel[]>();
  for (const parcel of parcels) {
    const key = bucket(parcel, boards?.get(parcel.id));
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

export { shipmentAmounts as parcelAmounts, pendingAmount } from "@/domain";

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
