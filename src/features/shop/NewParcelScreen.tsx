"use client";

import { useLang } from "@/i18n";
import { Workspace } from "@/ui";
import { ParcelForm } from "./ParcelForm";
import { words } from "./strings";

export function NewParcelScreen() {
  const { t } = useLang();
  return (
    <Workspace title={t(words.newParcel)} back={{ label: t(words.home), href: "/shop" }} width="reading">
      <ParcelForm />
    </Workspace>
  );
}
