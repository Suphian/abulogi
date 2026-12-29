import type { Message, ParcelStatus, Text2 } from "@/domain";
import type { PublicTracking } from "@/domain/publicTracking";
import { holderText, parcelStatus } from "@/i18n";

export const words = {
  track: { en: "Track a parcel", ar: "تتبّع طردًا" },
  number: { en: "Tracking number", ar: "رقم التتبّع" },
  open: { en: "Track", ar: "تتبّع" },
  missing: { en: "We can’t find this number. Check it and try again.", ar: "لم نجد هذا الرقم. تأكد منه وحاول مرة أخرى." },
  another: { en: "Track another parcel", ar: "تتبّع طردًا آخر" },
  today: { en: "Today", ar: "اليوم" },
  paused: { en: "Delivery on hold", ar: "التوصيل معلّق" },
  stopped: { en: "This parcel won’t be delivered.", ar: "لن يتم توصيل هذا الطرد." },
  place: { en: "Where it is", ar: "مكان الطرد" },
  delivered: { en: "Delivered in {place}", ar: "تم التسليم في {place}" },
  window: { en: "Delivery", ar: "موعد التوصيل" },
  original: { en: "Original time", ar: "الموعد الأصلي" },
  town: { en: "Destination", ar: "الوجهة" },

  contact: { en: "Contact driver", ar: "تواصل مع السائق" },
  why: { en: "Only the recipient can contact the driver.", ar: "التواصل مع السائق متاح للمستلم فقط." },
  next: { en: "Continue", ar: "متابعة" },
  noCodes: { en: "No more codes for this parcel", ar: "لا يمكن إرسال رمز آخر لهذا الطرد" },
  instead: { en: "Open the link in your message or contact support.", ar: "افتح الرابط في رسالتك أو تواصل مع الدعم." },

  copy: { en: "Copy link", ar: "نسخ الرابط" },
  copied: { en: "Link copied", ar: "تم نسخ الرابط" },
  copyByHand: { en: "Select the link to copy it.", ar: "حدّد الرابط لنسخه." },
  send: { en: "Send", ar: "إرسال" },
  sendTracking: { en: "Send tracking", ar: "إرسال رقم التتبّع" },
  sent: { en: "Pretend: sent by {channel}", ar: "للتجربة فقط: أُرسل عبر {channel}" },
  language: { en: "Message language", ar: "لغة الرسالة" },
  unsent: { en: "Nothing is sent until you press send there.", ar: "لن يُرسل شيء حتى تضغط إرسال هناك." },
  subject: { en: "Track your parcel from {shop}", ar: "تتبّع طردك من {shop}" },
  // Remove with OneBrowserNote once parcels live in a real database.
  oneBrowser: {
    en: "Prototype: a parcel opens only in the browser that created it.",
    ar: "نسخة تجريبية: يُفتح الطرد فقط في المتصفح الذي أُنشئ فيه.",
  },
} satisfies Record<string, Text2>;

/** The steps in the words of someone waiting for a parcel. */
export const steps: Record<ParcelStatus, Text2> = {
  ...parcelStatus,
  submitted: { en: "Waiting for a driver", ar: "بانتظار سائق" },
  confirmed: { en: "Driver confirmed", ar: "تم تأكيد السائق" },
  out_for_delivery: { en: "On the way", ar: "في الطريق" },
};

/** Where the parcel is. A recipient hears nothing about a hub, and that line can go when the hub does. */
export const places: Record<PublicTracking["where"] | "hub", Text2> = {
  ...holderText,
  hub: { en: "With AbuLogi", ar: "لدى أبو لوجي" },
};

type Channel = Exclude<Message["channel"], "app">;

export const apps: Record<Channel, Text2> = {
  whatsapp: { en: "WhatsApp", ar: "واتساب" },
  sms: { en: "Text message", ar: "رسالة نصية" },
  email: { en: "Email", ar: "بريد إلكتروني" },
};

export const sentBy: Record<Message["channel"], Text2> = {
  whatsapp: { en: "WhatsApp", ar: "واتساب" },
  sms: { en: "text message", ar: "رسالة نصية" },
  email: { en: "email", ar: "البريد الإلكتروني" },
  app: { en: "the app", ar: "التطبيق" },
};
