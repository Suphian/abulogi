import type { Text2 } from "@/domain";

export const placeWords = {
  from: { en: "Pick up from", ar: "الاستلام من" },
  returnTo: { en: "Return to", ar: "الإرجاع إلى" },
  place: { en: "Pickup location", ar: "موقع الاستلام" },
  needPin: { en: "Pin the pickup location.", ar: "حدّد موقع الاستلام على الخريطة." },
  outside: { en: "We don’t pick up here. Move the pin.", ar: "لا نستلم الطرود من هنا. حرّك الدبوس." },
  landmark: { en: "Landmark", ar: "أقرب معلم" },
  photo: { en: "Photo of {name}", ar: "صورة {name}" },
  enlarge: { en: "Enlarge photo of {name}", ar: "تكبير صورة {name}" },
  close: { en: "Close", ar: "إغلاق" },
} satisfies Record<string, Text2>;
