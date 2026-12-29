import { active, assigned, has } from "./access";
import type { Handlers } from "./context";
import type { DriverOffer } from "./api";
import { buyerKey } from "./identity";
import type { Actor, AppState, Id, User } from "./types";

/** Called wherever a shift or a sign-in ends, so nobody is offered work after they leave. */
export function goOffline(user: User) {
  if (user.online) user.online = false;
}

/** True when another driver now has work this driver tried to take. The parcel itself stays hidden. */
export function offerTaken(state: AppState, actor: Actor, parcelIds: readonly Id[]) {
  const driver = active(state, actor);
  return !!driver && has(driver, "driver") && state.parcels.some(p =>
    parcelIds.includes(p.id) && !!p.assignee && !assigned(p, driver.id));
}

/** How many stops a card adds up to. Two shipments for one customer are one stop, and only the number gets out. */
export function stopsOn(state: AppState, { pickups, parcelIds, stopCount }: Pick<DriverOffer, "pickups" | "parcelIds" | "stopCount">) {
  if (stopCount !== undefined) return stopCount;
  const customers = state.parcels.filter(p => parcelIds.includes(p.id))
    .map(({ id, buyer }) => [buyerKey(buyer) ?? id, buyer.locality.en].join());
  return pickups.length + new Set(customers).size;
}

export const online = {
  // There is no user in the command: a driver can only turn their own switch.
  setOnline(ctx, { online }) {
    if (online === !!ctx.user.online) ctx.ignored = true;
    else ctx.user.online = online;
  },
} satisfies Partial<Handlers>;
