"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Lang, Text2 } from "@/domain";
import { languageKey, translate, type Values } from "./language";

type Language = {
  lang: Lang;
  dir: "ltr" | "rtl";
  langStored: boolean;
  setLang: (lang: Lang) => void;
  t: (text: Text2, values?: Values) => string;
};

const LanguageContext = createContext<Language | null>(null);

function apply(lang: Lang) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  // The layout script has already set the direction. The app only renders a
  // language-neutral skeleton until browser state is available.
  const [lang, changeLang] = useState<Lang>(() =>
    typeof document !== "undefined" && document.documentElement.lang === "ar" ? "ar" : "en",
  );
  const [langStored, setStored] = useState(true);

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key !== languageKey && event.key !== null) return;
      const next = event.newValue === "ar" ? "ar" : "en";
      apply(next);
      changeLang(next);
      setStored(true);
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const value = useMemo<Language>(() => ({
    lang,
    dir: lang === "ar" ? "rtl" : "ltr",
    langStored,
    setLang(next) {
      apply(next);
      changeLang(next);
      try {
        localStorage.setItem(languageKey, next);
        setStored(true);
      } catch {
        setStored(false);
      }
    },
    t: (text, values) => translate(text, lang, values),
  }), [lang, langStored]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLang() {
  const language = useContext(LanguageContext);
  if (!language) throw new Error("useLang requires a LanguageProvider");
  return language;
}
