import type { Text2 } from "@/domain";
import type { Whereabouts } from "@/domain/whereabouts";
import type { PluralForms } from "@/i18n";

export const places: Record<Whereabouts["place"], Text2> = {
  waiting: { en: "At the shop", ar: "في المتجر" },
  coming: { en: "At the shop", ar: "في المتجر" },
  shop: { en: "At the shop", ar: "في المتجر" },
  driver: { en: "With the driver", ar: "مع السائق" },
  to_you: { en: "On its way to you", ar: "في الطريق إليك" },
  carrier: { en: "With our delivery partner", ar: "مع شركة النقل" },
  delivered: { en: "Delivered in {town}", ar: "تم التسليم في {town}" },
  going_back: { en: "On its way back to the shop", ar: "في طريق العودة إلى المتجر" },
  returned: { en: "Back at the shop", ar: "عاد إلى المتجر" },
  cancelled: { en: "It never left the shop", ar: "لم يغادر المتجر" },
};

export const words = {
  next: { en: "You’re next", ar: "أنت التالي" },
  seen: { en: "Driver last seen {time}", ar: "آخر ظهور للسائق {time}" },
  map: { en: "Package location", ar: "موقع الطرد" },
  // Short, so how old the position is still fits beside it on a phone.
  driver: { en: "Driver", ar: "سائقك" },
  you: { en: "You", ar: "أنت" },
};

export const stops: PluralForms = {
  en: { one: "1 stop before you", other: "{count} stops before you" },
  ar: {
    zero: "أنت التالي", one: "قبلك محطة واحدة", two: "قبلك محطتان",
    few: "قبلك {count} محطات", many: "قبلك {count} محطة", other: "قبلك {count} محطة",
  },
};
