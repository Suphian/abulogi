import { useActor, useAppState, useCurrentUser } from "@/data";
import { can, parcelFor, type Command } from "@/domain";

export const shipmentPath = (id: string) => "/shop/shipments/" + encodeURIComponent(id);

export function useShop() {
  const state = useAppState();
  const actor = useActor();
  const user = useCurrentUser();
  const shopId = user?.shopId;

  // A person with a second role can have wider reads outside this workspace.
  function find(id: string) {
    const parcel = parcelFor(state, actor, id);
    return parcel?.shopId === shopId ? parcel : null;
  }

  return {
    state, actor, user, shopId, find,
    allowed: (action: Command["type"]) => can(state, actor, action),
  };
}
