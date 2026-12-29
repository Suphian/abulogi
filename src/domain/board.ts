import { active, managesArea, shopOf } from "./access";
import type { BoardStatus, DomainApi, FeeTrip } from "./api";
import { isHeavy } from "./box";
import { fail, type Handlers } from "./context";
import { itemDue, pricesFor } from "./money";
import { audience, noTakersAt } from "./offers";
import { draftPlace, pickupOf } from "./pickups";
import { townCentre } from "./places";
import { feeChanged } from "./trackingMessage";
import { destination, distance, project } from "./routing";
import { isAmount, timeOf, validWeight } from "./rules";
import type { AppState, Message, OfferAnswer, Parcel, Shop } from "./types";
import { allowedVehicles, vehicleKinds } from "./vehicles";

export const pricing = {
  includedKm: 3, perKm: 85, perExtraKg: 50, largestOnly: 400, night: 300, raise: 0.2,
  prior: 12, correctionLimit: 0.3,
};
const whole = (amount: number) => Math.max(100, Math.round(amount / 100) * 100);

type Sample = Pick<OfferAnswer, "areaId" | "size" | "tripKm" | "addedKm" | "accepted" | "feeAgorot">;
export type PricingState = AppState & { priceHistory?: Sample[] };

/** Anonymous inputs to quoting a new trip, without shipment or driver identifiers. */
export function priceHistory(state: AppState): Sample[] {
  return (state.offerAnswers ?? []).filter(a => a.parcelIds.length === 1)
    .map(({ areaId, size, tripKm, addedKm, accepted, feeAgorot }) =>
      ({ areaId, size, tripKm, addedKm, accepted, feeAgorot }));
}

function quote(state: PricingState, shop: Shop, trip: FeeTrip | Parcel, now: Date) {
  const area = state.areas.find(a => a.id === trip.buyer.areaId);
  if (!area?.active || area.paused) return null;
  if (!validWeight(trip.weightGrams)) return null;
  const place = "shopId" in trip ? pickupOf(state, trip) : draftPlace(shop, trip.pickup);
  if (!place) return null;
  const start = place.at ?? townCentre(place.locality, state.areas);
  const km = start ? distance(project(start), project(destination(trip.buyer, area))) : null;
  const hour = timeOf(trip.pickupAt ? new Date(trip.pickupAt) : now);
  const kg = Math.max(0, (trip.weightGrams ?? 0) / 1000 - 2);
  const vehicles = allowedVehicles(trip.vehicles, trip.size, isHeavy(trip));
  const base = area.feeAgorot + state.settings.sizeSurchargeAgorot[trip.size] +
    Math.max(0, (km ?? 0) - pricing.includedKm) * pricing.perKm + kg * pricing.perExtraKg +
    (vehicles?.length === 1 && vehicles[0] === vehicleKinds.at(-1) ? pricing.largestOnly : 0) +
    (hour < "07:00" || hour >= "20:00" ? pricing.night : 0);

  // A bundle price is for a different job. Compare single answers within a
  // similar distance, downweighting cheap detours alongside an existing trip.
  let correction = 0, weight = pricing.prior;
  for (const a of state.priceHistory ?? priceHistory(state)) {
    if (a.areaId !== area.id || a.size !== trip.size || km === null ||
      Math.abs(a.tripKm - km) > Math.max(3, km * 0.3)) continue;
    const relevance = Math.min(1, (1 + a.addedKm) / (1 + km));
    const target = a.accepted ? a.feeAgorot : Math.max(base, a.feeAgorot * (1 + pricing.raise));
    const cap = base * pricing.correctionLimit;
    correction += Math.max(-cap, Math.min(cap, target - base)) * relevance;
    weight += relevance;
  }
  return { feeAgorot: whole(base + correction / weight), km };
}

export const suggestFee: DomainApi["suggestFee"] = (state, actor, trip, now) => {
  const viewer = active(state, actor);
  const shop = viewer && shopOf(state, viewer);
  if (!shop || (trip.pickupAt && !Number.isFinite(Date.parse(trip.pickupAt)))) return null;
  return quote(state, shop, trip, now);
};

function finding(state: AppState, p: Parcel, now: Date, drivers: number, possible: number): BoardStatus {
  const since = p.boardSince ?? p.createdAt;
  if (+now < noTakersAt(p)) return { state: "finding", since, drivers };
  const status: BoardStatus = { state: "no_takers", since, drivers };
  if (possible) {
    const shop = state.shops.find(s => s.id === p.shopId)!;
    const suggested = quote(state, shop, p, now)?.feeAgorot ?? 0;
    const fee = Math.max(whole(p.feeAgorot * (1 + pricing.raise)), suggested, (Math.floor(p.feeAgorot / 100) + 1) * 100);
    const limit = state.settings.maxAmountDueAgorot - itemDue(p);
    const allowed = Math.min(fee, Math.floor(limit / 100) * 100);
    if (allowed > p.feeAgorot) status.raiseToAgorot = allowed;
  }
  return status;
}

export const boardStatusFor: DomainApi["boardStatusFor"] = (state, actor, parcelId, now) => {
  const viewer = active(state, actor), p = state.parcels.find(p => p.id === parcelId);
  if (!p || !viewer || !(managesArea(viewer, p.buyer.areaId) || shopOf(state, viewer)?.id === p.shopId)) return null;
  if (p.assignee?.kind === "driver" && p.status !== "cancelled") {
    const { userId } = p.assignee;
    const driver = state.users.find(u => u.id === userId);
    if (!driver) return null;
    const first = (s: string) => s.trim().split(/\s+/)[0];
    const name = { en: first(driver.name.en), ar: first(driver.name.ar) };
    // Reordering stops also writes an assignment event, but does not restart the pickup.
    const since = state.messages.findLast(m => m.parcelId === p.id && m.template === "pickup_accepted")?.at
      ?? p.history.findLast(e => e.type === "confirmed")?.at ?? p.createdAt;
    return { state: "accepted", since,
      drivers: 0, driver: { name, vehicle: driver.vehicle } };
  }
  if (p.status !== "submitted" || p.assignee) return null;
  const [row] = audience(state, now, item => item === p);
  return row ? finding(state, p, now, row.drivers, row.possible) : null;
};

// Timed notices are derived reads so a quiet board needs no background timer.
// Stable IDs allow the same simulated notice to be read more than once.
export const boardNoticesFor: DomainApi["boardNoticesFor"] = (state, actor, now) => {
  const viewer = active(state, actor), shop = viewer && shopOf(state, viewer);
  if (!shop) return [];
  const notices: Message[] = [];
  for (const { parcel: p, drivers, possible } of audience(state, now, p => p.shopId === shop.id && +now >= noTakersAt(p))) {
    const { raiseToAgorot, since } = finding(state, p, now, drivers, possible);
    if (!raiseToAgorot) continue;
    notices.push({ id: "raise-" + p.id + "-" + since, parcelId: p.id, at: new Date(noTakersAt(p)).toISOString(),
      template: "raise_fee_shop", channel: "app", to: { kind: "shop", name: shop.name.en, address: shop.phone },
      values: { parcelId: p.id, shop: shop.name.en, shopAr: shop.name.ar, amount: String(raiseToAgorot) } });
  }
  return notices;
};

export const raiseFee: Handlers["raiseFee"] = (ctx, { parcelId, feeAgorot }) => {
  const p = ctx.parcel(parcelId);
  if (p.status !== "submitted" || p.assignee || p.holder.kind !== "shop") fail("wrong_status");
  if (p.hold) fail("on_hold", undefined, parcelId);
  if (!isAmount(feeAgorot) || feeAgorot <= p.feeAgorot) fail("bad_amount", "feeAgorot");
  const prices = pricesFor(itemDue(p), feeAgorot, {
    ...ctx.state.settings, serviceFeeBps: p.serviceFeeBps,
  });
  if (prices.amountDueAgorot > ctx.state.settings.maxAmountDueAgorot) fail("amount_over_limit", "feeAgorot");
  ctx.audit("parcel", p.id, String(p.feeAgorot), String(feeAgorot));
  Object.assign(p, prices);
  p.boardSince = p.raisedAt = ctx.at;
  for (const answer of ctx.state.offerAnswers ?? []) {
    if (!answer.accepted && answer.parcelIds.includes(p.id)) answer.superseded = true;
  }
  ctx.event(p, "edited");
  feeChanged(ctx, p);
};
