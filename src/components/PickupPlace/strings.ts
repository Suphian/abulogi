import type { Text2 } from "@/domain";

export const placeWords = {
  from: { en: "Pick up from", ar: "الاستلام من" },
  returnTo: { en: "Return to", ar: "الإرجاع إلى" },
  place: { en: "Pickup location", ar: "موقع الاستلام" },
  landmark: { en: "Landmark", ar: "أقرب معلم" },
  photo: { en: "Photo of {contents}", ar: "صورة {contents}" },
  enlarge: { en: "Enlarge photo of {contents}", ar: "تكبير صورة {contents}" },
  close: { en: "Close", ar: "إغلاق" },
} satisfies Record<string, Text2>;
