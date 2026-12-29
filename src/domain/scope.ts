import { active, has, managesRuns, shopOf } from "./access";
import { priceHistory, type PricingState } from "./board";
import { audience, offersFor, type OfferState } from "./offers";
import { screenState } from "./photos";
import { driverSummary, type DriverState } from "./reads";
import type { Actor, AppState } from "./types";

/** Nobody needs to know that a recipient asked for a code, and the code itself is not in here either. */
function withoutCodes(state: AppState): AppState {
  if (!state.recipientCodes) return state;
  const copy = { ...state };
  delete copy.recipientCodes;
  return copy;
}

/** The app only needs the result of matching. Never send another shop's orders,
 * a driver's route, or the identities behind past bids to calculate it. */
export function scopeState(state: AppState, actor: Actor | null, now = new Date(0)) {
  const view: OfferState & PricingState & DriverState = screenState(withoutCodes(state), actor, now);
  if (!actor) return view;
  const user = active(state, actor);
  if (!user) return view;
  if (has(user, "driver")) {
    view.driverOffers = { userId: user.id, cards: offersFor(state, actor, now) };
    view.driverSummary = driverSummary(state, user.id);
  }
  if (shopOf(state, user) || managesRuns(user)) {
    const visible = new Set(view.parcels.map(p => p.id));
    view.eligible = audience(state, now, p => visible.has(p.id))
      .map(({ parcel, drivers, possible }) => ({ id: parcel.id, drivers, possible }));
    view.priceHistory = priceHistory(state);
  }
  return view;
}
