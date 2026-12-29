"use client";

import { screens } from "@/components/strings";
import { useLang } from "@/i18n";
import { List, ListRow, Workspace } from "@/ui";
import { Sales } from "./Business";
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

export function ReportsScreen() {
  const { t } = useLang();
  return <Workspace width="reading" title={t(screens.shopReports)}><Sales /></Workspace>;
}

export { Customers as CustomersScreen } from "./Customers";
