import { describe, expect, it } from "vitest";
import { createSeedState, parcelsFor, type ParcelDefaults } from "@/domain";
import { fieldsFor, toDraft, type DraftFields } from "./draft";
import { fillUsual } from "./prefill";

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

it("never changes a parcel that already exists, opened or half edited", () => {
  const editing = opened(fieldsFor(parcel));
  expect(fillUsual(editing, usual, parcel)).toBe(editing);
  const half = typeAndLeave(editing, { landmark: "Unit 7" });
  expect(fillUsual(half, usual, parcel)).toBe(half);
});
