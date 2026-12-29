import { active, shopOf } from "./access";
import { boardNoticesFor } from "./board";
import { noTakersAt } from "./offers";
import type { Actor, AppState, Id, Message } from "./types";

export type ShopNotice = Message & { parcelId: Id };

/** Wake the shared clock at the next board deadline, even between minute ticks. */
export function nextShopReminderAt(state: AppState, actor: Actor, now: Date) {
  const viewer = active(state, actor);
  const shop = viewer && shopOf(state, viewer);
  let next = Infinity;
  if (shop) for (const p of state.parcels) {
    if (p.shopId !== shop.id || p.status !== "submitted") continue;
    const at = noTakersAt(p);
    if (at > +now && at < next) next = at;
  }
  return next;
}

/** The inbox keeps the history. Only the current pickup update belongs on screen. */
export function shopNoticesFor(state: AppState, actor: Actor, now: Date): ShopNotice[] {
  const viewer = active(state, actor);
  const shop = viewer && shopOf(state, viewer);
  if (!shop) return [];
  const parcels = new Map(state.parcels.filter(p => p.shopId === shop.id).map(p => [p.id, p]));
  const latest = new Map<Id, ShopNotice>();
  for (const message of state.messages) {
    const { parcelId, template } = message;
    if (!parcelId || message.to.kind !== "shop") continue;
    const p = parcels.get(parcelId);
    if (!p) continue;
    if ((template === "pickup_accepted" && p.status === "confirmed") ||
        (template === "pickup_cancelled_shop" && p.status === "submitted" &&
          message.at === p.boardSince && +now < noTakersAt(p))) {
      latest.set(parcelId, { ...message, parcelId });
    }
  }
  for (const message of boardNoticesFor(state, actor, now)) {
    const { parcelId } = message;
    if (parcelId) latest.set(parcelId, { ...message, parcelId });
  }
  return [...latest.values()];
}
