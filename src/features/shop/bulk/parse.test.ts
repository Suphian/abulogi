import { expect, it } from "vitest";
import { createSeedState, execute, type Actor, type Env } from "@/domain";
import { orders } from "./parse";
import { headers } from "./strings";

let next = 0;
const env: Env = { now: () => new Date("2026-12-25T08:00:00Z"), newId: () => String(++next) };
const state = createSeedState(env);
const actor: Actor = { kind: "user", userId: "u-shop-shoes" };

function sheet(...phones: string[]) {
  const row = (phone: string, i: number) =>
    ["SHEET-" + i, "Example", phone, "hebron", "Hebron", "School", "Boots", "small", "COD", "90", "20"];
  return orders([Object.values(headers).map(name => name.en), ...phones.map(row)]
    .map((fields, line) => ({ line, fields })), state.areas).map(item => item.draft);
}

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
