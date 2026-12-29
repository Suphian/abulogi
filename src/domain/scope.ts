import { scopeCustomers } from "./customers";
import { scopePhotos } from "./photos";
import type { Actor, AppState } from "./types";

/** What one person's screens may hold. The complete state stays in the store, for commands only. */
export function scopeState(state: AppState, actor: Actor | null, now?: Date) {
  return scopeCustomers(scopePhotos(withoutCodes(state), actor, now), actor);
}

/** Nobody needs to know that a recipient asked for a code, and the code itself is not in here either. */
function withoutCodes(state: AppState): AppState {
  if (!state.recipientCodes) return state;
  const copy = { ...state };
  delete copy.recipientCodes;
  return copy;
}
