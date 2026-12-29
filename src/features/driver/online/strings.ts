import { words as shared } from "@/components/strings";
import { dayOf, type Day, type IsoTime, type Lang, type Text2 } from "@/domain";
import { formatDay, formatTime, type PluralForms } from "@/i18n";

export const jobs = {
  en: { one: "1 new job", other: "{count} new jobs" },
  ar: { zero: "", one: "طلب جديد", two: "طلبان جديدان", few: "{count} طلبات جديدة", many: "{count} طلبًا جديدًا", other: "{count} طلب جديد" },
} satisfies PluralForms;

export const parcels = {
  en: { one: "1 parcel", other: "{count} parcels" },
  ar: { zero: "", one: "طرد واحد", two: "طردان", few: "{count} طرود", many: "{count} طردًا", other: "{count} طرد" },
} satisfies PluralForms;

export const stops = {
  en: { one: "1 stop", other: "{count} stops" },
  ar: { zero: "", one: "محطة واحدة", two: "محطتان", few: "{count} محطات", many: "{count} محطة", other: "{count} محطة" },
} satisfies PluralForms;

export const words = {
  title: { en: "New work", ar: "طلبات جديدة" },
  offline: { en: "Go online to get new work", ar: "كن متصلًا لتصلك طلبات جديدة" },
  none: { en: "No new work right now", ar: "لا توجد طلبات جديدة الآن" },
  earn: { en: "You earn {amount}", ar: "أجرتك {amount}" },
  earnTotal: { en: "You earn {amount} in total", ar: "أجرتك الإجمالية {amount}" },
  asap: { en: "ASAP", ar: "في أقرب وقت" },
  today: { en: "Today", ar: "اليوم" },
  from: { en: "From", ar: "من" },
  to: { en: "To", ar: "إلى" },
  distance: { en: "about {km} km", ar: "نحو {km} كم" },
  sameTown: { en: "Same town", ar: "داخل البلدة" },
  changed: { en: "This job changed", ar: "تغيّرت تفاصيل الطلب" },
  accept: { en: "Accept", ar: "قبول" },
  acceptAll: { en: "Accept all {count}", ar: "قبول الكل ({count})" },
  reject: { en: "Reject", ar: "رفض" },
  showAll: { en: "Show all", ar: "عرض الكل" },
  showLess: { en: "Show less", ar: "عرض أقل" },
  added: { en: "Added to your stops", ar: "أُضيف إلى محطاتك" },
  taken: { en: "Someone else took it first", ar: "سبقك غيرك إلى هذا الطلب" },
  gone: { en: "This work is no longer open", ar: "لم يعد هذا الطلب متاحًا" },
  closer: { en: "Share your location to get work near you.", ar: "شارك موقعك لتصلك طلبات قريبة منك." },
} satisfies Record<string, Text2>;

/** "Tomorrow, 10:00", or only the day when no time was set. */
export function moment(at: IsoTime | Day, now: Date, lang: Lang) {
  const days = (Date.parse(dayOf(new Date(at))) - Date.parse(dayOf(now))) / 86_400_000;
  const day = days === 0 ? words.today[lang] : days === 1 ? shared.tomorrow[lang] : formatDay(at, lang);
  return at.includes("T") ? day + shared.listSeparator[lang] + formatTime(at, lang) : day;
}
