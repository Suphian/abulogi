import { describe, expect, it } from "vitest";
import { create, draft, fixture, shop } from "./fixtures";
import { parseKilograms } from "./index";

const box = (weightGrams: number, size = draft.size) => ({ ...draft, weightGrams, size });

describe("weight", () => {
  it.each([
    ["1.5", 1500], [" 3 ", 3000], ["0.25", 250], [".5", 500], ["12", 12000], ["1.125", 1125],
    // Halfway through typing 8.5. The fee must not jump down and back up.
    ["8.", 8000],
    ["٢٫٥", 2500], ["۲٫۵", 2500], ["1,5", 1500], ["١،٥", 1500],
  ])("reads %s kilograms as whole grams", (typed, grams) => {
    expect(parseKilograms(typed)).toBe(grams);
  });

  it.each(["", " ", ".", "-1", "+2", "1e3", "2 kg", "1.2.3", "0.0005", "Infinity"])("rejects %j", typed => {
    expect(parseKilograms(typed)).toBeNull();
  });

  it("is needed on every new parcel, in whole grams above zero", () => {
    const f = fixture();
    for (const grams of [0, -500, 1.5, NaN, Infinity]) {
      f.blocked(shop, { ...create, draft: box(grams) }, "bad_weight");
    }
    f.run(shop, { ...create, draft: box(1) });
    expect(f.parcel().weightGrams).toBe(1);
  });

  it("stops at 30 kg", () => {
    const f = fixture();
    f.blocked(shop, { ...create, draft: box(30001) }, "weight_over_limit");
    f.run(shop, { ...create, draft: box(30000) });
    expect(f.parcel().weightGrams).toBe(30000);
  });
});
