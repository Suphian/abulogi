import { fail, type Context } from "./context";
import { assignmentAllowed } from "./rules";
import type { Parcel, ParcelSize, User, Vehicle, VehicleKind } from "./types";

/** Smallest to largest. Saved lists and screens keep this order. */
export const vehicleKinds: readonly VehicleKind[] = ["foot", "bicycle", "motorbike", "car", "taxi", "van"];

/** The kinds a box can travel in. Large and heavy ones need a car, a taxi or a van. */
export function vehiclesForBox(size: ParcelSize, heavy: boolean): readonly VehicleKind[] {
  return size === "large" || heavy ? ["car", "taxi", "van"] : vehicleKinds;
}

/** The shop's choice cut down to what the box allows. Undefined means anyone may carry it. */
export function allowedVehicles(choice: readonly VehicleKind[] | undefined, size: ParcelSize, heavy: boolean) {
  const box = vehiclesForBox(size, heavy);
  const both = box.filter(kind => choice?.includes(kind));
  const kinds = both.length ? both : box;
  return kinds.length < vehicleKinds.length ? [...kinds] : undefined;
}

/** What the shop itself chose, for the edit form. A limit that only comes from the box is not a choice. */
export function chosenVehicles(p: Pick<Parcel, "size" | "vehicles">, heavy: boolean): VehicleKind[] {
  const box = allowedVehicles(undefined, p.size, heavy);
  return !p.vehicles || String(p.vehicles) === String(box) ? [] : p.vehicles;
}

/**
 * The vehicle rule. Ask it once, when a driver is offered or given a parcel.
 * A driver with no vehicle on file can take only what anyone may carry.
 */
export function fits(driver: Pick<User, "vehicle">, p: Pick<Parcel, "vehicles">) {
  return !p.vehicles?.length || (!!driver.vehicle && p.vehicles.includes(driver.vehicle.kind));
}

/** On foot and by bicycle there is no plate, and no make to write down. */
export function hasPlate(kind: VehicleKind) {
  return kind !== "foot" && kind !== "bicycle";
}

export function checkedVehicle({ kind, name, plate }: Vehicle): Vehicle {
  if (!vehicleKinds.includes(kind)) fail("missing_field", "vehicle");
  return { kind, ...(hasPlate(kind) && {
    ...(name?.trim() && { name: name.trim() }), ...(plate?.trim() && { plate: plate.trim() }),
  }) };
}

/**
 * Something changed after a driver was chosen: the shop's limit, or the driver's vehicle.
 * A parcel they have not collected goes back to dispatch. One in their hands stays there.
 */
export function releaseMisfit(ctx: Context, p: Parcel) {
  const { assignee } = p;
  if (assignee?.kind !== "driver" || !assignmentAllowed(p)) return;
  const driver = ctx.state.users.find(u => u.id === assignee.userId);
  if (!driver || fits(driver, p)) return;
  p.assignee = null;
  p.stopOrder = null;
  ctx.event(p, "unassigned");
}
