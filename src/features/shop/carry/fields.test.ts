import { expect, it } from "vitest";
import type { Parcel } from "@/domain";
import { fieldsFor, toDraft } from "../draft";
import { carryDraft, carryFields } from "./fields";

const saved = (parcel: Partial<Parcel>) => ({ size: "small", ...parcel }) as Parcel;

it("starts open to anyone and not fragile", () => {
  expect(carryFields()).toEqual({ vehicles: "", fragile: "" });
  expect(carryDraft(carryFields())).toEqual({ vehicles: [], fragile: false });
});

it("keeps the shop's choices through an edit", () => {
  const fields = fieldsFor({ ...saved({ vehicles: ["car", "van"], fragile: true }) });
  expect(fields).toMatchObject({ vehicles: "car,van", fragile: "yes" });
  expect(toDraft(fields)).toMatchObject({ vehicles: ["car", "van"], fragile: true });
});

it("does not mistake the limit of a large box for a choice", () => {
  expect(carryFields(saved({ size: "large", vehicles: ["car", "taxi", "van"] })).vehicles).toBe("");
  expect(carryFields(saved({ size: "large", vehicles: ["van"] })).vehicles).toBe("van");
});

it("does not mistake the limit of a heavy box for a choice either", () => {
  const box = saved({ weightGrams: 9000, vehicles: ["car", "taxi", "van"] });
  expect(fieldsFor(box, true).vehicles).toBe("");
  expect(fieldsFor(box, false).vehicles).toBe("car,taxi,van");
  expect(fieldsFor({ ...box, vehicles: ["van"] }, true).vehicles).toBe("van");
});

it("reads only known vehicles from a draft kept in the browser", () => {
  expect(carryDraft({ vehicles: "van,rocket,,car", fragile: "no" })).toEqual({ vehicles: ["car", "van"], fragile: false });
});
