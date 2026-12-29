import { expect, it } from "vitest";
import { vehicleKinds } from "@/domain/vehicles";
import { vehicleKind } from "./shared";
import { vehicleList } from "./vehicles";

it("reads a list of vehicles the way a person would say it", () => {
  expect(vehicleList(["van"], "en")).toBe("Van");
  expect(vehicleList(["car", "van"], "en")).toBe("Car or van");
  expect(vehicleList(["car", "taxi", "van"], "en")).toBe("Car, taxi or van");
  expect(vehicleList(["foot", "bicycle"], "en")).toBe("On foot or bicycle");
  expect(vehicleList(["van"], "ar")).toBe("فان");
  expect(vehicleList(["car", "taxi", "van"], "ar")).toBe("سيارة أو تاكسي أو فان");
});

it("names every kind in both languages", () => {
  expect(Object.keys(vehicleKind)).toEqual([...vehicleKinds]);
  for (const { en, ar } of Object.values(vehicleKind)) {
    expect(en).toMatch(/^[A-Z][a-z ]+$/);
    expect(ar).toMatch(/^[\u0600-\u06ff ]+$/);
  }
});
