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

export function startable(parcel: Parcel) {
  return nextStep(parcel) === "start_delivery";
}

// Direct a scan to the next handoff, even when the buyer's address is
// already visible during pickup. Closed and paused jobs have no route.
export function destination(parcel: Parcel) {
  const step = nextStep(parcel);
  if (step === "pick_up" || step === "hand_back") return "shop";
  if (step === "deliver" || step === "start_delivery") return "buyer";
  return null;
}

export function runSections(run: RunView, assigned: Parcel[]) {
  const pickups = run.pickups.map(({ shop, place, parcels }) => {
    const point = run.points.find(p => p.kind === "shop" && p.parcelIds.includes(parcels[0].id));
    // Only count packages still on this pickup, excluding earlier deliveries at the same shop.
    const collected = run.deliveries.filter(p => p.status === "picked_up" && !p.retryUsed &&
      point?.parcelIds.includes(p.id)).length;
    const total = parcels.length + collected;
    return { shop, place, parcels, total, collected };
  });
  const { deliveries, returns, doneToday: done } = run;
  const dropoffs = new Map([...deliveries, ...returns].map(p => [p.id, p]));
  // Keep consecutive deliveries selectable together, without moving a later pickup ahead of them.
  const route: (typeof pickups[number] | { parcels: Parcel[] })[] = [];
  const numbers = new Map<string, number>();
  let pickup = 0, number = 0;
  for (const point of run.points) {
    if (point.doneAt) continue;
    // A delivery still awaiting collection has a place in the route even
    // though only its pickup is actionable in the list.
    number++;
    if (point.kind === "shop") {
      const visit = pickups[pickup++];
      for (const p of visit.parcels) numbers.set(p.id, number);
      route.push(visit);
      continue;
    }
    const parcel = dropoffs.get(point.parcelIds[0]);
    if (!parcel) continue;
    numbers.set(parcel.id, number);
    const last = route.at(-1);
    if (last && !("shop" in last)) last.parcels.push(parcel);
    else route.push({ parcels: [parcel] });
  }
  const grouped = new Set([...route.flatMap(group => group.parcels), ...done].map(p => p.id));
  const holds = assigned.filter(p => !grouped.has(p.id) && (p.hold || nextStep(p) === "decide"));
  const other = assigned.filter(p => !grouped.has(p.id) && !holds.includes(p));
  return { pickups, deliveries, returns, route, numbers, done, holds, other };
}

export type Sections = ReturnType<typeof runSections>;

/** Current stops, holds and scheduled pickups are all work the driver already has. */
export function activeJobs(sections: Sections) {
  const active = [...sections.route.flatMap(group => group.parcels), ...sections.holds,
    ...sections.other.filter(parcel => parcel.status === "confirmed")];
  return new Set(active.map(parcel => parcel.id)).size;
}

export function nextVisit(sections: Sections) {
  const first = sections.route[0];
  if (!first) return null;
  if ("shop" in first) return { kind: "shop", parcels: first.parcels } as const;
  return { kind: "stop", parcels: [first.parcels[0]] } as const;
}
