import type { Parcel } from "./types";

// Weight is whole grams, the way money is whole agorot. Kilograms exist only on screen.
export const maxWeightGrams = 30_000;

/** Reads typed kilograms, in either digit set, as whole grams. */
export function parseKilograms(input: string): number | null {
  const text = input.trim()
    .replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) % 16))
    .replace(/[٫,،]/, ".");
  if (!/^(?=.*\d)\d*(?:\.\d{0,3})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const grams = Number(whole + fraction.padEnd(3, "0"));
  return Number.isSafeInteger(grams) ? grams : null;
}

/** Over 7 kg a parcel needs a car, taxi or van. */
export function isHeavy({ weightGrams = 0 }: Pick<Parcel, "weightGrams">) {
  return weightGrams > 7000;
}
