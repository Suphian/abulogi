import type { Message, MessageTemplate, Text2 } from "@/domain";

export const words = {
  title: { en: "Messages", ar: "الرسائل" },
  pretend: { en: "Pretend · nothing sent", ar: "تجربة فقط · لم نرسل شيئًا" },
  all: { en: "All", ar: "الكل" },
  to: { en: "Recipient", ar: "المستلم" },
  open: { en: "Open buyer page", ar: "فتح صفحة المستلم" },
  close: { en: "Close message", ar: "إغلاق الرسالة" },
  empty: { en: "No messages yet", ar: "لا رسائل بعد" },
  emptyHint: { en: "Confirm an order to see its messages here.", ar: "أكّد طلبًا لتظهر رسائله هنا." },
  reset: { en: "Show all messages", ar: "عرض كل الرسائل" },
  missing: { en: "Message unavailable", ar: "الرسالة غير متاحة" },
  support: { en: "For help, call {support}.", ar: "للمساعدة اتصل على {support}." },
  noTime: { en: "Time to be confirmed", ar: "سنحدّد الموعد لاحقًا" },
  late: { en: "Running {minutes} min late", ar: "سأتأخر {minutes} دقيقة" },
  checkpoint: { en: "Held at a checkpoint", ar: "متوقف عند حاجز" },
  update: { en: "New delivery update", ar: "تحديث عن التوصيل" },
  review: { en: "Delivery delayed", ar: "تأخّر التوصيل" },
  shopAction: { en: "Please check the order.", ar: "يرجى مراجعة الطلب." },
  buyerAction: { en: "Please contact us.", ar: "يرجى التواصل معنا." },
  wait: { en: "We’ll confirm a new time.", ar: "سنتواصل لتأكيد الموعد الجديد." },
  reference: { en: "Transfer {reference}.", ar: "رقم الحوالة {reference}." },
  separator: { en: ", ", ar: "، " },
};

export const recipients: Record<Message["to"]["kind"], Text2> = {
  buyer: { en: "Buyer", ar: "المستلم" },
  shop: { en: "Shop", ar: "المتجر" },
  driver: { en: "Driver", ar: "السائق" },
  dispatch: { en: "Dispatch", ar: "قسم التوصيل" },
  finance: { en: "Finance", ar: "المحاسبة" },
  user: { en: "Invitee", ar: "المدعو" },
};

export const channels: Record<Message["channel"], Text2> = {
  whatsapp: { en: "WhatsApp", ar: "واتساب" },
  sms: { en: "SMS", ar: "رسالة نصية" },
  app: { en: "In app", ar: "داخل التطبيق" },
  email: { en: "Email", ar: "بريد إلكتروني" },
};

export const copy: Record<MessageTemplate, Text2> = {
  invite: {
    en: "You’re invited to AbuLogi ({roles}). Please sign in before {expiry} to accept.",
    ar: "ندعوك للانضمام إلى أبو لوجي ({roles}). سجّل الدخول قبل {expiry} لقبول الدعوة.",
  },
  pickup_accepted: {
    en: "Pickup accepted for {id}. Delivery window: {window}. Print label {label} in My shipments.",
    ar: "وافقنا على استلام الطرد {id}. موعد التوصيل {window}. اطبع الملصق {label} من شحناتي.",
  },
  driver_assigned: {
    en: "New stops ({count}). Check your route: {stops}.",
    ar: "محطات جديدة ({count}). راجع جولتك: {stops}.",
  },
  buyer_confirm_request: {
    en: "Hello! Please confirm delivery of {id} from {shop} for {window}. Pay {amount} at the door. No extra delivery charge.",
    ar: "أهلًا! أكّد موعد استلام طلبك {id} من {shop} يوم {window}. المطلوب {amount} عند الاستلام دون أجرة توصيل إضافية.",
  },
  buyer_out_for_delivery: {
    en: "Your order {id} from {shop} is on the way. Expect it {window}. Please have {amount} ready.",
    ar: "طلبك {id} من {shop} في الطريق إليك. موعد الوصول {window}. المبلغ المطلوب عند الاستلام {amount}.",
  },
  delay_dispatch: {
    en: "{id} · {reason}. Follow up with {owner}. Original window: {window}.",
    ar: "{id} · {reason}. المتابعة مع {owner}. الموعد الأصلي {window}.",
  },
  delay_shop: {
    en: "We couldn’t deliver {id}. {reason}. {next}",
    ar: "تعذّر توصيل الطرد {id}. {reason}. {next}",
  },
  delay_buyer: {
    en: "{shop} · {id}. {reason}. {next}",
    ar: "{shop} · {id}. {reason}. {next}",
  },
  retry_buyer: {
    en: "We’ll try again with your order {id} from {shop} on {window}. Amount due: {amount}.",
    ar: "سنحاول توصيل طلبك {id} من {shop} مرة أخرى يوم {window}. المبلغ المطلوب {amount}.",
  },
  driver_update_buyer: {
    en: "{shop} · {id}. A message from your driver: {update}.",
    ar: "{shop} · {id}. رسالة من السائق: {update}.",
  },
  driver_update_dispatch: {
    en: "{id} · Driver update: {update}. Delivery window: {window}.",
    ar: "{id} · من السائق: {update}. موعد التوصيل {window}.",
  },
  delivered_shop: {
    en: "{id} delivered {when}. Signed for by {name}. See proof in My shipments.",
    ar: "تم تسليم الطرد {id} بتاريخ {when}. وقّع بالاستلام {name}. التوقيع متاح في شحناتي.",
  },
  part_paid_shop: {
    en: "{id} · We collected {amount} in part payment. Still owed: {balance}.",
    ar: "{id} · استلمنا دفعة جزئية قدرها {amount}. المتبقي {balance}.",
  },
  balance_paid_shop: {
    en: "{id} · Received another {amount}. Remaining balance: {balance}.",
    ar: "{id} · استلمنا دفعة أخرى قدرها {amount}. المتبقي {balance}.",
  },
  refund_buyer: {
    en: "We refunded {amount} for your order {id} from {shop}. Refund number {number}.",
    ar: "أعدنا لك {amount} عن طلبك {id} من {shop}. رقم الاسترداد {number}.",
  },
  refund_shop: {
    en: "{id} · We refunded {amount} to the buyer. Refund number {number}.",
    ar: "{id} · أعدنا للمستلم {amount}. رقم الاسترداد {number}.",
  },
  returned_shop: {
    en: "{id} returned to your shop {when}. Received by {name}.",
    ar: "عاد الطرد {id} إلى متجرك بتاريخ {when}. استلمه {name}.",
  },
  payout_paid: {
    en: "We paid {shop} {amount} for {ids}. {reference}",
    ar: "حوّلنا إلى {shop} مبلغ {amount} عن {ids}. {reference}",
  },
  payout_overdue_shop: {
    en: "Your payout of {amount} for {ids} is overdue. We’re sorry for the delay.",
    ar: "تأخر تحويل مستحقاتك البالغة {amount} عن {ids}. نعتذر عن التأخير.",
  },
  payout_overdue_finance: {
    en: "Payout overdue for {shop}. Please check {amount} for {ids}.",
    ar: "تأخر تحويل مستحقات {shop}. يرجى مراجعة مبلغ {amount} عن {ids}.",
  },
};
