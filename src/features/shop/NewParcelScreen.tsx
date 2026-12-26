"use client";

import { useLang } from "@/i18n";
import { Workspace } from "@/ui";
import { ParcelForm } from "./ParcelForm";
import { words } from "./strings";

export function NewParcelScreen() {
  const { t } = useLang();
  return (
    <Workspace title={t(words.newParcel)} back={{ label: t(words.shipments), href: "/shop/shipments" }} width="reading">
      <ParcelForm />
    </Workspace>
  );
}
