import type { Agorot, DeliveryWindow, Lang, Parcel } from "@/domain";
import { kilogram, parcelSize } from "./shared";

const timeZone = "Asia/Hebron";

// Use Palestinian month names and a 24-hour clock. Keep Western digits in both languages.
function formatters(locale: string) {
  return {
    whole: new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }),
    fractional: new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    kilograms: new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }),
    day: new Intl.DateTimeFormat(locale, { timeZone, weekday: "short", day: "numeric", month: "short" }),
    time: new Intl.DateTimeFormat(locale, { timeZone, hourCycle: "h23", hour: "2-digit", minute: "2-digit" }),
    relative: new Intl.RelativeTimeFormat(locale, { numeric: "auto" }),
    shortRelative: new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" }),
  };
}

const formats = { en: formatters("en-GB"), ar: formatters("ar-PS-u-nu-latn") };

export function formatMoney(agorot: Agorot, lang: Lang) {
  const formatter = agorot % 100 === 0 ? formats[lang].whole : formats[lang].fractional;
  return `${agorot < 0 ? "-" : ""}₪${formatter.format(Math.abs(agorot) / 100)}`;
}

export function formatWeight(grams: number, lang: Lang) {
  return formats[lang].kilograms.format(grams / 1000) + " " + kilogram[lang];
}

/** What people need to know about a box, in one short line. Older parcels have no weight. */
export function formatBox({ size, weightGrams }: Pick<Parcel, "size" | "weightGrams">, lang: Lang) {
  return parcelSize[size][lang] + (weightGrams ? " · " + formatWeight(weightGrams, lang) : "");
}

export function formatDay(value: Date | string, lang: Lang) {
  return formats[lang].day.format(new Date(value));
}

export function formatTime(value: Date | string, lang: Lang) {
  // Delivery windows are already local clock times.
  if (typeof value === "string" && /^\d{2}:\d{2}$/.test(value)) return value;
  return formats[lang].time.format(new Date(value));
}

export function formatWindow(window: DeliveryWindow, lang: Lang) {
  const day = formatDay(window.day, lang);
  const range = `${window.from}–${window.to}`;
  // Isolate the time range so its endpoints stay in order within Arabic text.
  return lang === "ar" ? `${day}، \u2066${range}\u2069` : `${day}, ${range}`;
}

export function formatRelative(value: Date | string, now: Date, lang: Lang, style: "long" | "short" = "long") {
  const minutes = (new Date(value).getTime() - now.getTime()) / 60_000;
  const relative = style === "short" ? formats[lang].shortRelative : formats[lang].relative;
  if (Math.abs(minutes) < 1) return relative.format(0, "second");
  if (Math.abs(minutes) < 60) return relative.format(Math.trunc(minutes), "minute");
  if (Math.abs(minutes) < 1_440) return relative.format(Math.trunc(minutes / 60), "hour");
  return relative.format(Math.trunc(minutes / 1_440), "day");
}
