"use client";

import { useMemo } from "react";
import { screens } from "@/components/strings";
import type { Customer } from "@/domain";
import { customerSearch } from "@/domain/customers";
import { contactText } from "@/domain/identity";
import { customersFor } from "@/domain/merchant";
import { plural, useLang } from "@/i18n";
import { PhoneInput, PhoneNumber, SuggestInput, type TextInputProps } from "@/ui";
import { useShop } from "../shop";
import { counts, customers } from "./strings";

type CustomerInputProps = TextInputProps & { by: "name" | "phone"; onChoose: (customer: Customer) => void };

/** The TextInput for a name or the PhoneInput for a number, which suggests this shop's customers.
 * It needs nothing else from the form: fill in whoever it hands to `onChoose`. */
export function CustomerInput({ by, onChoose, ...props }: CustomerInputProps) {
  const { state, actor } = useShop();
  const { lang, t, say } = useLang();
  const find = useMemo(() => customerSearch(customersFor(state, actor).all.map(row => row.customer)), [state, actor]);
  const typed = String(props.value ?? "");
  // Every number starts the same way, so wait for the third digit. An empty name offers the latest customers.
  const matches = by === "phone" && typed.replace(/^\+97[02]/, "0").length < 4 ? [] : find(typed, 5);
  return (
    <SuggestInput control={by === "phone" ? PhoneInput : undefined} autoComplete="off" {...props}
      listLabel={t(screens.shopCustomers)} countText={plural(matches.length, counts, lang)} chosenText={t(customers.filled)}
      suggestions={matches.map(customer => ({
        key: customer.id, title: say(customer.name),
        note: <><PhoneNumber value={contactText(customer)} />{customer.locality && <> · {t(customer.locality)}</>}</>,
      }))}
      onChoose={id => onChoose(matches.find(customer => customer.id === id)!)} />
  );
}
