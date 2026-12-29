import type { Lang, VehicleKind } from "@/domain";
import { vehicleKind } from "./shared";

const lists = {
  en: new Intl.ListFormat("en-GB", { type: "disjunction" }),
  ar: new Intl.ListFormat("ar", { type: "disjunction" }),
};

/** "Car, taxi or van". */
export function vehicleList(kinds: readonly VehicleKind[], lang: Lang) {
  const names = kinds.map(kind => vehicleKind[kind][lang]);
  return lists[lang].format(names.map((name, i) => i ? name.toLowerCase() : name));
}
