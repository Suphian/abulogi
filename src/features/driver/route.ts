import { balanceOf, nextStep, type Parcel, type RunView } from "@/domain";

export function stopPath(id: string) {
  return "/driver/stops/" + encodeURIComponent(id);
}

export function scanId(input: string) {
  const id = input.trim().toUpperCase().replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) % 16));
  return /^(ABU[ -]?)?\d+$/.test(id) ? "ABU-" + id.replace(/^ABU[ -]?/, "") : id;
}

export function ownParcel(parcel: Parcel, driverId: string) {
  return parcel.assignee?.kind === "driver" && parcel.assignee.userId === driverId;
}

// Driver reads omit receipts recorded by the office. Respect the domain's
// settled status even if only the first payment is visible to this driver.
export function outstanding(parcel: Parcel) {
  if (parcel.status === "delivered" && parcel.money !== "part_paid") return 0;
  return balanceOf(parcel).balanceAgorot;
}

export function canUpdate(parcel: Parcel) {
  return nextStep(parcel) !== "decide" && (parcel.status === "picked_up" || parcel.status === "out_for_delivery");
}

export function atHubNext(parcel: Parcel) {
  return nextStep(parcel) === "to_hub" ||
    (parcel.status === "attempt_failed" && parcel.holder.kind === "driver");
}

export function startable(parcel: Parcel) {
  const step = nextStep(parcel);
  return step === "start_delivery" || step === "to_hub";
}

// Direct a scan to the next handoff, even when the buyer's address is
// already visible during pickup. Closed and paused jobs have no route.
export function destination(parcel: Parcel) {
  const step = nextStep(parcel);
  if (atHubNext(parcel) || (step === "start_delivery" && parcel.holder.kind === "hub")) return "hub";
  if (step === "pick_up" || step === "hand_back") return "shop";
  if (step === "deliver" || step === "start_delivery") return "buyer";
  return null;
}

export function runSections(run: RunView, assigned: Parcel[]) {
  const pickups = run.pickups.map(({ shop, place, parcels }) => {
    const point = run.points.find(p => p.kind === "shop" && p.parcelIds.includes(parcels[0].id));
    const total = point?.parcelIds.length ?? parcels.length;
    return { shop, place, parcels, total, collected: total - parcels.length };
  });
  const toHub = [...run.deliveries.filter(atHubNext), ...assigned.filter(p =>
    p.status === "attempt_failed" && atHubNext(p))];
  const deliveries = run.deliveries.filter(p => !atHubNext(p));
  const returns = run.returns;
  const fromHub = [...deliveries, ...returns].filter(p => p.holder.kind === "hub" && startable(p));
  const done = run.doneToday.filter(p => !toHub.some(item => item.id === p.id));
  const grouped = new Set([
    ...pickups.flatMap(group => group.parcels), ...toHub, ...deliveries, ...returns, ...done,
  ].map(p => p.id));
  const holds = assigned.filter(p => !grouped.has(p.id) && (p.hold || nextStep(p) === "decide"));
  const other = assigned.filter(p => !grouped.has(p.id) && !holds.includes(p));
  return { pickups, toHub, deliveries, fromHub, returns, done, holds, other };
}

export type Sections = ReturnType<typeof runSections>;

// Keep hub arrivals and departures distinct. A parcel left at the hub may
// subsequently be assigned to a different driver.
export function nextVisit(run: RunView, sections: Sections) {
  const { pickups, toHub, fromHub, deliveries, returns } = sections;
  if (pickups.length) return { kind: "shop", parcels: pickups[0].parcels } as const;
  if (toHub.length) return { kind: "hub", parcels: toHub } as const;
  const parcel = deliveries[0] ?? returns[0];
  if (fromHub.length && (parcel?.holder.kind === "hub" ||
    run.points.some(p => p.state === "current" && p.kind === "hub"))) {
    return { kind: "depart", parcels: fromHub } as const;
  }
  return parcel ? { kind: "stop", parcels: [parcel] } as const : null;
}
