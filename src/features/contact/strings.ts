import type { Text2 } from "@/domain";
import type { PluralForms } from "@/i18n";

export const words = {
  driver: { en: "Your driver", ar: "السائق" },
  recipient: { en: "Recipient", ar: "المستلم" },
  message: { en: "Message", ar: "مراسلة" },
  messages: { en: "Messages", ar: "الرسائل" },
  call: { en: "Call", ar: "اتصال" },
  callName: { en: "Call {name}", ar: "مكالمة مع {name}" },
  code: { en: "Your code", ar: "رمزك" },
  hidden: { en: "Both your numbers stay private.", ar: "لن يرى أي منكما رقم الآخر." },
  pretend: { en: "Simulated call", ar: "مكالمة تجريبية" },
  answers: { en: "Quick answers", ar: "ردود سريعة" },
  close: { en: "Close", ar: "إغلاق" },
} satisfies Record<string, Text2>;

export const newMessages: PluralForms = {
  en: { one: "1 new message", other: "{count} new messages" },
  ar: {
    zero: "لا رسائل جديدة", one: "رسالة جديدة", two: "رسالتان جديدتان",
    few: "{count} رسائل جديدة", many: "{count} رسالة جديدة", other: "{count} رسالة جديدة",
  },
};
