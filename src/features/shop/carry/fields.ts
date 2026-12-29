import type { Parcel } from "@/domain";
import { chosenVehicles, vehicleKinds } from "@/domain/vehicles";

/** Text, like the rest of the form, so a half-typed parcel survives a reload. */
export type CarryFields = { vehicles: string; fragile: string };

export function carryFields(parcel?: Parcel, heavy = false): CarryFields {
  return {
    vehicles: parcel ? chosenVehicles(parcel, heavy).join(",") : "",
    fragile: parcel?.fragile ? "yes" : "",
  };
}

export function carryDraft({ vehicles, fragile }: CarryFields) {
  const names = vehicles.split(",");
  return { vehicles: vehicleKinds.filter(kind => names.includes(kind)), fragile: fragile === "yes" };
}
