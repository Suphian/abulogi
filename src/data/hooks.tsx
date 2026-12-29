"use client";

import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
  useSyncExternalStore, type ReactNode,
} from "react";
import { createSeedState, execute, type Actor, type AppState, type Command, type ParcelPhoto, type Text2 } from "@/domain";
import { photosFor } from "@/domain/photos";
import { nextShopReminderAt } from "@/domain/shopNotices";
import { errorText, useLang } from "@/i18n";
import { Notice, Skeleton, useToast } from "@/ui";
import { stateKey } from "./storage";
import { createStore, type Snapshot } from "./store";
import { dataStrings } from "./strings";
import { photoJpeg, storePhoto } from "./photoStorage";

function newId() {
  // getRandomValues also works on a phone visiting a local HTTP preview.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const store = createStore({
  local: () => window.localStorage,
  session: () => window.sessionStorage,
  createSeedState,
  execute,
  env: {
    now: () => new Date(),
    newId,
  },
});

export const freshOffers = store.freshOffers;
export const wasTaken = store.wasTaken;
export const signIn = store.signIn;
export const signUp = store.signUp;
export const accountsFor = store.accountsFor;
export const demoLink = store.demoLink;
export const demoAccounts = store.demoAccounts;
export const signOut = store.signOut;
export const resetDemo = store.resetDemo;
export const recipientCodes = store.recipientCodes;

const DataContext = createContext<Snapshot | null>(null);
const BuyerContext = createContext<string | null>(null);
const ClockContext = createContext<Date | null>(null);

function subscribe(listener: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === stateKey || event.key === null) store.refresh();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener("pageshow", store.refresh);
  const unsubscribe = store.subscribe(listener);
  return () => {
    unsubscribe();
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("pageshow", store.refresh);
  };
}

// One timer for every relative timestamp, including long lists of stops.
function Clock({ children }: { children: ReactNode }) {
  const [now, setNow] = useState(() => new Date());
  const { user, state } = useData();
  const deadline = user?.shopId ? nextShopReminderAt(state, { kind: "user", userId: user.id }, now) : Infinity;
  useEffect(() => {
    const tick = () => {
      store.refreshBoard();
      setNow(new Date());
    };
    const timer = window.setTimeout(tick, Math.min(60_000, deadline - Date.now()));
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [now, deadline]);
  return <ClockContext.Provider value={now}>{children}</ClockContext.Provider>;
}

export function DataProvider({ children }: { children: ReactNode }) {
  const { t, langStored } = useLang();
  const data = useSyncExternalStore(subscribe, store.getSnapshot, () => null);
  if (!data) {
    return (
      <div className="mx-auto max-w-3xl p-6" aria-busy="true">
        <Skeleton lines={5} label={t(dataStrings.loading)} />
      </div>
    );
  }

  return (
    <DataContext.Provider value={data}>
      {(data.memoryOnly || !langStored) && <Notice tone="warn" title={t(dataStrings.memoryOnly)} />}
      {data.photoResetFailed && <Notice tone="bad" title={t(dataStrings.photoResetFailed)} />}
      <Clock>{children}</Clock>
    </DataContext.Provider>
  );
}

export function BuyerProvider({ token, children }: { token: string; children: ReactNode }) {
  return <BuyerContext.Provider value={token}>{children}</BuyerContext.Provider>;
}

function useData() {
  const data = useContext(DataContext);
  if (!data) throw new Error("Missing DataProvider");
  return data;
}

export function useTrackingLookup() {
  useData(); // Re-render when another tab changes a shipment.
  return store.lookupTracking;
}

export function useAppState() {
  const { state } = useData();
  const token = useContext(BuyerContext);
  // A buyer link stays private even in a tab signed in as dispatch.
  return useMemo(() => token === null ? state : store.buyerState(token), [state, token]);
}

export function useCurrentUser() {
  const { user } = useData();
  return useContext(BuyerContext) === null ? user : null;
}

/** A driver who signed up and still waits, or was declined. Never the current user. */
export function useApplicant() {
  const { applicant } = useData();
  return useContext(BuyerContext) === null ? applicant : null;
}

function useOptionalActor() {
  const userId = useCurrentUser()?.id;
  const token = useContext(BuyerContext);
  return useMemo<Actor | null>(() => {
    if (token !== null) return { kind: "buyer", token };
    return userId ? { kind: "user", userId } : null;
  }, [token, userId]);
}

/** Use below a role guard or BuyerProvider. Public screens use useCurrentUser(). */
export function useActor(): Actor {
  const actor = useOptionalActor();
  if (!actor) throw new Error("Missing signed-in user or buyer token");
  return actor;
}

export function useRun() {
  const actor = useOptionalActor();
  const { t } = useLang();
  const toast = useToast();
  return useCallback((command: Command, options?: {
    success?: Text2 | string;
    /** Plainer words than the usual ones, chosen from what another tab may have changed. */
    failure?: (latest: AppState, field?: string) => Text2;
      /** A dialog that displays the error next to its control should only announce it once. */
      inlineError?: boolean;
  }) => {
    const drafts = command.type === "markPickedUp"
      ? store.getSnapshot()?.pickupDrafts.filter(d => d.parcelId === command.parcelId) : undefined;
    const result = store.run(actor, command);
    const success = options?.success;
    if (!result.ok) {
      if (!options?.inlineError) toast(t(options?.failure?.(store.stateFor(actor), result.error.field)
        ?? (result.error.field === "photoStorage" ? dataStrings.photoStorage : errorText[result.error.code])), "bad");
    } else if (success) toast(typeof success === "string" ? success : t(success), "good");
    if (result.ok && drafts) for (const draft of drafts) {
      // The pickup succeeds independently, even if a photo cannot be stored.
      void storePhoto(draft.id, draft.blob, () => store.run(actor, {
        type: "addParcelPhoto", parcelId: draft.parcelId, photoId: draft.id, stage: "pickup",
      }).ok).then(saved => {
        if (!saved) toast(t(dataStrings.photoStorage), "bad");
      }).catch(() => toast(t(dataStrings.photoStorage), "bad"));
    }
    return result;
  }, [actor, t, toast]);
}

export function usePackagePhotos(parcelId: string) {
  const actor = useActor();
  const { state, pickupDrafts } = useData();
  const run = useRun();
  const view = photosFor(state, actor, parcelId);
  if (!view) return null;
  const drafts = view.pickup ? pickupDrafts.filter(d => d.parcelId === parcelId) : [];
  async function add(file: File, stage: ParcelPhoto["stage"]) {
    const blob = await photoJpeg(file).catch(() => null);
    if (!blob) return dataStrings.unreadable;
    const photoId = newId();
    if (view?.pickup && store.preparePickup(actor, { parcelId, id: photoId, blob })) return;
    try {
      let error: Text2 | undefined;
      await storePhoto(photoId, blob, () => {
        const result = run({ type: "addParcelPhoto", parcelId, photoId, stage });
        if (!result.ok) error = result.error.field === "photoStorage" ? dataStrings.photoStorage : errorText[result.error.code];
        return result.ok;
      });
      return error;
    } catch {
      return dataStrings.photoStorage;
    }
  }
  return { ...view, drafts, add };
}

export function useNow(): Date {
  const now = useContext(ClockContext);
  if (!now) throw new Error("Missing DataProvider");
  return now;
}
