import type { Lang, Parcel, User } from "@/domain";
import { inArea } from "@/domain/access";
import { fits, vehicleKinds } from "@/domain/vehicles";
import { carryWords, vehicleKind, vehicleList } from "@/i18n";
import { reasonText } from "../plan/strings";
import { words } from "./strings";

/** Who can take all of these parcels. The rest stay in view, last, and the label says why not. */
export function driverChoices(parcels: Parcel[], drivers: User[], lang: Lang) {
  const limits = parcels.flatMap(p => p.vehicles?.length ? [p.vehicles] : []);
  const kinds = vehicleKinds.filter(kind => limits.every(limit => limit.includes(kind)));
  const local = (driver: User) => parcels.every(p => inArea(driver, p.buyer.areaId));
  const options = drivers.map(driver => ({
    value: driver.id,
    label: [driver.name, limits.length > 0 && (driver.vehicle ? vehicleKind[driver.vehicle.kind] : words.noVehicle),
      !local(driver) && words.otherArea].flatMap(part => part ? [part[lang]] : []).join(" · "),
    disabled: !local(driver) || !parcels.every(p => fits(driver, p)),
  })).sort((a, b) => Number(a.disabled) - Number(b.disabled));
  return {
    options,
    needs: limits.length && kinds.length ? carryWords.vehicle[lang] + ": " + vehicleList(kinds, lang) : undefined,
    nobody: options.some(o => !o.disabled) ? undefined : reasonText[drivers.some(local) ? "no_vehicle" : "no_driver"],
  };
}
