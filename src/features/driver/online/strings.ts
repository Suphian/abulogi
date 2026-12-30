import { words as shared } from "@/components/strings";
import { dayOf, type Day, type IsoTime, type Lang, type Text2 } from "@/domain";
import { formatDay, formatTime, type PluralForms } from "@/i18n";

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
  notifications: { en: "Notifications", ar: "الإشعارات" },
  alertsOn: { en: "New job alerts on while the app is open", ar: "ستصلك إشعارات الطلبات الجديدة أثناء فتح التطبيق" },
  alertsOff: { en: "New job alerts muted", ar: "تم كتم إشعارات الطلبات الجديدة" },
  newOffer: { en: "New delivery opportunity", ar: "فرصة توصيل جديدة" },
  none: { en: "No new work right now", ar: "لا توجد طلبات جديدة الآن" },
  earn: { en: "You earn {amount}", ar: "أجرتك {amount}" },
  earnTotal: { en: "You earn {amount} in total", ar: "أجرتك الإجمالية {amount}" },
  asap: { en: "ASAP", ar: "في أقرب وقت" },
  filters: { en: "Filters", ar: "تصفية" },
  sortBy: { en: "Sort by", ar: "ترتيب حسب" },
  recommended: { en: "Recommended", ar: "الترتيب المقترح" },
  highestPay: { en: "Highest earnings", ar: "أعلى أجرة" },
  nearest: { en: "Nearest pickup", ar: "أقرب نقطة استلام" },
  shortest: { en: "Shortest route", ar: "أقصر مسار" },
  earliest: { en: "Earliest pickup", ar: "أقرب موعد استلام" },
  dueFirst: { en: "Earliest delivery deadline", ar: "أقرب موعد تسليم" },
  clear: { en: "Clear filters", ar: "مسح الفلاتر" },
  any: { en: "Any", ar: "الكل" },
  minimum: { en: "Minimum earnings", ar: "الحد الأدنى للأجرة" },
  maxPickup: { en: "Max km to first pickup", ar: "أقصى مسافة لأول استلام (كم)" },
  maxTrip: { en: "Max route length (km)", ar: "أقصى مسافة للتوصيل (كم)" },
  pickupTown: { en: "Pickup town", ar: "بلدة الاستلام" },
  dropTown: { en: "Delivery town", ar: "بلدة التسليم" },
  timing: { en: "Pickup time", ar: "وقت الاستلام" },
  scheduled: { en: "Scheduled", ar: "بموعد" },
  day: { en: "Delivery day", ar: "يوم التسليم" },
  tomorrow: shared.tomorrow,
  week: { en: "Within a week", ar: "خلال أسبوع" },
  date: { en: "Specific date", ar: "تاريخ محدد" },
  noMatch: { en: "No matching offers", ar: "لا توجد طلبات مطابقة" },
  toPickup: { en: "To first pickup", ar: "إلى أول نقطة استلام" },
  missing: { en: "Share a recent location", ar: "شارك موقعك الحالي" },
  simulated: { en: "Demo location", ar: "موقع تجريبي" },
  route: { en: "Delivery route", ar: "مسار التوصيل" },
  delivery: { en: "Delivery window", ar: "موعد التسليم" },
  unset: { en: "No fixed time", ar: "بدون موعد محدد" },
  invalid: { en: "Enter a valid amount", ar: "أدخل مبلغًا صحيحًا" },
  today: { en: "Today", ar: "اليوم" },
  from: { en: "From", ar: "من" },
  to: { en: "To", ar: "إلى" },
  distance: { en: "about {km} km", ar: "نحو {km} كم" },
  sameTown: { en: "Same town", ar: "داخل البلدة" },
  changed: { en: "This job changed", ar: "تغيّرت تفاصيل الطلب" },
  accept: { en: "Accept", ar: "قبول" },
  acceptAll: { en: "Accept all {count}", ar: "قبول الكل ({count})" },
  reject: { en: "Reject", ar: "رفض" },
  deliveries: { en: "Deliveries", ar: "التوصيلات" },
  mine: { en: "My jobs", ar: "طلباتي" },
  available: { en: "Available", ar: "متاح" },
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
