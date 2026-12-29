import { describe, expect, it } from "vitest";
import {
  admin, create, dispatch, draft, driver, finance, fixture, other, owner, shop, user, window,
} from "./fixtures";
import {
  buyerView, dayBoard, parcelFor, suggestPlan, type ParcelDraft, type Vehicle, type VehicleKind,
} from "./index";
import { allowedVehicles, chosenVehicles, fits, vehicleKinds, vehiclesForBox } from "./vehicles";

type Fixture = ReturnType<typeof fixture>;
const enclosed: VehicleKind[] = ["car", "taxi", "van"];
const carOrVan: VehicleKind[] = ["car", "van"];
const parcelId = "ABU-1";
const carrier = { kind: "carrier" } as const;
const courier = (userId: string) => ({ kind: "driver", userId } as const);

// Karam (driver) has a van and Dana (other) a car in the sample data.
function drives(f: Fixture, id: string, kind?: VehicleKind) {
  f.s.users.find(u => u.id === id)!.vehicle = kind && { kind };
}

function order(f: Fixture, details: Partial<ParcelDraft> = {}, areaId = "hebron") {
  const id = "ABU-" + f.s.nextParcelNumber;
  f.run(shop, { ...create, submitKey: id, draft: { ...draft, invoiceNumber: id, buyer: { ...draft.buyer, areaId }, ...details } });
  expect(f.parcel(id)).toMatchObject({ status: "submitted", assignee: null });
  return id;
}

const assign = (parcelIds: string[], userId: string) =>
  ({ type: "assignParcels", parcelIds, assignee: courier(userId) } as const);
const edit = (id: string, details: Partial<ParcelDraft>) =>
  ({ type: "editParcel", parcelId: id, draft: { ...draft, invoiceNumber: id, ...details } } as const);
const vehicleOf = (f: Fixture, id: string) => f.s.users.find(u => u.id === id)!.vehicle;

describe("which vehicles a box allows", () => {
  it("keeps large and heavy boxes to a car, a taxi or a van", () => {
    expect(vehiclesForBox("small", false)).toEqual(vehicleKinds);
    expect(vehiclesForBox("medium", false)).toEqual(vehicleKinds);
    expect(vehiclesForBox("large", false)).toEqual(enclosed);
    expect(vehiclesForBox("small", true)).toEqual(enclosed);
    expect(vehiclesForBox("large", true)).toEqual(enclosed);
  });

  it("cuts the shop's choice down to the box, and stores nothing when anyone may carry it", () => {
    for (const anyone of [undefined, [], [...vehicleKinds]]) {
      expect(allowedVehicles(anyone, "small", false)).toBeUndefined();
      expect(allowedVehicles(anyone, "large", false)).toEqual(enclosed);
    }
    expect(allowedVehicles(["van", "car"], "small", false)).toEqual(carOrVan);
    expect(allowedVehicles(["foot", "van"], "large", false)).toEqual(["van"]);
    expect(allowedVehicles(["foot", "bicycle"], "small", true)).toEqual(enclosed);
  });

  it("tells the shop's own choice from the limit of the box when a parcel is edited", () => {
    expect(chosenVehicles({ size: "small" }, false)).toEqual([]);
    expect(chosenVehicles({ size: "large", vehicles: enclosed }, false)).toEqual([]);
    expect(chosenVehicles({ size: "small", vehicles: enclosed }, true)).toEqual([]);
    expect(chosenVehicles({ size: "small", vehicles: enclosed }, false)).toEqual(enclosed);
    expect(chosenVehicles({ size: "large", vehicles: ["van"] }, false)).toEqual(["van"]);
  });

  it("saves the choice, the box's limit and the fragile mark with the order", () => {
    const f = fixture();
    const open = order(f), limited = order(f, { vehicles: ["van", "car"], fragile: true });
    const large = order(f, { size: "large" });
    expect(f.parcel(open)).not.toHaveProperty("vehicles", expect.anything());
    expect(f.parcel(open)).not.toHaveProperty("fragile", expect.anything());
    expect(f.parcel(limited)).toMatchObject({ vehicles: carOrVan, fragile: true });
    expect(f.parcel(large).vehicles).toEqual(enclosed);
    f.run(shop, edit(limited, {}));
    expect(f.parcel(limited).vehicles).toBeUndefined();
    expect(f.parcel(limited).fragile).toBeUndefined();
    f.blocked(shop, edit(limited, { vehicles: ["rocket" as VehicleKind] }), "missing_field");
  });

  it("limits a heavy box too, whatever its size, until the weight is corrected", () => {
    const f = fixture();
    const id = order(f, { weightGrams: 7001 });
    expect(f.parcel(id).vehicles).toEqual(enclosed);
    f.run(shop, edit(id, { weightGrams: 7000 }));
    expect(f.parcel(id).vehicles).toBeUndefined();
    f.run(shop, edit(id, { weightGrams: 8000, vehicles: ["foot", "van"] }));
    expect(f.parcel(id).vehicles).toEqual(["van"]);
  });
});

describe("who may carry a parcel", () => {
  it("lets anyone take a parcel with no list, such as one saved before the lists existed", () => {
    for (const vehicle of [undefined, ...vehicleKinds.map(kind => ({ kind }))]) {
      expect(fits({ vehicle }, {})).toBe(true);
      expect(fits({ vehicle }, { vehicles: [] })).toBe(true);
    }
    expect(fits({ vehicle: { kind: "van" } }, { vehicles: carOrVan })).toBe(true);
    expect(fits({ vehicle: { kind: "motorbike" } }, { vehicles: carOrVan })).toBe(false);
    expect(fits({}, { vehicles: carOrVan })).toBe(false);
    const f = fixture();
    const id = order(f, { size: "large" });
    delete f.parcel(id).vehicles;
    drives(f, driver, "motorbike");
    f.run(dispatch, assign([id], driver));
    expect(f.parcel(id).assignee).toEqual(courier(driver));
  });

  it("refuses a driver whose vehicle is not allowed", () => {
    const f = fixture();
    const id = order(f, { vehicles: carOrVan });
    drives(f, driver, "motorbike");
    for (const staff of [dispatch, owner]) f.blocked(staff, assign([id], driver), "vehicle_not_allowed");
    expect(f.parcel(id).assignee).toBeNull();
    f.run(dispatch, assign([id], other));
    f.blocked(dispatch, assign([id], driver), "vehicle_not_allowed");
    expect(f.parcel(id).assignee).toEqual(courier(other));
    f.run(admin, { type: "setVehicle", userId: driver, vehicle: { kind: "van" } });
    f.run(dispatch, assign([id], driver));
    expect(f.parcel(id).assignee).toEqual(courier(driver));
  });

  it("gives a driver with no vehicle on file only what anyone may carry", () => {
    const f = fixture();
    const open = order(f), limited = order(f, { vehicles: [...vehicleKinds].slice(1) });
    drives(f, driver);
    f.run(dispatch, assign([open], driver));
    f.blocked(dispatch, assign([limited], driver), "vehicle_not_allowed");
  });

  it("assigns none of a group when one of them does not fit", () => {
    const f = fixture();
    const ids = [order(f), order(f, { vehicles: ["car"] })];
    f.blocked(dispatch, assign(ids, driver), "vehicle_not_allowed");
    expect(ids.map(id => f.parcel(id).assignee)).toEqual([null, null]);
  });

  it("never limits the outside carrier", () => {
    const f = fixture();
    const id = order(f, { vehicles: ["foot"] });
    f.run(dispatch, { type: "assignParcels", parcelIds: [id], assignee: carrier });
    expect(f.parcel(id).assignee).toEqual(carrier);
  });

  it("adds to the area limit without replacing it", () => {
    const f = fixture();
    const id = order(f, { vehicles: ["van"] });
    f.s.users.find(u => u.id === driver)!.areaIds = ["dura"];
    f.blocked(dispatch, assign([id], driver), "area_unavailable");
    f.blocked(dispatch, assign([id], other), "vehicle_not_allowed");
  });
});

describe("a change after a driver was chosen", () => {
  it("takes the driver off when the shop's new limit rules them out, and keeps the delivery time", () => {
    const f = fixture();
    const id = order(f), waiting = order(f);
    drives(f, driver, "motorbike");
    f.run(dispatch, assign([id, waiting], driver));
    const booked = f.parcel(id).window;
    f.run(shop, edit(id, { vehicles: carOrVan }));
    expect(f.parcel(id)).toMatchObject({ status: "submitted", window: booked, assignee: null, stopOrder: null });
    expect(f.parcel(id).cancelledDrivers ?? []).toEqual([]);
    expect(f.s.messages.slice(-2).map(m => m.template)).toEqual(["pickup_cancelled_driver", "pickup_cancelled_shop"]);
    expect(f.parcel(id).history.slice(-2).map(e => e.type)).toEqual(["edited", "unassigned"]);
    expect(dayBoard(f.s, user(dispatch), window.day, f.now)!.unassigned.map(p => p.id)).toEqual([id]);
    expect(f.parcel(waiting).assignee).toEqual(courier(driver));
    f.blocked(shop, edit(waiting, { size: "large" }), "wrong_status");
    f.run(shop, edit(waiting, { vehicles: ["taxi"] }));
    expect(f.parcel(waiting).status).toBe("submitted");
  });

  it("keeps a driver who still fits, in the same place in the run", () => {
    const f = fixture();
    const ids = [order(f), order(f)];
    f.run(dispatch, assign(ids, driver));
    f.run(shop, edit(ids[1], { vehicles: carOrVan, fragile: true }));
    expect(f.parcel(ids[1])).toMatchObject({ assignee: courier(driver), stopOrder: 2, fragile: true });
    expect(f.parcel(ids[1]).history.at(-1)?.type).toBe("edited");
  });

  it("keeps the outside carrier whatever the shop chooses", () => {
    const f = fixture();
    const id = order(f);
    f.run(dispatch, { type: "assignParcels", parcelIds: [id], assignee: carrier });
    f.run(shop, edit(id, { vehicles: ["bicycle"] }));
    expect(f.parcel(id).assignee).toEqual(carrier);
  });

  it("frees waiting parcels when staff change the vehicle, but not the ones the driver is holding", () => {
    const f = fixture();
    const [held, waiting, open] = [order(f, { vehicles: carOrVan }), order(f, { vehicles: carOrVan }), order(f)];
    f.run(dispatch, assign([held, waiting, open], driver));
    f.run(driver, { type: "markPickedUp", parcelId: held });
    f.run(admin, { type: "setVehicle", userId: driver, vehicle: { kind: "motorbike" } });
    expect(f.parcel(held).assignee).toEqual(courier(driver));
    expect(f.parcel(waiting)).toMatchObject({ status: "submitted", assignee: null, stopOrder: null });
    expect(f.parcel(waiting).cancelledDrivers ?? []).toEqual([]);
    expect(f.s.messages.at(-1)).toMatchObject({ parcelId: waiting, template: "pickup_cancelled_shop" });
    expect(dayBoard(f.s, user(dispatch), window.day, f.now)!.finding.map(p => p.id)).toEqual([waiting]);
    expect(f.parcel(open).assignee).toEqual(courier(driver));
    expect(f.s.audit.at(-1)).toMatchObject({ action: "setVehicle", subject: { kind: "user", id: driver },
      before: "van", after: "motorbike" });
    f.run(admin, { type: "setVehicle", userId: driver, vehicle: { kind: "van" } });
    f.run(dispatch, assign([waiting], driver));
    expect(f.parcel(waiting)).toMatchObject({ status: "confirmed", assignee: courier(driver) });
  });
});

describe("a driver's vehicle", () => {
  it("is set by an admin or an owner, without signing the driver out", () => {
    const f = fixture();
    const command = { type: "setVehicle", userId: driver, vehicle: { kind: "taxi", name: " Skoda ", plate: " DEMO-9 " } } as const;
    f.s.users.find(u => u.id === driver)!.sessions = [{ id: "phone", device: "Phone", lastSeenAt: f.now.toISOString() }];
    for (const person of [dispatch, finance, shop, driver]) f.blocked(person, command, "not_allowed");
    f.run(owner, command);
    expect(vehicleOf(f, driver)).toEqual({ kind: "taxi", name: "Skoda", plate: "DEMO-9" });
    expect(f.s.users.find(u => u.id === driver)!.sessions).toHaveLength(1);
    f.run(admin, { type: "setVehicle", userId: driver });
    expect(vehicleOf(f, driver)).toBeUndefined();
  });

  it("has no plate on foot or on a bicycle, and needs none on the others", () => {
    const f = fixture();
    for (const kind of ["foot", "bicycle"] as const) {
      f.run(admin, { type: "setVehicle", userId: driver, vehicle: { kind, name: "Old van", plate: "DEMO-01" } });
      expect(vehicleOf(f, driver)).toEqual({ kind });
    }
    f.run(admin, { type: "setVehicle", userId: driver, vehicle: { kind: "motorbike", name: "", plate: "  " } });
    expect(vehicleOf(f, driver)).toEqual({ kind: "motorbike" });
  });

  it("belongs to drivers, and to one of the known kinds", () => {
    const f = fixture();
    f.blocked(admin, { type: "setVehicle", userId: finance, vehicle: { kind: "car" } }, "wrong_status");
    f.blocked(admin, { type: "setVehicle", userId: driver, vehicle: { kind: "boat" } as unknown as Vehicle }, "missing_field");
  });

  it("can be set with the invitation, and is left out for everyone else", () => {
    const f = fixture();
    const invite = { type: "inviteUser", name: { en: "New", ar: "جديد" }, phone: "0599000088", email: "new@example.test" } as const;
    f.run(admin, { ...invite, roles: ["driver"], vehicle: { kind: "bicycle", plate: "none" } });
    expect(f.s.users.at(-1)?.vehicle).toEqual({ kind: "bicycle" });
    f.run(admin, { ...invite, roles: ["finance"], vehicle: { kind: "car" }, phone: "0599000089", email: "other@example.test" });
    expect(f.s.users.at(-1)?.vehicle).toBeUndefined();
    f.blocked(admin, { ...invite, roles: ["driver"], vehicle: { kind: "boat" } as unknown as Vehicle,
      phone: "0599000087", email: "third@example.test" }, "missing_field");
  });
});

describe("planning the day", () => {
  const plan = (f: Fixture) => suggestPlan(f.s, user(dispatch), window.day, f.now)!;
  const runOf = (f: Fixture, id: string) => plan(f).runs.find(r => r.driverId === id)?.parcelIds ?? [];

  it("gives a limited parcel only to a driver who fits, even when another has room to spare", () => {
    const f = fixture();
    drives(f, driver, "motorbike");
    const limited = [1, 2, 3, 4].map(() => order(f, { vehicles: carOrVan }));
    expect(runOf(f, other).toSorted()).toEqual(limited);
    expect(runOf(f, driver)).toEqual([]);
    const open = [order(f), order(f)];
    expect(runOf(f, driver).toSorted()).toEqual(open);
    f.run(dispatch, { type: "applyPlan", day: window.day, runs: plan(f).runs });
    for (const id of limited) expect(f.parcel(id).assignee).toEqual(courier(other));
  });

  it("frees a slot for a limited parcel by moving one that anyone may carry", () => {
    const f = fixture();
    const open = order(f);
    f.run(dispatch, assign([open], other));
    const limited = order(f, { vehicles: ["car"] });
    f.s.users.find(u => u.id === other)!.maxStops = 1;
    expect(runOf(f, other)).toEqual([limited]);
    expect(runOf(f, driver)).toEqual([open]);
  });

  it("says when nobody has the right vehicle, apart from nobody covering the area or having room", () => {
    const f = fixture();
    const missing = order(f, { vehicles: ["bicycle"] });
    const far = order(f, { vehicles: carOrVan }, "dura");
    const full = order(f, { vehicles: ["car"] });
    f.s.users.find(u => u.id === driver)!.areaIds = ["hebron"];
    Object.assign(f.s.users.find(u => u.id === other)!, { areaIds: ["hebron"], maxStops: 0 });
    expect(plan(f).unassigned.toSorted((a, b) => a.parcelId.localeCompare(b.parcelId))).toEqual([
      { parcelId: missing, reason: "no_vehicle" },
      { parcelId: far, reason: "no_driver" },
      { parcelId: full, reason: "driver_full" },
    ]);
  });

  it("leaves a parcel with the driver already carrying it, whatever they drive now", () => {
    const f = fixture();
    const id = order(f, { vehicles: carOrVan });
    f.run(dispatch, assign([id], driver));
    f.run(driver, { type: "markPickedUp", parcelId: id });
    f.run(admin, { type: "setVehicle", userId: driver, vehicle: { kind: "motorbike" } });
    expect(runOf(f, driver)).toEqual([id]);
    expect(plan(f).changed).toBe(false);
  });

  it("does not accept a proposal made before a driver changed vehicle", () => {
    const f = fixture();
    order(f);
    const proposal = plan(f);
    f.run(admin, { type: "setVehicle", userId: other, vehicle: { kind: "van" } });
    expect(plan(f).revision).not.toBe(proposal.revision);
    f.blocked(dispatch, { type: "applyPlan", day: window.day, runs: proposal.runs }, "wrong_status");
  });
});

it("shows the limit and the fragile mark to the people moving the parcel, never to the buyer", () => {
  const f = fixture();
  const id = order(f, { vehicles: carOrVan, fragile: true });
  f.run(dispatch, assign([id], driver));
  expect(id).toBe(parcelId);
  for (const person of [shop, dispatch, driver]) {
    expect(parcelFor(f.s, user(person), id)).toMatchObject({ vehicles: carOrVan, fragile: true });
  }
  const page = JSON.stringify(buyerView(f.s, f.parcel(id).buyerToken));
  expect(page).toContain(id);
  expect(page).not.toMatch(/fragile|vehicle|"van"|unassigned/);
  f.run(dispatch, { type: "assignParcels", parcelIds: [id], assignee: carrier });
  f.run(shop, edit(id, { vehicles: ["van"] }));
  expect(JSON.stringify(buyerView(f.s, f.parcel(id).buyerToken)!.track)).not.toMatch(/unassigned/);
});
