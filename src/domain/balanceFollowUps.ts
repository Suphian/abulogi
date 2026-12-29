import { active, has } from "./access";
import { balanceOf } from "./money";
import { dayOf } from "./rules";
import type { Actor, AppState } from "./types";

export function collectorsFor(state: AppState, actor: Actor) {
  if (!has(active(state, actor), "finance", "owner")) return [];
  return state.users.filter(user => user.status === "active" && has(user, "finance", "owner"))
    .map(({ id, name }) => ({ id, name }));
}

export const followUpStages = ["overdue", "today", "unassigned", "scheduled"] as const;

/** Recompute from receipts and waivers so closing a balance immediately stops reminders. */
export function balanceFollowUpsFor(state: AppState, actor: Actor, now: Date) {
  const people = new Map(collectorsFor(state, actor).map(user => [user.id, user]));
  if (!people.size) return [];
  const assignments = new Map(state.balanceFollowUps?.map(item => [item.parcelId, item]));
  const today = dayOf(now);
  return state.parcels.flatMap(parcel => {
    if (parcel.status !== "delivered") return [];
    const { balanceAgorot } = balanceOf(parcel);
    if (!balanceAgorot) return [];
    const assignment = assignments.get(parcel.id);
    const person = assignment && people.get(assignment.userId);
    const dueDay = assignment?.dueDay;
    // Never leave debt hidden under a suspended user. Keep the original due day visible.
    const stage: typeof followUpStages[number] = dueDay && dueDay < today ? "overdue" :
      dueDay === today ? "today" : !person ? "unassigned" : "scheduled";
    return [{ parcelId: parcel.id, balanceAgorot, person, dueDay, stage }];
  }).sort((a, b) => followUpStages.indexOf(a.stage) - followUpStages.indexOf(b.stage) ||
    (a.dueDay ?? "").localeCompare(b.dueDay ?? "") || a.parcelId.localeCompare(b.parcelId));
}
