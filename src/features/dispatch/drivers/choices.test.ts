import { expect, it } from "vitest";
import type { Parcel, User, VehicleKind } from "@/domain";
import { driverChoices } from "./choices";

const person = (id: string, kind?: VehicleKind, areaIds?: string[]) => ({
  id, name: { en: id, ar: id }, roles: ["driver"], status: "active", sessions: [], areaIds, vehicle: kind && { kind },
}) as unknown as User;
const box = (vehicles?: VehicleKind[], areaId = "hebron") => ({ vehicles, buyer: { areaId } }) as Parcel;
const ali = person("Ali", "motorbike"), karam = person("Karam", "van"), dana = person("Dana", "car"), sami = person("Sami");
const all = [ali, karam, dana, sami];
const read = (parcels: Parcel[], drivers = all, lang: "en" | "ar" = "en") => {
  const { options, ...rest } = driverChoices(parcels, drivers, lang);
  return { ...rest, options: options.map(o => (o.disabled ? "no " : "") + o.label) };
};

it("shows plain names when anyone may carry it", () => {
  expect(read([box()])).toEqual({ options: ["Ali", "Karam", "Dana", "Sami"], needs: undefined, nobody: undefined });
});

it("puts who fits first and names every vehicle", () => {
  expect(read([box(["car", "van"])])).toEqual({
    options: ["Karam · Van", "Dana · Car", "no Ali · Motorbike", "no Sami · No vehicle"],
    needs: "Vehicle: Car or van", nobody: undefined,
  });
  expect(read([box(["van"])], [karam, sami], "ar")).toEqual({
    options: ["Karam · فان", "no Sami · بلا وسيلة نقل"], needs: "وسيلة النقل: فان", nobody: undefined,
  });
});

it("needs one driver to fit all of the parcels", () => {
  expect(read([box(["car", "van"]), box(), box(["van"])])).toMatchObject({
    needs: "Vehicle: Van", options: ["Karam · Van", "no Ali · Motorbike", "no Dana · Car", "no Sami · No vehicle"],
  });
  const apart = read([box(["car"]), box(["van"])]);
  expect(apart.needs).toBeUndefined();
  expect(apart.nobody?.en).toBe("No driver with the right vehicle");
});

it("says so when nobody fits", () => {
  expect(read([box(["van"])], [ali, dana]).nobody?.en).toBe("No driver with the right vehicle");
  expect(read([box()], []).nobody?.en).toBe("No driver for this area");
});

it("adds the vehicle to the area limit instead of replacing it", () => {
  const away = person("Away", "van", ["halhul"]);
  expect(read([box(["van"])], [away, karam]).options).toEqual(["Karam · Van", "no Away · Van · Other area"]);
  expect(read([box()], [away, karam]).options).toEqual(["Karam", "no Away · Other area"]);
  expect(read([box(["van"])], [away, ali]).nobody?.en).toBe("No driver with the right vehicle");
  expect(read([box(["van"])], [away]).nobody?.en).toBe("No driver for this area");
});
