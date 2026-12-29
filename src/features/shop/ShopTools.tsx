"use client";

import { screens } from "@/components/strings";
import { useLang } from "@/i18n";
import { Button, List, ListRow, Workspace } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { BusinessDialog, Sales } from "./Business";
import { changeParams } from "./panels";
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

export function ReportsScreen() {
  const { t } = useLang();
  const desktop = useDesktop();
  return <Workspace width="reading" title={t(screens.shopReports)} actions={!desktop &&
    <Button variant="quiet" aria-haspopup="dialog" onClick={() => changeParams({ tool: "cod" })}>
      {t(business.cod)}
    </Button>}>
    <Sales />
    <BusinessDialog />
  </Workspace>;
}

export { Customers as CustomersScreen } from "./Customers";
