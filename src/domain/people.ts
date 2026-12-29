import { active, can, managesArea, managesRuns } from "./access";
import { buyerKey } from "./identity";
import { issuesFor, parcelsFor, shopsFor } from "./reads";
import { shopTotals } from "./reports";
import { isOpen, lateSince } from "./rules";
import type { Actor, AppState, Id, Parcel } from "./types";

// An additional finance or driver grant must not extend a dispatcher's area.
function profileParcels(state: AppState, actor: Actor | null) {
  const user = actor && active(state, actor);
  if (!actor || !user || !managesRuns(user)) return null;
  return parcelsFor(state, actor).filter(p => managesArea(user, p.buyer.areaId))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

function activity(state: AppState, actor: Actor, parcels: Parcel[], now: Date) {
  const ids = new Set(parcels.map(p => p.id));
  const open = parcels.filter(isOpen);
  return {
    open, past: parcels.filter(p => !isOpen(p)),
    late: new Set(open.filter(p => lateSince(p, now)).map(p => p.id)),
    questions: issuesFor(state, actor).filter(i => ids.has(i.parcelId) && i.status === "open")
      .sort((a, b) => Date.parse(a.openedAt) - Date.parse(b.openedAt)),
    requests: open.flatMap(p => {
      const items: { parcelId: Id; kind: "return" | "refused" | "reschedule"; day?: string }[] = [];
      if (p.status === "returning") return items;
      if (p.buyerReply.state === "reschedule_requested") {
        items.push({ parcelId: p.id, kind: "reschedule", day: p.buyerReply.preferredDay });
      }
      if (p.buyerReply.state === "refused" && p.hold?.reason === "buyer_refused") {
        items.push({ parcelId: p.id, kind: "refused" });
      }
      if (p.returnRequest) items.push({ parcelId: p.id, kind: "return" });
      return items;
    }),
  };
}

export function shopProfileFor(state: AppState, actor: Actor | null, shopId: Id, now: Date) {
  const visible = profileParcels(state, actor);
  if (!actor || !visible) return null;
  const parcels = visible.filter(p => p.shopId === shopId);
  const editable = can(state, actor, "saveShop");
  if (!editable && !parcels.length) return null;
  const shop = shopsFor(state, actor).find(s => s.id === shopId);
  if (!shop) return null;
  return {
    kind: "shop" as const, shop, editable,
    owedAgorot: shopTotals(state, actor, shopId, now)?.owedAgorot,
    ...activity(state, actor, parcels, now),
  };
}

// Resolve the anchor inside the visible set before matching a contact. Never
// group missing or invalid ones together, even on older browser data.
export function buyerProfileFor(state: AppState, actor: Actor | null, parcelId: Id, now: Date) {
  const visible = profileParcels(state, actor);
  const anchor = visible?.find(p => p.id === parcelId);
  const key = anchor && buyerKey(anchor.buyer);
  if (!actor || !visible || !anchor || !key) return null;
  const parcels = visible.filter(p => buyerKey(p.buyer) === key);
  const delivered = parcels.filter(p => p.status === "delivered");
  return {
    kind: "buyer" as const, buyer: anchor.buyer,
    delivered: delivered.length, firstTry: delivered.filter(p => !p.attempts.length).length,
    landmarks: [...new Set(parcels.map(p => p.buyer.landmark.trim()).filter(Boolean))],
    ...activity(state, actor, parcels, now),
  };
}

export type Profile = NonNullable<ReturnType<typeof buyerProfileFor | typeof shopProfileFor>>;
