"use client";

import { useState } from "react";
import { PhoneLink, ShopStatusPill, WindowText } from "@/components";
import { screens } from "@/components/strings";
import { shipmentGroups } from "@/domain/merchant";
import { useLang } from "@/i18n";
import { EmptyState, List, ListRow, Ltr, Row, SearchInput, Stack, Text, Workspace } from "@/ui";
import { Sales, Inventory } from "./Business";
import { shipmentPath, useShop } from "./shop";
import { business, words } from "./strings";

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
  return <Workspace width="reading" title={t(screens.shopReports)}>
    <Stack><Text as="h2" strong size="lead">{t(business.sales)}</Text><Sales /></Stack>
  </Workspace>;
}

export function Directory({ by }: { by: "routes" | "customers" }) {
  const { state, actor } = useShop();
  const { t, say } = useLang();
  const [query, setQuery] = useState("");
  const routes = by === "routes";
  const label = t(routes ? words.findRoute : words.findCustomer);
  const needle = query.trim().toLowerCase();
  const groups = shipmentGroups(state, actor, by).filter(({ parcels }) => parcels.some(({ buyer, id }) => {
    const fields = routes ? [buyer.locality.ar, buyer.locality.en, id]
      : [buyer.phone, buyer.name, say(buyer.name)];
    return fields.some(value => value.toLowerCase().includes(needle));
  }));
  return <Workspace width="reading" title={t(routes ? screens.shopRoutes : screens.shopCustomers)}>
    <Stack>
      <Text strong size="lead">{t(routes ? words.byTown : words.byCustomer)}</Text>
      <SearchInput label={label} placeholder={label} value={query} onChange={e => setQuery(e.target.value)} />
      {!groups.length && <EmptyState title={t(needle ? words.noMatches : routes ? words.noRoutes : words.empty)} />}
      {groups.map(({ key, parcels }) => {
        const { buyer } = parcels[0];
        return <details className="ui-alerts" key={key}>
          <summary>
            <bdi>{routes ? t(buyer.locality) : say(buyer.name)}</bdi>
            {!routes && <> · <Ltr>{buyer.phone}</Ltr></>}
            <span>{parcels.length}</span>
          </summary>
          {!routes && <Row><PhoneLink phone={buyer.phone} /></Row>}
          <List>{parcels.map(p => <ListRow key={p.id} href={shipmentPath(p.id)}
            title={<Ltr>{p.id}</Ltr>}
            detail={<Stack gap={1}><bdi>{routes ? say(p.buyer.name) : t(p.buyer.locality)}</bdi>
              <WindowText window={p.window} /></Stack>}
            trailing={<ShopStatusPill parcel={p} />} />)}</List>
        </details>;
      })}
    </Stack>
  </Workspace>;
}
