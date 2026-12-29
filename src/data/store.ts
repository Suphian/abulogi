import type { Actor, AppState, Command, DomainApi, Env, Result, User } from "@/domain";
import { updateDemoAccounts } from "@/domain/seed";
import { photosFor, scopePhotos } from "@/domain/photos";
import { photoStorage } from "./photoStorage";
import { isAppState, isTabSession, type TabSession } from "./schema";
import { codesKey, sessionKey, stateKey, storedItem, type StorageSource } from "./storage";

export interface Snapshot {
  state: AppState;
  user: User | null;
  memoryOnly: boolean;
  pickupDrafts: readonly PickupDraft[];
  photoResetFailed: boolean;
}

export type PickupDraft = { id: string; parcelId: string; blob: Blob };

// A user id alone would sign the person back in after a suspension was lifted.
export function sessionUser(state: AppState, tab: TabSession | null): User | null {
  if (!tab) return null;
  const user = state.users.find((user) => user.id === tab.userId);
  return user?.status === "active" && user.sessions.some((session) => session.id === tab.sessionId)
    ? user
    : null;
}

const denied = { ok: false, error: { code: "not_allowed" } } as const;

type StoreOptions = Pick<DomainApi, "createSeedState" | "execute"> & {
  local: StorageSource;
  session: StorageSource;
  env: Env;
};

// Older saves can include merchant-only data that no longer belongs on parcel reads.
function withoutInventory(state: AppState): AppState {
  if (!("inventory" in state) && !state.parcels.some(parcel => "stock" in parcel)) return state;
  const next = { ...state };
  if ("inventory" in next) delete next.inventory;
  next.parcels = state.parcels.map(parcel => {
    if (!("stock" in parcel)) return parcel;
    const copy = { ...parcel };
    delete copy.stock;
    return copy;
  });
  return next;
}

export function createStore({ local, session, env, createSeedState, execute }: StoreOptions) {
  const app = storedItem(local, stateKey, isAppState);
  const tab = storedItem(session, sessionKey, isTabSession);
  const listeners = new Set<() => void>();
  let snapshot: Snapshot | null = null;
  let published: AppState | null = null;
  let pickupDrafts: PickupDraft[] = [];
  let photoResetFailed = false;

  function latest() {
    const state = app.read();
    if (state) {
      const updated = updateDemoAccounts(withoutInventory(state));
      if (updated !== state) app.write(updated);
      return updated;
    }
    const seed = createSeedState(env);
    app.write(seed);
    return seed;
  }

  function publish(state: AppState) {
    const current = tab.read();
    const user = sessionUser(state, current);
    if (current && !user) tab.write(null);
    const memoryOnly = app.memoryOnly || tab.memoryOnly;
    if (snapshot && published === state && snapshot.user === user && snapshot.memoryOnly === memoryOnly &&
        snapshot.pickupDrafts === pickupDrafts && snapshot.photoResetFailed === photoResetFailed) return;
    const actor = user && { kind: "user" as const, userId: user.id };
    if (pickupDrafts.length) {
      pickupDrafts = actor && actor.userId === snapshot?.user?.id
        ? pickupDrafts.filter(draft => photosFor(state, actor, draft.parcelId)?.pickup) : [];
    }
    // Keep the full state for commands. Only expose the scoped copy to screens.
    published = state;
    snapshot = { state: scopePhotos(state, actor), user, memoryOnly, pickupDrafts, photoResetFailed };
    listeners.forEach((listener) => listener());
  }

  function refresh() {
    publish(latest());
  }

  // Until the scan, previews are private to this tab and never serialized.
  function preparePickup(actor: Actor, draft: PickupDraft) {
    const state = latest();
    if (actor.kind !== "user" || sessionUser(state, tab.read())?.id !== actor.userId ||
        !photosFor(state, actor, draft.parcelId)?.pickup) return false;
    pickupDrafts = [...pickupDrafts, draft];
    publish(state);
    return true;
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    refresh();
    return () => listeners.delete(listener);
  }

  function run(actor: Actor | null, command: Command): Result<AppState> {
    // A storage event from another tab can still be in the event queue.
    const state = latest();
    const result = actor && (actor.kind === "buyer" || sessionUser(state, tab.read())?.id === actor.userId)
      ? execute(state, actor, command, env)
      : denied;
    if (result.ok && result.value !== state) {
      if (command.type === "addParcelPhoto") {
        if (!app.persist(result.value)) {
          publish(state);
          return { ok: false, error: { code: "not_allowed", field: "photoStorage" } };
        }
      } else app.write(result.value);
    }
    publish(result.ok ? result.value : state);
    return result.ok ? { ok: true, value: scopePhotos(result.value, actor) } : result;
  }

  function endSession(state: AppState) {
    const current = tab.read();
    if (!current || !sessionUser(state, current)) return state;
    const actor = { kind: "user", userId: current.userId } as const;
    const { userId, sessionId } = current;
    const result = execute(state, actor, { type: "signOutDevice", userId, sessionId }, env);
    return result.ok ? result.value : state;
  }

  function signOut() {
    const state = latest();
    const next = endSession(state);
    if (next !== state) app.write(next);
    tab.write(null);
    publish(next);
  }

  function signIn(userId: string): Result<User> {
    let state = latest();
    const user = state.users.find((user) => user.id === userId);
    if (!user || user.status === "suspended") {
      publish(state);
      return user ? denied : { ok: false, error: { code: "not_found" } };
    }
    if (user.status === "invited") {
      const invitation = execute(state, { kind: "user", userId }, { type: "acceptInvite", userId }, env);
      if (!invitation.ok) {
        publish(state);
        return invitation;
      }
      state = invitation.value;
    }

    state = endSession(state);
    // The contract has no login command. Registration of this browser's device
    // is session bookkeeping. All revocations use domain commands.
    const device = { id: env.newId(), device: "AbuLogi", lastSeenAt: env.now().toISOString() };
    const signedIn = state.users.find((user) => user.id === userId)!;
    const account = { ...signedIn, sessions: [...signedIn.sessions, device] };
    const next = { ...state, users: state.users.map((entry) => entry.id === userId ? account : entry) };
    app.write(next);
    tab.write({ userId, sessionId: device.id });
    publish(next);
    return { ok: true, value: account };
  }

  function resetDemo() {
    photoResetFailed = false;
    pickupDrafts = [];
    const cleared = photoStorage.clear().catch(() => {
      photoResetFailed = true;
      refresh();
    });
    const seed = createSeedState(env);
    app.write(seed);
    tab.write(null);
    try {
      local().removeItem(codesKey);
    } catch {
      // The sign-in page also works with storage turned off.
    }
    publish(seed);
    return cleared;
  }

  return { getSnapshot: () => snapshot, subscribe, refresh, run, preparePickup, signIn, signOut, resetDemo };
}
