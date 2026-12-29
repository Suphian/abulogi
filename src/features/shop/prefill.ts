import type { Area, Customer, Parcel, ParcelDefaults } from "@/domain";
import { buyerFields, fieldsFor, type DraftFields } from "./draft";

/** `filled` stays among the fields, so a draft that comes back shows it is one, whatever someone picked. */
type Draft = { fields: DraftFields & { filled?: boolean }; submitKey: string };

/** What a saved customer fills in. Someone saved without a town starts in the shop's usual one, like anyone new. */
export function customerFields(customer: Customer, areas: Area[], { town }: ParcelDefaults) {
  return {
    ...buyerFields(customer, areas), customerId: customer.id,
    ...(!customer.areaId && town && { areaId: town.areaId, locality: town.locality.en }),
  };
}

/** Fills a new parcel's form with the shop's usual choices, and with the customer it was started for.
 * A saved draft and an existing parcel stay as they are. */
export function fillUsual(draft: Draft, usual: ParcelDefaults, parcel?: Parcel, customer?: Partial<DraftFields>): Draft {
  const { fields } = draft;
  const empty = fieldsFor();
  // A draft from before settings existed has no mark, only what someone typed.
  const saved = fields.filled || (Object.keys(empty) as (keyof DraftFields)[]).some(key => fields[key] !== empty[key]);
  if (parcel || saved) return draft;
  const { size = empty.size, vehicles = [], fragile, payment = empty.payment, town } = usual;
  return { ...draft, fields: {
    ...fields, size, vehicles: vehicles.join(","), fragile: fragile ? "yes" : "", payment,
    areaId: town?.areaId ?? "", locality: town?.locality.en ?? "", ...customer, filled: true,
  } };
}
