"use client";

import { useMemo } from "react";
import { useActor, useAppState, useCurrentUser, useNow } from "@/data";
import { can, dayOf, parcelFor, parcelsFor, runFor, type Command } from "@/domain";
import { driverEarnings } from "@/domain/reads";
import { useLang } from "@/i18n";
import { Button, EmptyState } from "@/ui";
import { ownParcel, runSections } from "./route";
import { words } from "./strings";

export function usePermission() {
  const actor = useActor();
  const state = useAppState();
  return (command: Command["type"]) => can(state, actor, command);
}

export function useDriverDay() {
  const state = useAppState();
  const actor = useActor();
  const driverId = useCurrentUser()!.id;
  const now = useNow();
  return useMemo(() => {
    const run = runFor(state, actor, driverId, dayOf(now), now);
    if (!run) return null;
    const assigned = parcelsFor(state, actor).filter(p => ownParcel(p, driverId));
    return { driverId, run, assigned, earnings: driverEarnings(state, actor, run.day), sections: runSections(run, assigned) };
  }, [actor, state, driverId, now]);
}

export type DriverDay = NonNullable<ReturnType<typeof useDriverDay>>;

export function useStop(id: string) {
  const parcel = parcelFor(useAppState(), useActor(), id);
  const driverId = useCurrentUser()!.id;
  return parcel && ownParcel(parcel, driverId) ? parcel : null;
}

export function MissingStop() {
  const { t } = useLang();
  return <EmptyState title={t(words.missing)} detail={t(words.checkId)}
    action={<Button variant="secondary" href="/driver?view=deliveries">{t(words.stops)}</Button>} />;
}
