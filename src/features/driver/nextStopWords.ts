import type { Text2 } from "@/domain";
import type { PluralForms } from "@/i18n";

export const nextStopWords = {
  pickup: { en: "Next pickup", ar: "الاستلام التالي" },
  delivery: { en: "Next delivery", ar: "التوصيل التالي" },
  return: { en: "Next return", ar: "الإرجاع التالي" },
  by: { en: "By {time}", ar: "قبل {time}" },
} satisfies Record<string, Text2>;

export const pickUpParcels = {
  en: { one: "Pick up 1 parcel", other: "Pick up {count} parcels" },
  ar: {
    zero: "", one: "استلم طردًا واحدًا", two: "استلم الطردين",
    few: "استلم {count} طرود", many: "استلم {count} طردًا", other: "استلم {count} طرد",
  },
} satisfies PluralForms;
