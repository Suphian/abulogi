import type { Text2 } from "@/domain";

export const selectionWords = {
  route: { en: "Your route", ar: "مسارك" },
  select: { en: "Select", ar: "تحديد" },
  deliveriesAndReturns: { en: "Deliveries and returns", ar: "التسليم والمرتجعات" },
  done: { en: "Done", ar: "تم" },
} satisfies Record<string, Text2>;
