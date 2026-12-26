"use client";

import { useState, type ChangeEvent } from "react";
import { storedText } from "@/domain/demoText";
import { useLang } from "./LanguageProvider";

// Untouched samples follow the language, even if another tab switches it.
// Keep the actual edit independent of how the original value is displayed.
export function useStoredField(original = "") {
  const { say } = useLang();
  const [edit, setEdit] = useState<string>();
  function onChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const next = storedText(event.currentTarget.value, original);
    setEdit(next === original ? undefined : next);
  }
  return {
    input: { value: edit ?? say(original), onChange },
    raw: edit === undefined ? original : edit.trim(),
  };
}
