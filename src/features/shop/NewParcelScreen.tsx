"use client";

import { useLang } from "@/i18n";
import { Button, Workspace } from "@/ui";
import { batch } from "./bulk/strings";
import { ParcelForm } from "./ParcelForm";
import { words } from "./strings";

export function NewParcelScreen() {
  const { t } = useLang();
  return (
    <Workspace title={t(words.newParcel)} back={{ label: t(words.shipments), href: "/shop/shipments" }} width="reading"
      actions={<Button variant="secondary" href="/shop/new/import">{t(batch.title)}</Button>}>
      <ParcelForm />
    </Workspace>
  );
}
