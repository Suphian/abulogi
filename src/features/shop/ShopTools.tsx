"use client";

import { useState } from "react";
import { ShopStatusPill, WindowText } from "@/components";
import { screens } from "@/components/strings";
import { shipmentGroups } from "@/domain/merchant";
import { useLang } from "@/i18n";
import { EmptyState, List, ListRow, Ltr, SearchInput, Stack, Text, Workspace } from "@/ui";
import { Sales, Inventory } from "./Business";
import { Customers } from "./Customers";
import { shipmentPath, useShop } from "./shop";
import { words } from "./strings";

export function ServicesScreen() {
  const { t } = useLang();
  return <Workspace width="reading" title={t(screens.services)}>
    <List>
      <ListRow href="/shop/shipments?filter=waiting" title={t(words.pendingPickup)} />
      <ListRow href="/shop/returns" title={t(words.returns)} />
      <ListRow href="/shop/shipments?filter=problem" title={t(words.problem)} />
    </List>
  </Workspace>;
}

export function InventoryScreen() {
  const { t } = useLang();
  return <Workspace width="reading" title={t(screens.shopInventory)}><Inventory /></Workspace>;
}

export function ReportsScreen() {
  const { t } = useLang();
  return <Workspace width="reading" title={t(screens.shopReports)}><Sales /></Workspace>;
}

export function Directory({ by }: { by: "routes" | "customers" }) {
  return by === "customers" ? <Customers /> : <Routes />;
}

function Routes() {
  const { state, actor } = useShop();
  const { t, say } = useLang();
  const [query, setQuery] = useState("");
  const label = t(words.findRoute);
  const needle = query.trim().toLowerCase();
  const groups = shipmentGroups(state, actor, "routes").filter(({ parcels }) => parcels.some(({ buyer, id }) =>
    [buyer.locality.ar, buyer.locality.en, id].some(value => value.toLowerCase().includes(needle))));
  return <Workspace width="reading" title={t(screens.shopRoutes)}>
    <Stack>
      <Text strong size="lead">{t(words.byTown)}</Text>
      <SearchInput label={label} placeholder={label} value={query} onChange={e => setQuery(e.target.value)} />
      {!groups.length && <EmptyState title={t(needle ? words.noMatches : words.noRoutes)} />}
      {groups.map(({ key, parcels }) => {
        const { buyer } = parcels[0];
        return <details className="ui-alerts" key={key}>
          <summary>
            <bdi>{t(buyer.locality)}</bdi>
            <span>{parcels.length}</span>
          </summary>
          <List>{parcels.map(p => <ListRow key={p.id} href={shipmentPath(p.id)}
            title={<Ltr>{p.id}</Ltr>}
            detail={<Stack gap={1}><bdi>{say(p.buyer.name)}</bdi>
              <WindowText window={p.window} /></Stack>}
            trailing={<ShopStatusPill parcel={p} />} />)}</List>
        </details>;
      })}
    </Stack>
  </Workspace>;
}
