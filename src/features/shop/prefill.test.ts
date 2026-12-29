import { describe, expect, it } from "vitest";
import { createSeedState, parcelsFor, type Customer, type ParcelDefaults } from "@/domain";
import { fieldsFor, toDraft, type DraftFields } from "./draft";
import { customerFields, fillUsual, ownPin } from "./prefill";

const usual: ParcelDefaults = {
  size: "medium", vehicles: ["car", "van"], fragile: true, payment: "prepaid",
  town: { areaId: "hebron", locality: { en: "Ein Sara", ar: "عين سارة" } },
};
const today = fieldsFor();
const opened = (fields = today) => ({ fields, submitKey: "1-2-3-4" });
type Opened = ReturnType<typeof opened>;
let next = 0;
const state = createSeedState({ now: () => new Date("2026-12-25T08:00:00Z"), newId: () => String(++next) });
const parcel = parcelsFor(state, { kind: "user", userId: "u-shop-shoes" }).find(p => p.status === "submitted")!;

/** The form's own part. It adds what someone typed, keeps the result as text and reads it back later. */
const typeAndLeave = ({ fields, submitKey }: Opened, typed: Partial<DraftFields>): Opened =>
  JSON.parse(JSON.stringify({ fields: { ...fields, ...typed }, submitKey }));

describe("a new form", () => {
  it("keeps today's defaults for a shop with nothing saved", () => {
    expect(fillUsual(opened(), {})).toMatchObject(opened());
  });

  it("opens with the usual choices, and nothing about the buyer", () => {
    const { fields } = fillUsual(opened(), usual);
    expect(fields).toMatchObject({
      ...today, size: "medium", vehicles: "car,van", fragile: "yes", payment: "prepaid",
      areaId: "hebron", locality: "Ein Sara",
    });
    // Sending it without touching anything sends exactly the shop's choices.
    const { size, vehicles, fragile, payment, buyer } =
      toDraft(fields, state.areas.find(area => area.id === fields.areaId));
    expect({ size, vehicles, fragile, payment, town: { areaId: buyer.areaId, locality: buyer.locality } }).toEqual(usual);
  });

  it("opens with one usual choice and today's defaults for the rest", () => {
    expect(fillUsual(opened(), { fragile: true }).fields).toMatchObject({ ...today, fragile: "yes" });
  });
});

describe("a saved draft", () => {
  it("wins over the usual choices, also when they change", () => {
    const saved = typeAndLeave(fillUsual(opened(), { size: "medium", fragile: true }), { name: "Safa" });
    expect(saved.fields).toMatchObject({ name: "Safa", size: "medium", fragile: "yes" });
    expect(fillUsual(saved, { size: "large", payment: "prepaid" })).toBe(saved);
  });

  it("keeps a choice that only matches today's default", () => {
    const saved = typeAndLeave(fillUsual(opened(), { size: "medium" }), { size: "small" });
    expect(saved.fields).toMatchObject(today);
    expect(fillUsual(saved, { size: "medium" })).toBe(saved);
  });

  it("from before settings existed stays as it was", () => {
    const saved = typeAndLeave(opened(), { name: "Safa" });
    expect(fillUsual(saved, usual)).toBe(saved);
  });
});

describe("a saved customer", () => {
  const { areas } = state;
  const safa: Customer = {
    id: "c-1", shopId: "shop-shoes", parcelIds: [], createdAt: "", updatedAt: "", name: "Safa", phone: "0599000099",
    areaId: "dura", locality: areas.find(area => area.id === "dura")!.localities[0], landmark: "Bakery",
  };
  const noPlace = { ...safa, areaId: undefined, locality: undefined, landmark: undefined };

  it("starts a parcel with the usual choices and their own details", () => {
    const { fields } = fillUsual(opened(), usual, undefined, customerFields(safa, areas, usual));
    expect(fields).toMatchObject({
      size: "medium", vehicles: "car,van", fragile: "yes", payment: "prepaid", customerId: "c-1", updateCustomer: "",
      name: "Safa", phone: "0599000099", whatsapp: "", email: "",
      areaId: "dura", locality: safa.locality!.en, landmark: "Bakery", mapPin: "",
    });
  });

  it("without a town starts in the usual one, like anyone new", () => {
    expect(customerFields(noPlace, areas, usual)).toMatchObject({ areaId: "hebron", locality: "Ein Sara", landmark: "" });
    expect(customerFields(noPlace, areas, {})).toMatchObject({ areaId: "", locality: "" });
  });

  it("is never sent to the usual town because theirs is no longer served", () => {
    const closed = areas.map(area => ({ ...area, active: area.id !== "dura" }));
    expect(customerFields(safa, closed, usual)).toMatchObject({ name: "Safa", areaId: "", locality: "", landmark: "" });
  });

  it("leaves a spot that was pinned for this parcel, but not the pin of whoever was chosen before", () => {
    const mapPin = "31.5123, 35.0911";
    const pinned = { ...safa, mapPin: { lat: 31.5123, lng: 35.0911 } };
    expect(ownPin({ mapPin })).toBe(mapPin);
    expect(ownPin({ mapPin }, safa)).toBe(mapPin);
    expect(ownPin({ mapPin: "31.5, 35" }, pinned)).toBe("31.5, 35");
    expect(ownPin({ mapPin }, pinned)).toBe("");
    expect(ownPin({ mapPin: "" }, pinned)).toBe("");
  });

  it("does not replace a half-typed draft", () => {
    const saved = typeAndLeave(fillUsual(opened(), usual), { landmark: "School" });
    expect(fillUsual(saved, usual, undefined, customerFields(safa, areas, usual))).toBe(saved);
  });
});

it("never changes a parcel that already exists, opened or half edited", () => {
  const editing = opened(fieldsFor(parcel));
  expect(fillUsual(editing, usual, parcel)).toBe(editing);
  const half = typeAndLeave(editing, { landmark: "Unit 7" });
  expect(fillUsual(half, usual, parcel)).toBe(half);
});
