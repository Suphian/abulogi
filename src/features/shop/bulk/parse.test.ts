import { expect, it } from "vitest";
import { createSeedState, execute, type Actor, type Env } from "@/domain";
import { orders } from "./parse";
import { headers } from "./strings";

let next = 0;
const env: Env = { now: () => new Date("2026-12-25T08:00:00Z"), newId: () => String(++next) };
const state = createSeedState(env);
const actor: Actor = { kind: "user", userId: "u-shop-shoes" };

const row = (i: number, phone: string, weight = "0.9") =>
  ["SHEET-" + i, "Example", phone, "hebron", "Hebron", "School", "small", weight, "COD", "90", "20"];

function read(rows: string[][], names = Object.values(headers).map(name => name.en)) {
  return orders([names, ...rows].map((fields, line) => ({ line, fields })), state.areas).map(item => item.draft);
}

const sheet = (...phones: string[]) => read(phones.map((phone, i) => row(i, phone)));

it("saves an imported number the way the form does, even without its 0 or +", () => {
  const phones = ["0599000088", "599000088", "+970599000088", "00970 599 000 088", "970599000088", "٠٥٩٩٠٠٠٠٨٨",
    "+972-59-900-0088", "521000088"];
  const result = execute(state, actor, { type: "importOrders", rows: sheet(...phones) }, env);
  if (!result.ok) throw new Error(result.error.code);
  const saved = result.value.parcels.slice(-phones.length).map(({ buyer }) => [buyer.phone, buyer.whatsapp]);
  const same = ["0599000088", undefined];
  expect(saved).toEqual([same, same, same, same, same, same, ["0599000088", "+972599000088"], ["0521000088", undefined]]);
});

it("refuses a number that Excel has cut short", () => {
  for (const phone of ["9.70599E+11", "05990000", ""]) {
    expect(execute(state, actor, { type: "importOrders", rows: sheet(phone) }, env))
      .toMatchObject({ ok: false, error: { code: "bad_phone", field: "phone" } });
  }
});

it("asks for a size and a weight, and never for what is inside", () => {
  expect(Object.values(headers).map(name => name.en)).toEqual(
    ["Invoice", "Name", "Phone", "Area", "Town", "Landmark", "Size", "Weight (kg)", "Payment", "Item price", "Delivery fee", "Pickup time"]);
  const weights = ["1.5", "٢٫٥", "7"].map((weight, i) => row(i, "0599000088", weight));
  expect(read(weights).map(draft => draft.weightGrams)).toEqual([1500, 2500, 7000]);
  expect(read(weights, Object.values(headers).map(name => name.ar)).map(draft => draft.weightGrams)).toEqual([1500, 2500, 7000]);
});

it("refuses a row without a weight, or with one over the limit", () => {
  const imported = (weight: string) => execute(state, actor, { type: "importOrders", rows: read([row(0, "0599000088", weight)]) }, env);
  for (const weight of ["", "0", "heavy"]) {
    expect(imported(weight)).toMatchObject({ ok: false, error: { code: "bad_weight", field: "weight" } });
  }
  expect(imported("31")).toMatchObject({ ok: false, error: { code: "weight_over_limit", field: "weight" } });
});
