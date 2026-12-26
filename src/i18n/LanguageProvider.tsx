"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Lang, Text2 } from "@/domain";
import { demoText, sayText } from "@/domain/demoText";
import {
  chooseLanguage, chooseTheme, languageKey, themeKey, translate, type Theme, type Values,
} from "./language";

type Language = {
  lang: Lang;
  dir: "ltr" | "rtl";
  langStored: boolean;
  setLang: (lang: Lang) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  t: (text: Text2, values?: Values) => string;
  say: (text: string) => string;
};

const LanguageContext = createContext<Language | null>(null);

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  // The layout script has already set the direction. The app only renders a
  // language-neutral skeleton until browser state is available.
  const [lang, changeLang] = useState<Lang>(() =>
    typeof document !== "undefined" && document.documentElement.lang === "ar" ? "ar" : "en",
  );
  const [langStored, setStored] = useState(true);
  const [theme, changeTheme] = useState(() =>
    chooseTheme(typeof document === "undefined" ? null : document.documentElement.dataset.theme),
  );
  const [themeStored, setThemeStored] = useState(true);
  const manual = useRef<Lang | null>(null);

  useEffect(() => {
    const title = demoText.company[lang];
    function syncTitle() {
      if (document.title !== title) document.title = title;
    }

    // Next.js can restore the server title after hydration or navigation.
    syncTitle();
    const observer = new MutationObserver(syncTitle);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [lang]);

  useEffect(() => {
    // A manual choice can differ from the browser's preferred scheme.
    const tags = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"][media]');
    const selected = Array.from(tags).find(tag => tag.media.includes(theme));
    if (!selected) return;
    const original = Array.from(tags, tag => tag.content);
    tags.forEach(tag => { tag.content = selected.content; });
    return () => tags.forEach((tag, i) => { tag.content = original[i]; });
  }, [theme]);

  useEffect(() => {
    function followDevice() {
      if (manual.current) return;
      let saved = null;
      try { saved = localStorage.getItem(languageKey); } catch { /* Private browsing. */ }
      applyLanguage(chooseLanguage(navigator.languages, saved));
    }
    function onStorage(event: StorageEvent) {
      if (event.key === languageKey || event.key === null) {
        manual.current = null;
        applyLanguage(chooseLanguage(navigator.languages, event.newValue));
        setStored(true);
      }
      if (event.key === themeKey || event.key === null) {
        applyTheme(chooseTheme(event.newValue));
        setThemeStored(true);
      }
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener("languagechange", followDevice);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("languagechange", followDevice);
    };
  }, []);

  function applyLanguage(next: Lang) {
    document.documentElement.lang = next;
    document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
    changeLang(next);
  }

  function applyTheme(next: Theme) {
    document.documentElement.dataset.theme = next;
    changeTheme(next);
  }

  const value = useMemo<Language>(() => ({
    lang,
    dir: lang === "ar" ? "rtl" : "ltr",
    langStored: langStored && themeStored,
    setLang(next) {
      manual.current = next;
      applyLanguage(next);
      setStored(save(languageKey, next));
    },
    theme,
    setTheme(next) {
      applyTheme(next);
      setThemeStored(save(themeKey, next));
    },
    t: (text, values) => translate(text, lang, values),
    say: text => sayText(text, lang),
  }), [lang, langStored, theme, themeStored]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLang() {
  const language = useContext(LanguageContext);
  if (!language) throw new Error("useLang requires a LanguageProvider");
  return language;
}
