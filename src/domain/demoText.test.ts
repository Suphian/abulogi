import { describe, expect, it } from "vitest";
import { demoText, sayText, storedText } from "./demoText";
import { createSeedState } from "./seed";

function seedStrings(value: unknown, path = ""): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) =>
    seedStrings(child, Array.isArray(value) ? path : path + "." + key),
  );
}

// Machine keys, enum values and references aren't prose. Check everything
// else, including plain strings embedded in history and message snapshots.
function machineField(path: string, value: string) {
  if (/\.(id|shopId|areaId|userId|submitKey|roles|kind|type|status|channel|template|topic|action|track|size|vehicles|money|payment|stage|method|state|owner|source|next)$/.test(path)) return true;
  if (/\.(vehicle\.(plate|name)|email|signaturePath|link)$/.test(path)) return true;
  if (/\.(hold|attempts|values)\.reason$/.test(path) && /^[a-z_]+$/.test(value)) return true;
  if (/\.to\.(name|address)$/.test(path) && ["finance", "dispatch"].includes(value)) return true;
  return /^(u-|\d{4}-\d\d-\d\dT|(?:R-|RF-|TR-)?ABU-\d+|(?:INV|OFF)-\d+)/.test(value)
    || value === "buyer" || value === "carrier";
}

describe("demo text", () => {
  it("has a twin in the other script for every seeded display string", () => {
    let sequence = 0;
    const state = createSeedState({
      now: () => new Date("2026-12-26T10:00:00Z"), newId: () => String(++sequence),
    });
    const missing = new Set<string>();
    for (const [path, value] of seedStrings(state)) {
      if (/\p{Script=Arabic}/u.test(value)) {
        if (!/[a-z]/i.test(sayText(value, "en"))) missing.add(path + " " + value);
      } else if (/[a-z]/i.test(value) && !machineField(path, value)) {
        if (!/\p{Script=Arabic}/u.test(sayText(value, "ar"))) missing.add(path + " " + value);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it("recognizes either original spelling and round-trips untouched fields", () => {
    for (const { en, ar } of Object.values(demoText)) {
      for (const original of [en, ar]) {
        expect(sayText(original, "en")).toBe(en);
        expect(sayText(original, "ar")).toBe(ar);
        expect(storedText(en, original)).toBe(original);
        expect(storedText(ar, original)).toBe(original);
      }
    }
    expect(storedText("New bank", demoText.bank.en)).toBe("New bank");
    expect(storedText("Omar", demoText.lina.ar)).toBe("Omar");
  });

  it("leaves unknown and partially matching user input untouched", () => {
    for (const value of ["", "  Huda ", "هدى 2", "demo bank", "My note · عمر", "constructor"]) {
      expect(sayText(value, "en")).toBe(value);
      expect(sayText(value, "ar")).toBe(value);
    }
  });
});
