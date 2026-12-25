"use client";

import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
  useSyncExternalStore, type ReactNode,
} from "react";
import { createSeedState, execute, type Actor, type Command, type Text2 } from "@/domain";
import { errorText, useLang } from "@/i18n";
import { Notice, Skeleton, useToast } from "@/ui";
import { stateKey } from "./storage";
import { createStore, type Snapshot } from "./store";
import { dataStrings } from "./strings";

const store = createStore({
  local: () => window.localStorage,
  session: () => window.sessionStorage,
  createSeedState,
  execute,
  env: {
    now: () => new Date(),
    newId: () => {
      // getRandomValues also works on a phone visiting a local HTTP preview.
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    },
  },
});

export const { signIn, signOut, resetDemo } = store;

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
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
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

export function useAppState() {
  return useData().state;
}

export function useCurrentUser() {
  return useData().user;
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
  return useCallback((command: Command, options?: { success?: Text2 | string }) => {
    const result = store.run(actor, command);
    const success = options?.success;
    if (!result.ok) toast(t(errorText[result.error.code]), "bad");
    else if (success) toast(typeof success === "string" ? success : t(success), "good");
    return result;
  }, [actor, t, toast]);
}

export function useNow(): Date {
  const now = useContext(ClockContext);
  if (!now) throw new Error("Missing DataProvider");
  return now;
}
