import type { Parcel, ParcelDefaults } from "@/domain";
import { fieldsFor, type DraftFields } from "./draft";

/** `filled` stays among the fields, so a draft that comes back shows it is one, whatever someone picked. */
type Draft = { fields: DraftFields & { filled?: boolean }; submitKey: string };

/** Fills a new parcel's form with the shop's usual choices. A saved draft and an existing parcel stay as they are. */
export function fillUsual(draft: Draft, usual: ParcelDefaults, parcel?: Parcel): Draft {
  const { fields } = draft;
  const empty = fieldsFor();
  // A draft from before settings existed has no mark, only what someone typed.
  const saved = fields.filled || (Object.keys(empty) as (keyof DraftFields)[]).some(key => fields[key] !== empty[key]);
  if (parcel || saved) return draft;
  const { size = empty.size, vehicles = [], fragile, payment = empty.payment, town } = usual;
  return { ...draft, fields: {
    ...fields, size, vehicles: vehicles.join(","), fragile: fragile ? "yes" : "", payment,
    areaId: town?.areaId ?? "", locality: town?.locality.en ?? "", filled: true,
  } };
}
