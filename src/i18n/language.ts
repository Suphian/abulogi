import type { Lang, Text2 } from "@/domain";

export const languageKey = "abulogi.lang";
export const themeKey = "abulogi.theme";
export type Theme = "light" | "dark" | "system";

// Keep these two functions self-contained. The same code runs in the head and
// when another tab changes or clears a preference.
export function chooseLanguage(languages: readonly string[], saved?: string | null): Lang {
  if (saved === "ar" || saved === "en") return saved;
  for (const locale of languages) {
    const language = locale.toLowerCase().split("-")[0];
    if (language === "ar" || language === "en") return language;
  }
  return "en";
}

export function chooseTheme(saved?: string | null): Theme {
  return saved === "light" || saved === "dark" ? saved : "system";
}

export const languageScript = `(function(root) {
  function read(key) { try { return localStorage.getItem(key) } catch {} }
  root.lang = (${chooseLanguage.toString()})(navigator.languages || [], read("${languageKey}"));
  root.dir = root.lang === "ar" ? "rtl" : "ltr";
  root.dataset.theme = (${chooseTheme.toString()})(read("${themeKey}"));
})(document.documentElement)`;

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
