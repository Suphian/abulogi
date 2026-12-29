import type { Text2 } from "@/domain";

export const placeWords = {
  from: { en: "Pick up from", ar: "الاستلام من" },
  returnTo: { en: "Return to", ar: "الإرجاع إلى" },
  place: { en: "Pickup location", ar: "موقع الاستلام" },
  landmark: { en: "Landmark", ar: "أقرب معلم" },
  photo: { en: "Photo of {name}", ar: "صورة {name}" },
  enlarge: { en: "Enlarge photo of {name}", ar: "تكبير صورة {name}" },
  close: { en: "Close", ar: "إغلاق" },
} satisfies Record<string, Text2>;
