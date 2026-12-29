import type { Message, MessageTemplate, Text2 } from "@/domain";

export const words = {
  pickupAt: { en: "Pickup at {time}.", ar: "موعد الاستلام {time}." },
  chats: { en: "Chats", ar: "المحادثات" },
  updates: { en: "Delivery updates", ar: "تحديثات التوصيل" },
  supportChat: { en: "Customer support", ar: "خدمة العملاء" },
  request: { en: "Support request", ar: "طلب دعم" },
  team: { en: "Team", ar: "الفريق" },
  driver: { en: "Driver", ar: "سائق" },
  customer: { en: "Customer", ar: "مستلم" },
  recipient: { en: "Recipient", ar: "مستلم" },
  merchant: { en: "Merchant", ar: "تاجر" },
  contacts: { en: "Find a person or parcel", ar: "ابحث عن شخص أو طرد" },
  noContacts: { en: "No matching contacts", ar: "لا توجد نتائج" },
  write: { en: "Write a message", ar: "اكتب رسالة" },
  sendChat: { en: "Send", ar: "إرسال" },
  chatShop: { en: "Chat with the shop", ar: "محادثة المتجر" },
  local: { en: "Demo chat · This browser only", ar: "محادثة تجريبية على هذا المتصفح فقط" },
  startChat: { en: "Start a conversation", ar: "ابدأ المحادثة" },
  closed: { en: "This chat has ended", ar: "انتهت هذه المحادثة" },
  title: { en: "Messages", ar: "الرسائل" },
  pretend: { en: "Simulated messages", ar: "رسائل تجريبية" },
  signIn: { en: "Sign in to see your messages", ar: "سجّل الدخول لعرض رسائلك" },
  buyers: { en: "Buyers", ar: "المستلمون" },
  shops: { en: "Shops", ar: "المتاجر" },
  drivers: { en: "Drivers", ar: "السائقون" },
  pending: { en: "Needs an answer", ar: "بانتظار الرد" },
  caughtUp: { en: "No questions waiting", ar: "لا أسئلة بانتظار الرد" },
  asked: { en: "Shop asked", ar: "استفسار المتجر" },
  buyerAsked: { en: "Customer request", ar: "طلب المستلم" },
  answerBuyer: { en: "Reply to customer", ar: "الرد على المستلم" },
  dispatchAsked: { en: "Dispatch asked", ar: "استفسار قسم التوصيل" },
  answered: { en: "Dispatch answered", ar: "ردّ قسم التوصيل" },
  driverUpdate: { en: "Driver update", ar: "تحديث السائق" },
  answer: { en: "Answer the shop", ar: "الرد على المتجر" },
  resolve: { en: "Record an answer", ar: "تسجيل الرد" },
  yourAnswer: { en: "Your answer", ar: "ردّك" },
  saveAnswer: { en: "Save answer", ar: "حفظ الرد" },
  cancel: { en: "Cancel", ar: "إلغاء" },
  all: { en: "All", ar: "الكل" },
  to: { en: "Conversations", ar: "المحادثات" },
  open: { en: "Open buyer page", ar: "فتح صفحة المستلم" },
  close: { en: "Close conversation", ar: "إغلاق المحادثة" },
  empty: { en: "No messages yet", ar: "لا رسائل بعد" },
  emptyHint: { en: "Messages will appear here.", ar: "ستظهر الرسائل هنا." },
  reset: { en: "Show all messages", ar: "عرض كل الرسائل" },
  missing: { en: "Message unavailable", ar: "الرسالة غير متاحة" },
  support: { en: "For help, call {support}.", ar: "للمساعدة اتصل على {support}." },
  noTime: { en: "Time to be confirmed", ar: "سنحدّد الموعد لاحقًا" },
  late: { en: "Running {minutes} min late", ar: "سأتأخر {minutes} دقيقة" },
  checkpoint: { en: "Held at a checkpoint", ar: "متوقف عند حاجز" },
  update: { en: "New delivery update", ar: "تحديث عن التوصيل" },
  review: { en: "Delivery delayed", ar: "تأخّر التوصيل" },
  refusal: { en: "We’ve recorded your refusal", ar: "سجّلنا رفضك للاستلام" },
  refused: { en: "The buyer declined delivery", ar: "رفض المستلم الطرد" },
  stopped: { en: "Delivery is on hold.", ar: "التوصيل معلّق الآن." },
  noAnswer: { en: "We couldn’t reach you", ar: "لم نتمكن من التواصل معك" },
  paused: { en: "Deliveries in the area are paused", ar: "التوصيل متوقف مؤقتًا في المنطقة" },
  due: { en: "Please pay {amount} at the door.", ar: "المطلوب عند الاستلام {amount}." },
  shopAction: { en: "Please contact dispatch.", ar: "يرجى التواصل مع منسّق التوصيل." },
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

export const shortNotice = {
  pickup_accepted: { en: "{id} · Pickup confirmed", ar: "{id} · تأكّد الاستلام" },
  pickup_cancelled_shop: { en: "{id} · Looking for another driver", ar: "{id} · نبحث عن سائق آخر" },
  raise_fee_shop: { en: "{id} · No driver yet. Try {amount}", ar: "{id} · بانتظار سائق. جرّب {amount}" },
};

export const copy: Record<MessageTemplate, Text2> = {
  invite: {
    en: "You’re invited to AbuLogi ({roles}). Please sign in before {expiry} to accept.",
    ar: "ندعوك للانضمام إلى أبو لوجي ({roles}). سجّل الدخول قبل {expiry} لقبول الدعوة.",
  },
  raise_fee_shop: {
    en: "No driver has accepted {id} yet. Try raising the delivery fee to {amount}.",
    ar: "لم يقبل أي سائق توصيل الطرد {id} بعد. جرّب رفع أجرة التوصيل إلى {amount}.",
  },
  pickup_accepted: {
    en: "Pickup confirmed for {id}. {pickup}Delivery {window}. Show the driver the pickup QR code.",
    ar: "تم تأكيد استلام الطرد {id}. {pickup}موعد التوصيل {window}. اعرض رمز الاستلام للسائق.",
  },
  pickup_cancelled_shop: {
    en: "Pickup cancelled for {id}. We’re looking for another driver.",
    ar: "أُلغي استلام الطرد {id}. نبحث عن سائق آخر.",
  },
  pickup_cancelled_driver: {
    en: "Pickup cancelled for {id}.",
    ar: "أُلغي استلام الطرد {id}.",
  },
  driver_assigned: {
    en: "New stops ({count}) · {stops}.",
    ar: "محطات جديدة ({count}) · {stops}.",
  },
  buyer_confirm_request: {
    en: "Hello! Please confirm delivery of {id} from {shop} for {window}. {payment}",
    ar: "أهلًا! أكّد موعد استلام طلبك {id} من {shop} يوم {window}. {payment}",
  },
  buyer_out_for_delivery: {
    en: "Your order {id} from {shop} is on the way. Expect it {window}. {payment}",
    ar: "طلبك {id} من {shop} في الطريق إليك. موعد الوصول {window}. {payment}",
  },
  delay_dispatch: {
    en: "{id} · {reason}. Follow up with {owner}. Original window · {window}.",
    ar: "{id} · {reason}. المتابعة مع {owner}. الموعد الأصلي {window}.",
  },
  delay_shop: {
    en: "{id} · {reason}. {next}",
    ar: "{id} · {reason}. {next}",
  },
  delay_buyer: {
    en: "{shop} · {id}. {reason}. {next}",
    ar: "{shop} · {id}. {reason}. {next}",
  },
  delivery_revised: {
    en: "{id} · New delivery time · {window}.",
    ar: "{id} · موعد التوصيل الجديد {window}.",
  },
  road_held: {
    en: "{id} · Dispatch paused this stop. Wait for an update before proceeding.",
    ar: "{id} · علّق قسم التوصيل هذه المحطة. انتظر التحديث قبل المتابعة.",
  },
  road_resumed: {
    en: "{id} · Dispatch lifted the road hold. Check tracking for the next step.",
    ar: "{id} · رفع قسم التوصيل التعليق بسبب الطريق. تابع الطرد لمعرفة الخطوة التالية.",
  },
  retry_buyer: {
    en: "We’ll try again with your order {id} from {shop} on {window}. {payment}",
    ar: "سنحاول توصيل طلبك {id} من {shop} مرة أخرى يوم {window}. {payment}",
  },
  driver_update_buyer: {
    en: "{update}. Your driver sent this for {id} from {shop}.",
    ar: "{update}. رسالة من السائق بخصوص طلبك {id} من {shop}.",
  },
  driver_message_buyer: {
    en: "Your driver sent you a message about {id}. Open your tracking page to read it.",
    ar: "أرسل لك السائق رسالة بخصوص الطرد {id}. افتح صفحة التتبّع لقراءتها.",
  },
  driver_update_dispatch: {
    en: "{id} · {update}. Delivery is scheduled for {window}.",
    ar: "{id} · {update}. موعد التوصيل {window}.",
  },
  support_reply_buyer: {
    en: "Support replied about {id}. Open your tracking page to read the reply.",
    ar: "ردّ فريق الدعم على طلبك بخصوص الطرد {id}. افتح صفحة التتبّع لقراءة الرد.",
  },
  tracking_buyer: {
    en: "Track your parcel from {shop}{tracking}",
    ar: "تتبّع طردك من {shop}{tracking}",
  },
  fee_changed_buyer: {
    en: "The delivery fee changed. You now pay {amount} at the door. Track your parcel from {shop}{tracking}",
    ar: "تغيّرت أجرة التوصيل. المطلوب عند الاستلام الآن {amount}. تتبّع طردك من {shop}{tracking}",
  },
  delivered_buyer: {
    en: "Your parcel {id} was delivered {when}.",
    ar: "تم تسليم طردك {id} بتاريخ {when}.",
  },
  delivered_shop: {
    en: "{id} delivered {when}. Signed for by {name}. See proof in My shipments.",
    ar: "تم تسليم الطرد {id} بتاريخ {when}. وقّع بالاستلام {name}. التوقيع متاح في شحناتي.",
  },
  part_paid_shop: {
    en: "{id} · We collected {amount}. The buyer still owes {balance}.",
    ar: "{id} · استلمنا دفعة جزئية قدرها {amount}. المتبقي {balance}.",
  },
  balance_paid_shop: {
    en: "{id} · We received another {amount}. The balance is now {balance}.",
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
