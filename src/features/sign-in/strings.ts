import type { Text2 } from "@/domain";

// Public sample shown on the form. No personal password is stored or sent.
export const demoPassword = "demo";

export const words = {
  title: { en: "Sign in to AbuLogi", ar: "الدخول إلى أبو لوجي" },
  method: { en: "Sign in", ar: "تسجيل الدخول" },
  phoneTab: { en: "Shops and drivers", ar: "المحلات والسائقون" },
  staffTab: { en: "Staff", ar: "الموظفون" },
  phone: { en: "Phone number", ar: "رقم الجوال" },
  email: { en: "Email", ar: "البريد الإلكتروني" },
  password: { en: "Password", ar: "كلمة المرور" },
  pretendPassword: {
    en: `Use the demo password “${demoPassword}”. Keep your real one private.`,
    ar: `استخدم كلمة المرور التجريبية «${demoPassword}». لا تكتب كلمة مرورك الحقيقية.`,
  },
  badPhone: { en: "Enter a full mobile number.", ar: "أدخل رقم الجوال كاملًا." },
  badEmail: { en: "Enter a valid email address.", ar: "أدخل بريدًا إلكترونيًا صحيحًا." },
  badPassword: { en: "Enter the demo password shown here.", ar: "اكتب كلمة المرور التجريبية الموضّحة هنا." },
  getCode: { en: "Get code", ar: "احصل على الرمز" },
  next: { en: "Continue", ar: "متابعة" },
  code: { en: "6-digit code", ar: "الرمز المكوّن من 6 أرقام" },
  authenticator: { en: "Authenticator code", ar: "رمز تطبيق المصادقة" },
  sampleCode: { en: "Pretend code", ar: "رمز تجريبي" },
  sampleAuthenticator: { en: "Pretend authenticator code", ar: "رمز تجريبي لتطبيق المصادقة" },
  expiresIn: { en: "Expires in {time}", ar: "تنتهي صلاحيته بعد {time}" },
  expiresError: { en: "Code expired. Get a new one.", ar: "انتهت صلاحية الرمز. اطلب رمزًا جديدًا." },
  invalidCode: { en: "Enter all 6 digits.", ar: "أدخل الأرقام الستة." },
  incorrect: { en: "That code didn’t match. Try again.", ar: "الرمز غير صحيح. حاول مرة أخرى." },
  locked: { en: "Five incorrect codes.", ar: "أدخلت الرمز خطأ 5 مرات." },
  retryIn: { en: "Try again in {time}", ar: "حاول مجددًا بعد {time}" },
  resend: { en: "Resend code", ar: "إعادة إرسال الرمز" },
  anotherCode: { en: "New code", ar: "رمز جديد" },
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
  close: { en: "Close", ar: "إغلاق" },
} satisfies Record<string, Text2>;

export const help = {
  password: {
    title: { en: "Forgot password?", ar: "نسيت كلمة المرور؟" },
    detail: {
      en: `The demo password is “${demoPassword}”. No reset email will be sent.`,
      ar: `كلمة المرور التجريبية هي «${demoPassword}». لن نرسل رسالة لإعادة تعيينها.`,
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
