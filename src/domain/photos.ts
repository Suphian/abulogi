import { active, assigned, canUsePhotos, has } from "./access";
import { fail, required, type Handlers } from "./context";
import { scopeContacts } from "./contacts";
import { nextStep } from "./rules";
import type { Actor, AppState, Id, Parcel, ParcelPhoto, User } from "./types";

const stages: ParcelPhoto["stage"][] = ["pickup", "delivery", "problem", "other"];

export const photos = {
  addParcelPhoto(ctx, { parcelId, photoId, stage }) {
    const p = ctx.parcel(parcelId);
    const id = required(photoId, "photoId");
    if (!stages.includes(stage)) fail("missing_field", "stage");
    if (ctx.state.parcels.some(parcel => parcel.photos?.some(photo => photo.id === id))) {
      fail("duplicate_reference", "photoId");
    }
    (p.photos ??= []).push({ id, at: ctx.at, by: ctx.by, stage });
    ctx.event(p, "photo_added");
  },
} satisfies Partial<Handlers>;

function preparingPickup(p: Parcel, user: User) {
  return has(user, "driver") && assigned(p, user.id) && nextStep(p) === "pick_up";
}

/** An assigned driver can prepare a picture before scanning. Only the holder can
 * attach it or see the parcel's existing pictures. */
export function photosFor(state: AppState, actor: Actor, parcelId: Id) {
  const user = active(state, actor);
  const p = state.parcels.find(p => p.id === parcelId);
  if (!user || !p) return null;
  if (!canUsePhotos(state, user, p)) {
    return preparingPickup(p, user) ? { pickup: true, items: [], events: [] } : null;
  }
  const author = (id: Id) => state.users.find(u => u.id === id)?.name;
  return {
    pickup: false,
    items: (p.photos ?? []).map(photo => ({ ...photo, name: author(photo.by) })),
    events: p.history.filter(e => e.type === "photo_added").map(e => ({
      id: e.id, at: e.at, type: "photo_added" as const, name: author(e.by),
    })),
  };
}

/** General parcel reads also serve finance and former drivers. Filter both
 * private photos and contacts before handing a snapshot to any screen. */
export function screenState(state: AppState, actor: Actor | null, now?: Date): AppState {
  if (!actor || actor.kind === "buyer") return scopeContacts(state, actor, now);
  const user = actor && active(state, actor);
  let changed = false;
  const parcels = state.parcels.map(p => {
    if (!p.photos || (user && canUsePhotos(state, user, p))) return p;
    changed = true;
    const copy = { ...p, history: p.history.filter(e => e.type !== "photo_added") };
    delete copy.photos;
    return copy;
  });
  return scopeContacts(changed ? { ...state, parcels } : state, actor, now);
}

// Older callers of the photo filter must also receive a safe snapshot.
export { screenState as scopePhotos };
