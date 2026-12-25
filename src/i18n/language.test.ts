import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { languageKey, languageScript, plural, translate, type PluralForms } from "./language";
import { shopLabelText } from "./shared";

describe("language bootstrap", () => {
  it("applies the saved direction before hydration", () => {
    const root = { lang: "en", dir: "ltr" };
    const localStorage = { getItem: (key: string) => key === languageKey ? "ar" : null };
    runInNewContext(languageScript, { document: { documentElement: root }, localStorage });
    expect(root).toEqual({ lang: "ar", dir: "rtl" });
  });

  it("keeps the default language when storage is blocked", () => {
    const root = { lang: "en", dir: "ltr" };
    const localStorage = { getItem() { throw new Error("Blocked"); } };
    runInNewContext(languageScript, { document: { documentElement: root }, localStorage });
    expect(root).toEqual({ lang: "en", dir: "ltr" });
  });
});

describe("translation", () => {
  it("selects the language and fills repeated placeholders, including zero", () => {
    const text = { en: "{id} · {amount} ({id})", ar: "المبلغ {amount} للطرد {id}" };
    const values = { id: "ABU-1042", amount: 0 };
    expect(translate(text, "en", values)).toBe("ABU-1042 · 0 (ABU-1042)");
    expect(translate(text, "ar", values)).toBe("المبلغ 0 للطرد ABU-1042");
  });

  it("treats inserted values as literal text and leaves missing keys visible", () => {
    const text = { en: "{name} {id}", ar: "{name} {id}" };
    expect(translate(text, "en", { name: "$& {name}" })).toBe("$& {name} {id}");
  });

  it("distinguishes a delivered parcel from a paid shop", () => {
    expect(translate(shopLabelText.delivered_payout_pending, "en")).toBe("Delivered · payout pending");
    expect(translate(shopLabelText.paid, "en")).toBe("Paid");
  });
});

describe("plural forms", () => {
  const parcels: PluralForms = {
    en: { one: "{count} parcel", other: "{count} parcels" },
    ar: {
      zero: "لا طرود", one: "طرد واحد", two: "طردان",
      few: "{count} طرود", many: "{count} طردًا", other: "{count} طرد",
    },
  };
  it.each([
    [0, "لا طرود"], [1, "طرد واحد"], [2, "طردان"], [3, "3 طرود"],
    [11, "11 طردًا"], [100, "100 طرد"], [103, "103 طرود"],
  ] as const)("uses the Arabic form for %i", (count, expected) => {
    expect(plural(count, parcels, "ar")).toBe(expected);
  });

  it("uses singular and plural in English", () => {
    expect(plural(1, parcels, "en")).toBe("1 parcel");
    expect(plural(2, parcels, "en")).toBe("2 parcels");
  });
});
