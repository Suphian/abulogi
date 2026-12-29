import { describe, expect, it } from "vitest";
import { createSeedState, parcelsFor, type Customer, type ParcelDefaults } from "@/domain";
import { fieldsFor, toDraft, type DraftFields } from "./draft";
import { chosenFields, customerFields, fillUsual, ownPin } from "./prefill";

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
      areaId: "", locality: "",
    });
    // A hidden legacy default must never set the destination or its price.
    const { size, vehicles, fragile, payment, buyer } =
      toDraft(fields, state.areas.find(area => area.id === fields.areaId));
    expect({ size, vehicles, fragile, payment }).toMatchObject({ size: usual.size, vehicles: usual.vehicles, fragile: true, payment: usual.payment });
    expect(buyer.areaId).toBe("");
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
    const { fields } = fillUsual(opened(), usual, undefined, customerFields(safa, areas));
    expect(fields).toMatchObject({
      size: "medium", vehicles: "car,van", fragile: "yes", payment: "prepaid", customerId: "c-1", updateCustomer: "",
      name: "Safa", phone: "0599000099", whatsapp: "", email: "",
      areaId: "dura", locality: safa.locality!.en, landmark: "Bakery", mapPin: "",
    });
  });

  it("keeps new destinations empty until a location is provided", () => {
    expect(customerFields(noPlace, areas)).toMatchObject({ areaId: "", locality: "", landmark: "" });
  });

  it("uses the new pin even if an old customer has a conflicting saved area", () => {
    const moved = { ...safa, mapPin: { lat: 31.539, lng: 35.049 } };
    expect(customerFields(moved, areas)).toMatchObject({ areaId: "hebron", locality: "Taffuh" });
  });

  it("saved with only a pin goes to the town around it, never to the usual one", () => {
    const pinned = (lat: number, lng: number) => customerFields({ ...noPlace, mapPin: { lat, lng } }, areas);
    expect(pinned(31.5075, 35.0272)).toMatchObject({ areaId: "dura", locality: "Dura", mapPin: "31.5075, 35.0272" });
    // Outside coverage the pin has to move. The usual town would come with the wrong price.
    expect(pinned(31.903, 35.204)).toMatchObject({ areaId: "", locality: "", mapPin: "31.903, 35.204" });
  });

  it("is never sent to the usual town because theirs is no longer served", () => {
    const closed = areas.map(area => ({ ...area, active: area.id !== "dura" }));
    expect(customerFields(safa, closed)).toMatchObject({ name: "Safa", areaId: "", locality: "", landmark: "" });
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

  describe("chosen on the form", () => {
    const form = fillUsual(opened(), usual).fields;
    const choose = (values: Partial<DraftFields>, person = safa, earlier?: Customer) =>
      chosenFields(person, { ...form, ...values }, areas, earlier);
    const theirs = { customerId: "c-1", name: "Safa", areaId: "dura", landmark: "Bakery", mapPin: "" };
    const pin = { mapPin: "31.539, 35.049", areaId: "hebron", locality: "Taffuh" };
    const other: Customer = { ...safa, id: "c-2", name: "Aya", landmark: "Pharmacy", mapPin: { lat: 31.539, lng: 35.049 } };

    it("brings their place along", () => {
      expect(choose({})).toMatchObject(theirs);
      expect(choose({ areaId: "bethlehem", locality: "Beit Jala" })).toMatchObject(theirs);
    });

    it("never moves a pin set for this parcel, whoever was chosen before", () => {
      const kept = { ...pin, customerId: "c-1", name: "Safa" };
      expect(choose(pin)).toMatchObject({ ...kept, landmark: "" });
      expect(choose({ ...pin, landmark: "Blue door" })).toMatchObject({ ...kept, landmark: "Blue door" });
      // Only the landmark of the person before goes. It was never about this spot.
      const before = { ...other, mapPin: undefined };
      expect(choose({ ...pin, landmark: "Pharmacy" }, safa, before)).toMatchObject({ ...kept, landmark: "" });
    });

    it("keeps an address typed before anyone was chosen", () => {
      expect(choose({ landmark: "Blue door" })).toMatchObject({ areaId: "", locality: "", landmark: "Blue door" });
      expect(choose({ areaId: "dura", locality: "Dura" }, noPlace)).toMatchObject({ name: "Safa", areaId: "dura", locality: "Dura" });
    });

    it("replaces a place that came with someone else", () => {
      expect(choose({ ...pin, landmark: "Pharmacy" }, safa, other)).toMatchObject(theirs);
      expect(choose({ ...pin, landmark: "Pharmacy" }, noPlace, other))
        .toMatchObject({ areaId: "", locality: "", landmark: "", mapPin: "" });
    });
  });

  it("does not replace a half-typed draft", () => {
    const saved = typeAndLeave(fillUsual(opened(), usual), { landmark: "School" });
    expect(fillUsual(saved, usual, undefined, customerFields(safa, areas))).toBe(saved);
  });
});

it("never changes a parcel that already exists, opened or half edited", () => {
  const editing = opened(fieldsFor(parcel));
  expect(fillUsual(editing, usual, parcel)).toBe(editing);
  const half = typeAndLeave(editing, { landmark: "Unit 7" });
  expect(fillUsual(half, usual, parcel)).toBe(half);
});
