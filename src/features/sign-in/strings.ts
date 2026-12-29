import type { Text2 } from "@/domain";

// Public sample shown on the form. No personal password is stored or sent.
export const demoPassword = { en: "demo", ar: "تجربة" };

export const words = {
  title: { en: "Sign in to AbuLogi", ar: "الدخول إلى أبو لوجي" },
  method: { en: "Sign in", ar: "تسجيل الدخول" },
  identity: { en: "Email or phone number", ar: "البريد الإلكتروني أو رقم الجوال" },
  password: { en: "Password", ar: "كلمة المرور" },
  pretendPassword: {
    en: `Use the demo password “${demoPassword.en}”. Keep your real one private.`,
    ar: `استخدم كلمة المرور التجريبية «${demoPassword.ar}». لا تكتب كلمة مرورك الحقيقية.`,
  },
  badIdentity: { en: "Enter a valid email or mobile number.", ar: "أدخل بريدًا إلكترونيًا أو رقم جوال صحيحًا." },
  badPassword: { en: "Enter the demo password shown here.", ar: "اكتب كلمة المرور التجريبية الموضّحة هنا." },
  getCode: { en: "Get code", ar: "احصل على الرمز" },
  code: { en: "6-digit code", ar: "الرمز المكوّن من 6 أرقام" },
  sampleCode: { en: "Pretend code", ar: "رمز تجريبي" },
  expiresIn: { en: "Expires in {time}", ar: "تنتهي صلاحيته بعد {time}" },
  expiresError: { en: "Code expired. Get a new one.", ar: "انتهت صلاحية الرمز. اطلب رمزًا جديدًا." },
  invalidCode: { en: "Enter all 6 digits.", ar: "أدخل الأرقام الستة." },
  incorrect: { en: "That code didn’t match. Try again.", ar: "الرمز غير صحيح. حاول مرة أخرى." },
  locked: { en: "Five incorrect codes.", ar: "أدخلت الرمز خطأ 5 مرات." },
  retryIn: { en: "Try again in {time}", ar: "حاول مجددًا بعد {time}" },
  resend: { en: "Resend code", ar: "إعادة إرسال الرمز" },
  resendIn: { en: "New code in {time}", ar: "رمز جديد بعد {time}" },
  temporary: {
    en: "Storage unavailable. Codes only work in this tab until you reload.",
    ar: "التخزين غير متاح. تعمل الرموز في هذه الصفحة فقط حتى تعيد تحميلها.",
  },
  back: { en: "Start over", ar: "البدء من جديد" },
  invitation: { en: "You’re invited to AbuLogi", ar: "لديك دعوة للانضمام إلى أبو لوجي" },
  accept: { en: "Accept invitation", ar: "قبول الدعوة" },
  suspended: {
    en: "Access suspended. Contact support to restore access.",
    ar: "الحساب موقوف. تواصل مع الدعم لإعادة تفعيله.",
  },
  failed: {
    en: "Couldn’t sign in. Check your details or contact support.",
    ar: "تعذّر تسجيل الدخول. تأكد من بياناتك أو تواصل مع الدعم.",
  },
  create: { en: "Create account", ar: "إنشاء حساب" },
  noAccount: { en: "No account yet", ar: "لا يوجد حساب بعد" },
  known: { en: "You already have an account", ar: "لديك حساب بالفعل" },
  close: { en: "Close", ar: "إغلاق" },
} satisfies Record<string, Text2>;

/** In front of a mostly hidden phone number or email, for someone who did not type it. */
export const sentTo = {
  whatsapp: { en: "WhatsApp to", ar: "واتساب إلى" },
  sms: { en: "Text message to", ar: "رسالة نصية إلى" },
  email: { en: "Email to", ar: "بريد إلكتروني إلى" },
} satisfies Record<string, Text2>;

export const help = {
  password: {
    title: { en: "Forgot password?", ar: "نسيت كلمة المرور؟" },
    detail: {
      en: `The demo password is “${demoPassword.en}”. No reset email will be sent.`,
      ar: `كلمة المرور التجريبية هي «${demoPassword.ar}». لن نرسل رسالة لإعادة تعيينها.`,
    },
  },
  phone: {
    title: { en: "Lost phone?", ar: "فقدت جوالك؟" },
    detail: {
      en: "Ask an admin to verify your new number. Here, you can use the code on screen.",
      ar: "اطلب من المسؤول التحقق من رقمك الجديد. للتجربة، استخدم الرمز الظاهر على الشاشة.",
    },
  },
  support: {
    title: { en: "Contact support", ar: "تواصل مع الدعم" },
    detail: {
      en: "This demo number is for display only. No support request will be sent.",
      ar: "هذا الرقم للتجربة فقط. لن يُرسل أي طلب للدعم.",
    },
  },
};
