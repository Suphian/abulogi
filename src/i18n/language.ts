import type { Lang, Text2 } from "@/domain";

export const languageKey = "abulogi.lang";

// Run in the root layout before the browser paints its first skeleton.
export const languageScript = `try {
  if (localStorage.getItem("${languageKey}") === "ar") {
    document.documentElement.lang = "ar";
    document.documentElement.dir = "rtl";
  }
} catch {}`;

export type Values = Readonly<Record<string, number | string>>;

function fill(text: string, values: Values) {
  return text.replace(/\{(\w+)\}/g, (token, key: string) =>
    Object.hasOwn(values, key) ? String(values[key]) : token,
  );
}

export function translate(text: Text2, lang: Lang, values?: Values) {
  return values ? fill(text[lang], values) : text[lang];
}

// One and two often have no explicit count in Arabic (طرد، طردان).
export type PluralForms = {
  en: Record<"one" | "other", string>;
  ar: Record<Intl.LDMLPluralRule, string>;
};

const rules = { en: new Intl.PluralRules("en"), ar: new Intl.PluralRules("ar") };

export function plural(count: number, forms: PluralForms, lang: Lang, values?: Values) {
  const category = rules[lang].select(count);
  const text = lang === "ar"
    ? forms.ar[category]
    : forms.en[category === "one" ? "one" : "other"];
  return fill(text, { ...values, count });
}
