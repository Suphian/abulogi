"use client";

import { useSearchParams } from "next/navigation";
import { useActor, useAppState, useCurrentUser } from "@/data";
import { parcelsFor } from "@/domain";
import { useLang } from "@/i18n";
import { EmptyState, GroupedList, Ltr, PageHeader, Pill, Workspace } from "@/ui";
import { parcelLine, useParcelOptions } from "./parcelLine";
import { screens, words } from "./strings";
import { DayPreview } from "./DayPreview";

function DriverParcels() {
  const { t } = useLang();
  const user = useCurrentUser();
  const options = useParcelOptions();
  const lines = parcelsFor(useAppState(), useActor())
    .filter(p => p.assignee?.kind === "driver" && p.assignee.userId === user?.id)
    .sort((a, b) => (a.stopOrder ?? Infinity) - (b.stopOrder ?? Infinity))
    .map(p => ({
      key: p.id, ...parcelLine(p, { ...options, href: "/driver/stops/" + encodeURIComponent(p.id) }),
    }));
  const title = t(screens.parcels);
  return (
    <Workspace title={title}>
      <GroupedList label={title} empty={<EmptyState title={t(words.noResults)} />}
        groups={lines.length ? [{ key: "assigned", title, count: lines.length, lines }] : []} />
    </Workspace>
  );
}

export function Placeholder({ screen, reference }: {
  screen: keyof typeof screens;
  reference?: string;
}) {
  const { t } = useLang();
  const params = useSearchParams();
  if (screen === "route") return <DayPreview />;
  if (screen === "stops" && params.get("view") === "parcels") return <DriverParcels />;
  return (
    <PageHeader
      title={t(screens[screen])}
      detail={reference && <Ltr>{reference}</Ltr>}
      actions={<Pill tone="neutral">{t(words.planned)}</Pill>}
    />
  );
}
