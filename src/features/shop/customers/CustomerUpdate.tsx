"use client";

import type { Id, Parcel } from "@/domain";
import { conflicts, customerFor, updated, type ContactDetails } from "@/domain/customers";
import { useLang } from "@/i18n";
import { Checkbox } from "@/ui";
import { useShop } from "../shop";
import { customers } from "./strings";

type CustomerUpdateProps = {
  buyer: ContactDetails;
  /** The customer picked in the form, if any. */
  chosen: Id;
  /** The parcel being edited. */
  parcel?: Parcel;
  /** The customer to update, so a tick never carries over to someone else. */
  value: Id;
  onChange: (value: Id) => void;
};

/** Shows only when the form replaces something saved about this customer. */
export function CustomerUpdate({ buyer, chosen, parcel, value, onChange }: CustomerUpdateProps) {
  const saved = useShop().state.customers ?? [];
  const { t, say } = useLang();
  // Opening an old parcel is not news. Only what the merchant changes in it is.
  if (parcel && !updated(parcel.buyer, buyer)) return null;
  const filed = parcel && saved.find(customer => customer.parcelIds.includes(parcel.id));
  const customer = customerFor(saved, buyer, chosen, filed?.id);
  if (!customer || !conflicts(customer, buyer)) return null;
  return (
    <Checkbox checked={value === customer.id} label={t(customers.update, { name: say(customer.name) })}
      onChange={event => onChange(event.currentTarget.checked ? customer.id : "")} />
  );
}
