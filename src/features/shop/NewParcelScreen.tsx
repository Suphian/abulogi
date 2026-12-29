"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useLang } from "@/i18n";
import { Button, Skeleton, Workspace } from "@/ui";
import { batch } from "./bulk/strings";
import { ParcelForm } from "./ParcelForm";
import { useShop } from "./shop";
import { words } from "./strings";

export function NewParcelScreen() {
  const { t } = useLang();
  return (
    <Workspace title={t(words.newParcel)} back={{ label: t(words.shipments), href: "/shop/shipments" }} width="reading"
      actions={<Button variant="secondary" href="/shop/new/import">{t(batch.title)}</Button>}>
      <Suspense fallback={<Skeleton />}><NewParcel /></Suspense>
    </Workspace>
  );
}

function NewParcel() {
  const id = useSearchParams().get("customer");
  return <CustomerParcel key={id} id={id} />;
}

function CustomerParcel({ id }: { id: string | null }) {
  const { state, shopId } = useShop();
  // Keep the form open if the customer is changed or removed in another tab.
  const [customer] = useState(() => state.customers?.find(person => person.id === id && person.shopId === shopId));
  return <ParcelForm customer={customer} />;
}
