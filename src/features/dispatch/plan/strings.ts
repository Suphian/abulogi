import type { PlanReason, Text2 } from "@/domain";
import { holdReason, type PluralForms } from "@/i18n";

export const parcelCount = {
  en: { one: "1 parcel", other: "{count} parcels" },
  ar: { zero: "بلا طرود", one: "طرد واحد", two: "طردان", few: "{count} طرود", many: "{count} طردًا", other: "{count} طرد" },
} satisfies PluralForms;

export const fewerLate = {
  en: { one: "1 fewer late", other: "{count} fewer late" },
  ar: { zero: "", one: "تفادي تأخير طرد", two: "تفادي تأخير طردين",
    few: "تفادي تأخير {count} طرود", many: "تفادي تأخير {count} طردًا", other: "تفادي تأخير {count} طرد" },
} satisfies PluralForms;

export const reasonText = {
  road_closed: holdReason.road_closed,
  check_order: holdReason.check_order,
  buyer_refused: holdReason.buyer_refused,
  return_requested: { en: "Return requested", ar: "طلب إرجاع" },
  reschedule_requested: { en: "New time requested", ar: "طلب تغيير الموعد" },
  attempt_failed: { en: "Delivery failed", ar: "تعذّر التوصيل" },
  unconfirmed: { en: "Confirm the order", ar: "أكّد الطلب" },
  area_unavailable: { en: "Area closed", ar: "المنطقة مغلقة" },
  on_hold: { en: "On hold", ar: "التوصيل معلّق" },
  needs_review: { en: "Needs review", ar: "بحاجة لمراجعة" },
  no_driver: { en: "No driver for this area", ar: "لا يوجد سائق للمنطقة" },
  no_vehicle: { en: "No driver with the right vehicle", ar: "لا يوجد سائق بوسيلة نقل مناسبة" },
  driver_full: { en: "Drivers at capacity", ar: "حمولة السائقين مكتملة" },
  missing_window: { en: "Set a delivery time", ar: "حدّد موعد التوصيل" },
} satisfies Record<PlanReason, Text2>;

export const planText = {
  assigned: { en: "{count} newly assigned", ar: "طرود أصبح لها سائق · {count}" },
  assignedOne: { en: "1 parcel assigned", ar: "تعيين سائق لطرد" },
  saved: { en: "{km} km saved", ar: "توفير {km} كم" },
  load: { en: "Total load", ar: "إجمالي الحمولة" },
  balanced: { en: "More even loads", ar: "توزيع أفضل للحمولة" },
  earlier: { en: "Earlier finish", ar: "إنهاء الجولة أبكر" },
  same: { en: "Nothing to change", ar: "لا حاجة لتعديل الجولات" },
  unchanged: { en: "No change", ar: "دون تغيير" },
  skipped: { en: "Left out", ar: "مستبعد" },
  include: { en: "Include {name}", ar: "اعتماد جولة {name}" },
  none: { en: "Choose a driver", ar: "اختر سائقًا" },
  show: { en: "Stop order", ar: "ترتيب المحطات" },
  hide: { en: "Hide stops", ar: "إخفاء المحطات" },
  distance: { en: "Distance", ar: "المسافة" },
  finish: { en: "Finish", ar: "النهاية" },
  late: { en: "Late", ar: "متأخر" },
  km: { en: "{value} km", ar: "{value} كم" },
  new: { en: "New", ar: "جديد" },
  added: { en: "{count} new", ar: "جديد · {count}" },
  pickup: { en: "Pickup", ar: "استلام" },
  back: { en: "Return", ar: "إرجاع" },
  nobody: { en: "Nobody can take", ar: "طرود تعذّر إسنادها" },
  showAll: { en: "Show all {count}", ar: "عرض الكل ({count})" },
  less: { en: "Show less", ar: "عرض أقل" },
  estimate: { en: "Estimates exclude checkpoints and road closures.", ar: "التقديرات لا تراعي الحواجز وإغلاق الطرق." },
  accept: { en: "Use this plan", ar: "اعتماد الخطة" },
  cancel: { en: "Cancel", ar: "إلغاء" },
  stale: { en: "Parcels changed. Review a new plan.", ar: "تغيّرت الطرود. راجع الخطة من جديد." },
  refresh: { en: "Update plan", ar: "تحديث الخطة" },
} satisfies Record<string, Text2>;
