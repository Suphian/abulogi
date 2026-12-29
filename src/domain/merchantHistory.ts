import { active, shopOf } from "./access";
import { mobile } from "./rules";
import type { Actor, AppState } from "./types";

function ownShop(state: AppState, actor: Actor) {
  const user = active(state, actor);
  return user && shopOf(state, user)?.id;
}

export function inspectionFor(state: AppState, actor: Actor, parcelId: string) {
  const shop = ownShop(state, actor);
  if (!shop || !state.parcels.some(p => p.shopId === shop && p.id === parcelId && p.status === "returned")) return;
  const check = state.returnInspections?.find(item => item.parcelId === parcelId);
  if (check) return { condition: check.condition, at: check.at };
}

/** Exact normalized phone match within this shop, including staff with another role. */
export function lastDropOffFor(state: AppState, actor: Actor, phone: string) {
  const shop = ownShop(state, actor);
  const number = mobile(phone);
  if (!shop || !number) return;
  const latest = state.parcels.filter(p => p.shopId === shop && p.status === "delivered" &&
    p.deliveredAt && mobile(p.buyer.phone ?? "") === number)
    .sort((a, b) => Date.parse(b.deliveredAt!) - Date.parse(a.deliveredAt!))[0];
  if (!latest) return;
  const { areaId, locality, landmark, mapPin, name } = latest.buyer;
  const area = state.areas.find(a => a.id === areaId);
  if (!area?.active || area.paused || !area.localities.some(item => item.en === locality.en)) return;
  return { areaId, locality, landmark, mapPin, name, phone: number };
}
