import type { Area, Customer, Parcel, ParcelDefaults } from "@/domain";
import type { ContactDetails } from "@/domain/customers";
import { buyerFields, fieldsFor, type DraftFields } from "./draft";
import { dropOffAt } from "./places/dropOff";

/** `filled` stays among the fields, so a draft that comes back shows it is one, whatever someone picked. */
type Draft = { fields: DraftFields & { filled?: boolean }; submitKey: string };

/** A saved pin determines the service area. Never assign the shop's old default to a new buyer. */
export function customerFields(customer: Customer, areas: Area[]) {
  return {
    ...buyerFields(customer, areas), customerId: customer.id,
    ...(customer.mapPin && dropOffAt(areas, customer.mapPin)),
  };
}

/** The spot pinned for this parcel, or nothing. The map comes first on the form, so it has to outlast a
 * customer chosen later. A pin that came with `earlier`, whoever filled in the address before, is not one. */
export function ownPin({ mapPin }: Pick<DraftFields, "mapPin">, earlier?: ContactDetails) {
  return mapPin === buyerFields(earlier).mapPin ? "" : mapPin;
}

/** What stays of the drop-off when someone else is chosen: a spot pinned for this parcel, together with
 * its town, which sets the price. A landmark that came with `earlier` was never about that spot. */
export function pinnedPlace(fields: DraftFields, earlier?: ContactDetails) {
  if (!ownPin(fields, earlier)) return;
  const { areaId, locality, landmark, mapPin } = fields;
  return { areaId, locality, landmark: landmark === earlier?.landmark ? "" : landmark, mapPin };
}

/** What choosing a saved customer changes on the form. An address typed before anyone was chosen is meant
 * for this parcel too, so it stays. */
export function chosenFields(
  customer: Customer, fields: DraftFields, areas: Area[], earlier?: ContactDetails,
) {
  const { areaId, locality, landmark, mapPin } = fields;
  const typed = !earlier && (landmark || !(customer.areaId || customer.mapPin || customer.landmark));
  return {
    ...customerFields(customer, areas),
    ...(typed ? { areaId, locality, landmark, mapPin } : pinnedPlace(fields, earlier)),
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
  const { size = empty.size, vehicles = [], fragile, payment = empty.payment } = usual;
  return { ...draft, fields: {
    ...fields, size, vehicles: vehicles.join(","), fragile: fragile ? "yes" : "", payment,
    ...customer, filled: true,
  } };
}
