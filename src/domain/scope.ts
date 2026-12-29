import { scopeCustomers } from "./customers";
import { scopePhotos } from "./photos";
import type { Actor, AppState } from "./types";

/** What one person's screens may hold. The complete state stays in the store, for commands only. */
export function scopeState(state: AppState, actor: Actor | null) {
  return scopeCustomers(scopePhotos(state, actor), actor);
}
