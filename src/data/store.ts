import type { Actor, AppState, Command, DomainApi, Env, Result, User } from "@/domain";
import type { CodeView } from "@/domain/challenge";
import { withCustomers } from "@/domain/customers";
import { updateDemoAccounts } from "@/domain/seed";
import { photosFor } from "@/domain/photos";
import { askForCode, checkCode, codeView } from "@/domain/recipientCode";
import { scopeState } from "@/domain/scope";
import { withTrackingNumbers } from "@/domain/trackingNumber";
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
  const sentCode = storedItem(session, recipientCodeKey, isSentCode);
  const listeners = new Set<() => void>();
  let snapshot: Snapshot | null = null;
  let published: AppState | null = null;
  let pickupDrafts: PickupDraft[] = [];
  let photoResetFailed = false;

  function latest() {
    const state = app.read();
    if (state) {
      const updated = withCustomers(withTrackingNumbers(updateDemoAccounts(withoutInventory(state))));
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
    const applicant = sessionApplicant(state, current);
    if (current && !user && !applicant) tab.write(null);
    const memoryOnly = app.memoryOnly || tab.memoryOnly;
    if (snapshot && published === state && snapshot.user === user && snapshot.applicant === applicant &&
        snapshot.memoryOnly === memoryOnly &&
        snapshot.pickupDrafts === pickupDrafts && snapshot.photoResetFailed === photoResetFailed) return;
    const actor = user && { kind: "user" as const, userId: user.id };
    if (pickupDrafts.length) {
      pickupDrafts = actor && actor.userId === snapshot?.user?.id
        ? pickupDrafts.filter(draft => photosFor(state, actor, draft.parcelId)?.pickup) : [];
    }
    // Keep the full state for commands. Only expose the scoped copy to screens.
    published = state;
    snapshot = { state: scopeState(state, actor), user, applicant, memoryOnly, pickupDrafts, photoResetFailed };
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
    const result = actor && (actor.kind === "buyer" ||
        (actor.kind === "user" && sessionUser(state, tab.read())?.id === actor.userId))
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
    return result.ok ? { ok: true, value: scopeState(result.value, actor) } : result;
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
      const { state, sent } = askForCode(latest(), number, env);
      if (sent) {
        app.write(state);
        sentCode.write(sent);
      }
      return recipientCodes.current(number);
    },
    check(number: string, input: string) {
      const before = latest();
      const { state, status, path } = checkCode(before, number, sentCode.read()?.key ?? "", input, env.now());
      if (state !== before) app.write(state);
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

  // Only for a phone, and an email if there is one, that a code has just confirmed.
  function signUp(contact: { phone: string; email?: string },
      details: Omit<Extract<Command, { type: "signUp" }>, "type">): Result<User> {
    const state = latest();
    const result = execute(state, { kind: "visitor", ...contact }, { type: "signUp", ...details }, env);
    if (!result.ok) {
      publish(state);
      return result;
    }
    app.write(result.value);
    const known = new Set(state.users.map((user) => user.id));
    return signIn(result.value.users.find((user) => !known.has(user.id))!.id);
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

  return { getSnapshot: () => snapshot, subscribe, refresh, run, recipientCodes, preparePickup, signIn, signUp, signOut, resetDemo };
}
