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
  deliveryIn: { en: "Delivery in {town}", ar: "التوصيل في {town}" },
  share: { en: "Share exact location", ar: "مشاركة الموقع الدقيق" },
  change: { en: "Change location", ar: "تغيير الموقع" },
  confirmShare: { en: "Share with driver", ar: "مشاركة الموقع مع السائق" },
  outside: { en: "Choose a spot in the delivery area.", ar: "حدّد مكانًا ضمن منطقة التوصيل." },
  shared: { en: "Sent to driver", ar: "تم إرسال الموقع للسائق" },
  request: { en: "Request location", ar: "طلب الموقع" },
  remind: { en: "Ask again", ar: "طلب مرة أخرى" },
  waiting: { en: "Waiting for a pin", ar: "بانتظار موقع المستلم" },
  received: { en: "Location from recipient", ar: "الموقع من المستلم" },
  requestedMessage: { en: "Can you share the exact delivery location?", ar: "ممكن ترسل لي موقع التوصيل بالضبط؟" },
  sharedMessage: { en: "Delivery location shared", ar: "تمت مشاركة موقع التوصيل" },
  close: { en: "Close", ar: "إغلاق" },
} satisfies Record<string, Text2>;

export const newMessages: PluralForms = {
  en: { one: "1 new message", other: "{count} new messages" },
  ar: {
    zero: "لا رسائل جديدة", one: "رسالة جديدة", two: "رسالتان جديدتان",
    few: "{count} رسائل جديدة", many: "{count} رسالة جديدة", other: "{count} رسالة جديدة",
  },
};
