import type { PluralForms } from "@/i18n";

export const words = {
  unavailable: { en: "This link won’t open", ar: "تعذّر فتح الرابط" },
  check: { en: "Check the link or ask the shop for a new one.", ar: "تأكد من الرابط أو اطلب رابطًا جديدًا من المتجر." },
  window: { en: "Delivery", ar: "موعد التوصيل" },
  destination: { en: "Address", ar: "العنوان" },
  due: { en: "To pay", ar: "عند الاستلام" },
  paid: { en: "Paid", ar: "المدفوع" },
  balance: { en: "Still owed", ar: "المتبقي" },
  refund: { en: "Refunded", ar: "أُعيد لك" },
  fee: { en: "No extra delivery charge at the door", ar: "لا تدفع أي أجرة توصيل إضافية عند الاستلام" },
  support: { en: "Call support", ar: "اتصل بالدعم" },
  updated: { en: "Last updated", ar: "آخر تحديث" },
  paused: { en: "Delivery on hold", ar: "التوصيل معلّق" },
  waiting: { en: "Waiting for a delivery time", ar: "بانتظار تحديد الموعد" },
  closed: { en: "This delivery can no longer be changed", ar: "لم يعد بالإمكان تعديل التوصيل" },
  close: { en: "Close", ar: "إغلاق" },
  noEvents: { en: "No updates yet", ar: "لا تحديثات بعد" },
  confirm: { en: "Confirm delivery", ar: "تأكيد موعد التوصيل" },
  directions: { en: "Fix my directions", ar: "تعديل وصف العنوان" },
  reschedule: { en: "Ask for another day", ar: "طلب يوم آخر" },
  refuse: { en: "Refuse delivery", ar: "رفض الاستلام" },
  landmark: { en: "Landmark", ar: "علامة قريبة" },
  day: { en: "Preferred day", ar: "اليوم المناسب لك" },
  note: { en: "Note", ar: "ملاحظة" },
  optional: { en: "Optional", ar: "اختياري" },
  reason: { en: "Reason", ar: "سبب الرفض" },
  save: { en: "Save directions", ar: "حفظ العنوان" },
  request: { en: "Send request", ar: "إرسال الطلب" },
  final: { en: "You can’t undo this here.", ar: "لن تتمكن من التراجع عن الرفض هنا." },
  confirmRefusal: { en: "Confirm refusal", ar: "تأكيد الرفض" },
  cancel: { en: "Cancel", ar: "إلغاء" },
  confirmed: { en: "You confirmed delivery", ar: "أكّدت موعد التوصيل" },
  changed: { en: "Directions saved", ar: "حفظنا وصف العنوان" },
  requested: { en: "You asked for {day}", ar: "طلبت التوصيل يوم {day}" },
  refused: { en: "You refused delivery", ar: "رفضت الاستلام" },
  needLandmark: { en: "Enter a nearby landmark.", ar: "اكتب اسم مكان قريب." },
  needDay: { en: "Choose a delivery day.", ar: "اختر يومًا للتوصيل." },
  needReason: { en: "Tell us why you’re refusing.", ar: "اكتب سبب رفض الاستلام." },
};

export const stops: PluralForms = {
  en: { one: "1 stop before you", other: "{count} stops before you" },
  ar: {
    zero: "أنت التالي", one: "قبلك محطة واحدة", two: "قبلك محطتان",
    few: "قبلك {count} محطات", many: "قبلك {count} محطة", other: "قبلك {count} محطة",
  },
};

export const next = { en: "You’re next", ar: "أنت التالي" };
