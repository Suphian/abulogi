import type { Actor, AppState, Command, DomainApi, Env, Result, User } from "@/domain";
import { updateDemoMerchant } from "@/domain/seed";
import { isAppState, isTabSession, type TabSession } from "./schema";
import { codesKey, sessionKey, stateKey, storedItem, type StorageSource } from "./storage";

export interface Snapshot {
  state: AppState;
  user: User | null;
  memoryOnly: boolean;
}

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

export function createStore({ local, session, env, createSeedState, execute }: StoreOptions) {
  const app = storedItem(local, stateKey, isAppState);
  const tab = storedItem(session, sessionKey, isTabSession);
  const listeners = new Set<() => void>();
  let snapshot: Snapshot | null = null;

  function latest() {
    const state = app.read();
    if (state) {
      const updated = updateDemoMerchant(state);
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
    if (snapshot?.state === state && snapshot.user === user && snapshot.memoryOnly === memoryOnly) return;
    snapshot = { state, user, memoryOnly };
    listeners.forEach((listener) => listener());
  }

  function refresh() {
    publish(latest());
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
    if (result.ok && result.value !== state) app.write(result.value);
    publish(result.ok ? result.value : state);
    return result;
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
    const seed = createSeedState(env);
    app.write(seed);
    tab.write(null);
    try {
      local().removeItem(codesKey);
    } catch {
      // The sign-in page also works with storage turned off.
    }
    publish(seed);
  }

  return { getSnapshot: () => snapshot, subscribe, refresh, run, signIn, signOut, resetDemo };
}
