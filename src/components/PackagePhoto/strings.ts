import type { ParcelPhoto, Text2 } from "@/domain";

export const photoWords = {
  add: { en: "Add photo", ar: "إضافة صورة" },
  take: { en: "Take photo", ar: "التقاط صورة" },
  local: { en: "Photos stay in this browser.", ar: "تبقى الصور في هذا المتصفح فقط." },
  draft: { en: "Attaches at pickup. Stays in this browser.", ar: "تُرفق عند الاستلام وتبقى في هذا المتصفح فقط." },
  sample: { en: "Sample photo", ar: "صورة توضيحية" },
  label: { en: "Package photo", ar: "صورة الطرد" },
  open: { en: "Enlarge photo of {contents}", ar: "تكبير صورة الطرد، {contents}" },
  previous: { en: "Previous photo", ar: "الصورة السابقة" },
  next: { en: "Next photo", ar: "الصورة التالية" },
  close: { en: "Close", ar: "إغلاق" },
  otherDevice: { en: "Photo is on another device", ar: "الصورة على جهاز آخر" },
  readError: { en: "Couldn’t open the photo", ar: "تعذّر فتح الصورة" },
  pending: { en: "Waiting for pickup", ar: "بانتظار استلام الطرد" },
} satisfies Record<string, Text2>;

export const stageNames = {
  pickup: { en: "Pickup", ar: "الاستلام من المتجر" },
  hub: { en: "Sorting hub", ar: "مركز الفرز" },
  delivery: { en: "Delivery", ar: "التسليم" },
  problem: { en: "Failed stop", ar: "تعذّر التسليم" },
  other: { en: "Other", ar: "أخرى" },
} satisfies Record<ParcelPhoto["stage"], Text2>;
