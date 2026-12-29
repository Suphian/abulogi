import type { Text2 } from "@/domain";

export const pinWords = {
  locate: { en: "Use my location", ar: "استخدم موقعي" },
  pin: { en: "Pin this location", ar: "تحديد الموقع على الخريطة" },
  pinned: { en: "Pinned", ar: "تم تحديد الموقع" },
  change: { en: "Change", ar: "تغيير" },
  remove: { en: "Remove pin", ar: "إزالة الموقع من الخريطة" },
  confirm: { en: "Confirm location", ar: "تأكيد الموقع" },
  move: { en: "Move the map until the pin is on the spot.", ar: "حرّك الخريطة حتى يصبح الدبوس على المكان." },
  lost: { en: "Can’t get your location. Move the map to the right spot.", ar: "تعذّر تحديد موقعك. حرّك الخريطة إلى المكان الصحيح." },
  noMap: { en: "Use your location or paste a map link.", ar: "استخدم موقعك أو الصق رابط خريطة." },
  noMapLost: { en: "Can’t get your location. Paste a map link.", ar: "تعذّر تحديد موقعك. الصق رابط خريطة." },
  paste: { en: "Or paste a map link", ar: "أو الصق رابط خريطة" },
  badLink: { en: "Can’t read this link. Paste coordinates or move the map.", ar: "تعذّرت قراءة الرابط. الصق الإحداثيات أو حرّك الخريطة." },
} satisfies Record<string, Text2>;
