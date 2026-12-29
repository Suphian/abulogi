import type { Actor, AppState, Command, DomainApi, Env, Result, User } from "@/domain";
import type { CodeView } from "@/domain/challenge";
import { offersFor } from "@/domain/offers";
import { offerTaken } from "@/domain/online";
import { publicTracking } from "@/domain/publicTracking";
import { withCustomers } from "@/domain/customers";
import { photosFor } from "@/domain/photos";
import { askForCode, checkCode, codeView } from "@/domain/recipientCode";
import { scopeState } from "@/domain/scope";
import { availableDemos, demoBuyerToken, withFreeDriver } from "@/domain/seed";
import { identityFor, peopleFor } from "@/domain/identity";
import { upgradeCallCodes } from "@/domain/relay";
import { photoStorage } from "./photoStorage";
import { isAppState, isSentCode, isTabSession, type TabSession } from "./schema";
import { codesKey, recipientCodeKey, sessionKey, signUpKey, stateKey, storedItem, type StorageSource } from "./storage";

export interface Snapshot {
  state: AppState;
  user: User | null;
  /** Signed in, but staff have not approved them. They get one screen and nothing else. */
  applicant: User | null;
  memoryOnly: boolean;
  pickupDrafts: readonly PickupDraft[];
  photoResetFailed: boolean;
}

export type PickupDraft = { id: string; parcelId: string; blob: Blob };

// A user id alone would sign the person back in after a suspension was lifted.
function sessionPerson(state: AppState, tab: TabSession | null): User | null {
  if (!tab) return null;
  const user = state.users.find((user) => user.id === tab.userId);
  return user?.sessions.some((session) => session.id === tab.sessionId) ? user : null;
}

export function sessionUser(state: AppState, tab: TabSession | null): User | null {
  const person = sessionPerson(state, tab);
  return person?.status === "active" ? person : null;
}

function sessionApplicant(state: AppState, tab: TabSession | null): User | null {
  const person = sessionPerson(state, tab);
  return person?.status === "pending" || person?.status === "declined" ? person : null;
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
  const sentCode = storedItem(session, recipientCodeKey, isSentCode);
  const listeners = new Set<() => void>();
  let snapshot: Snapshot | null = null;
  let published: AppState | null = null;
  let pickupDrafts: PickupDraft[] = [];
  let photoResetFailed = false;

  // A storage event can still be queued. Repeat the entire operation, including
  // permission checks, if another tab saved while we were working.
  function update<T>(apply: (state: AppState) => { state: AppState; result: T }, requireStorage = false) {
    for (;;) {
      const saved = app.read();
      const state = saved ? upgradeCallCodes(withFreeDriver(withCustomers(saved)), env) : createSeedState(env);
      const change = apply(state);
      if (change.state === saved) return { ...change, failed: false };
      const next = { ...change.state, revision: (saved?.revision ?? 0) + 1 };
      const written = app.save(next, current => current?.revision === saved?.revision, requireStorage);
      if (written === "stale") continue;
      const failed = requireStorage && !written;
      return { state: failed ? state : next, result: change.result, failed };
    }
  }

  function latest() {
    return update(state => ({ state, result: null })).state;
  }

  function publish(state: AppState, timed = false) {
    const current = tab.read();
    const user = sessionUser(state, current);
    const applicant = sessionApplicant(state, current);
    if (current && !user && !applicant) tab.write(null);
    const memoryOnly = app.memoryOnly || tab.memoryOnly;
    if (!timed && snapshot && published === state && snapshot.user === user && snapshot.applicant === applicant &&
        snapshot.memoryOnly === memoryOnly &&
        snapshot.pickupDrafts === pickupDrafts && snapshot.photoResetFailed === photoResetFailed) return;
    const actor = user && { kind: "user" as const, userId: user.id };
    if (pickupDrafts.length) {
      pickupDrafts = actor && actor.userId === snapshot?.user?.id
        ? pickupDrafts.filter(draft => photosFor(state, actor, draft.parcelId)?.pickup) : [];
    }
    // Keep the full state for commands. Only expose the scoped copy to screens.
    published = state;
    snapshot = { state: scopeState(state, actor, env.now()), user, applicant, memoryOnly, pickupDrafts, photoResetFailed };
    listeners.forEach((listener) => listener());
  }

  function refresh() {
    publish(latest());
  }

  // Counts can change even if no shipment is written, as a scheduled pickup approaches.
  function refreshBoard() {
    if (snapshot && "eligible" in snapshot.state) publish(latest(), true);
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
    const { state, result, failed } = update(state => {
      const result = actor && (actor.kind === "buyer" ||
          (actor.kind === "user" && sessionUser(state, tab.read())?.id === actor.userId))
        ? execute(state, actor, command, env)
        : denied;
      return { state: result.ok ? result.value : state, result };
    }, command.type === "addParcelPhoto");
    publish(state);
    if (failed) return { ok: false, error: { code: "not_allowed", field: "photoStorage" } };
    if (!result.ok) return result;
    return { ok: true, value: stateFor(actor) };
  }

  // A role change or sign-out can invalidate the session during a command.
  function stateFor(actor: Actor | null) {
    if (!published) throw new Error("No active browser snapshot");
    if (actor?.kind === "buyer") return buyerState(actor.token);
    return actor?.kind === "user" && snapshot?.user?.id === actor.userId
      ? snapshot.state : scopeState(published, null);
  }

  function lookupTracking(input: string) {
    return published && publicTracking(published, input);
  }

  // Re-evaluate time-sensitive offers and stale replies without disclosing other drivers' work.
  function freshOffers(view: AppState, actor: Actor, now: Date) {
    return published && snapshot?.state === view && actor.kind === "user" && snapshot?.user?.id === actor.userId
      ? offersFor(published, actor, now) : [];
  }

  function wasTaken(actor: Actor, parcelIds: string[]) {
    return !!published && actor.kind === "user" && snapshot?.user?.id === actor.userId &&
      offerTaken(published, actor, parcelIds);
  }

  // A private link can be opened in a signed-in tab. Derive its view independently.
  function buyerState(token: string) {
    const actor = { kind: "buyer", token } as const;
    if (!published) throw new Error("No active browser snapshot");
    return scopeState(published, actor, env.now());
  }

  // Called after the simulated code check. Never return the directory or a contact.
  function accountsFor(identity: string) {
    const key = identityFor(identity);
    if (!key) return [];
    return peopleFor(latest().users, key).map(({ id, status }) => ({ id, status }));
  }

  function demoLink(parcelId?: string) {
    return published ? demoBuyerToken(published, parcelId) : undefined;
  }

  function demoAccounts() {
    return published ? availableDemos(published) : [];
  }

  // Not commands: nobody is signed in, and a wrong code has to be saved too. No screen holds any
  // of this, so there is nothing to publish.
  const recipientCodes = {
    /** The newest code for one delivery, as this tab may see it. */
    current(number: string) {
      return { challenge: codeView(latest(), number, sentCode.read()), now: env.now().getTime(),
        stored: !app.memoryOnly && !sentCode.memoryOnly };
    },
    request(number: string) {
      const { result: sent } = update(before => {
        const { state, sent } = askForCode(before, number, env);
        return { state, result: sent };
      });
      if (sent) sentCode.write(sent);
      return recipientCodes.current(number);
    },
    check(number: string, input: string) {
      const { result: { status, path } } = update(before => {
        const { state, status, path } = checkCode(before, number, sentCode.read()?.key ?? "", input, env.now());
        return { state, result: { status, path } };
      });
      if (status === "valid") sentCode.write(null);
      return { ...recipientCodes.current(number), status, path };
    },
    watch(number: string, update: (next: CodeView | null) => void) {
      return subscribe(() => update(recipientCodes.current(number).challenge));
    },
  };

  function endSession(state: AppState) {
    const current = tab.read();
    if (!current || !sessionPerson(state, current)) return state;
    const actor = { kind: "user", userId: current.userId } as const;
    const { userId, sessionId } = current;
    const result = execute(state, actor, { type: "signOutDevice", userId, sessionId }, env);
    return result.ok ? result.value : state;
  }

  function signOut() {
    const { state } = update(state => ({ state: endSession(state), result: null }));
    tab.write(null);
    sentCode.write(null);
    publish(state);
  }

  function startSession(state: AppState, userId: string): { state: AppState; result: Result<User> } {
    const user = state.users.find((user) => user.id === userId);
    if (!user || user.status === "suspended") {
      return { state, result: user ? denied : { ok: false, error: { code: "not_found" } } };
    }
    if (user.status === "invited") {
      const invitation = execute(state, { kind: "user", userId }, { type: "acceptInvite", userId }, env);
      if (!invitation.ok) return { state, result: invitation };
      state = invitation.value;
    }

    state = endSession(state);
    // The contract has no login command. Registration of this browser's device
    // is session bookkeeping. All revocations use domain commands.
    const device = { id: env.newId(), device: "AbuLogi", lastSeenAt: env.now().toISOString() };
    const signedIn = state.users.find((user) => user.id === userId)!;
    const account = { ...signedIn, sessions: [...signedIn.sessions, device] };
    const next = { ...state, users: state.users.map((entry) => entry.id === userId ? account : entry) };
    return { state: next, result: { ok: true, value: account } };
  }

  function signIn(userId: string): Result<User> {
    const { state, result } = update(state => startSession(state, userId));
    if (result.ok) {
      sentCode.write(null);
      tab.write({ userId, sessionId: result.value.sessions.at(-1)!.id });
    }
    publish(state);
    return result;
  }

  // Only for a phone, and an email if there is one, that a code has just confirmed.
  function signUp(contact: { phone: string; email?: string },
      details: Omit<Extract<Command, { type: "signUp" }>, "type">): Result<User> {
    const { state, result } = update<Result<string>>(state => {
      const created = execute(state, { kind: "visitor", ...contact }, { type: "signUp", ...details }, env);
      if (!created.ok) return { state, result: created };
      const known = new Set(state.users.map((user) => user.id));
      const userId = created.value.users.find((user) => !known.has(user.id))!.id;
      return { state: created.value, result: { ok: true, value: userId } };
    });
    if (result.ok) return signIn(result.value);
    publish(state);
    return result;
  }

  function resetDemo() {
    photoResetFailed = false;
    pickupDrafts = [];
    const cleared = photoStorage.clear().catch(() => {
      photoResetFailed = true;
      refresh();
    });
    const { state: seed } = update(() => ({ state: createSeedState(env), result: null }));
    tab.write(null);
    sentCode.write(null);
    try {
      local().removeItem(codesKey);
      local().removeItem(signUpKey);
    } catch {
      // The sign-in page also works with storage turned off.
    }
    publish(seed);
    return cleared;
  }

  return { getSnapshot: () => snapshot, buyerState, accountsFor, demoLink, demoAccounts, subscribe, refresh, run, recipientCodes,
    stateFor, lookupTracking, freshOffers, wasTaken, refreshBoard, preparePickup, signIn, signUp, signOut, resetDemo };
}
