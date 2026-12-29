import type { Text2 } from "@/domain";

export const words = {
  online: { en: "Active drivers {count}", ar: "السائقون النشطون {count}" },
  finding: { en: "Finding a driver {count}", ar: "بانتظار سائق {count}" },
  overdue: { en: "Overdue {count}", ar: "طال الانتظار {count}" },
} satisfies Record<string, Text2>;
