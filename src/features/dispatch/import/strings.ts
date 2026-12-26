import type { Text2 } from "@/domain";
import { csvColumns, s } from "../strings";

export const fileWords = {
  download: { en: s.download.en, ar: "تنزيل الجدول" },
  paste: { en: s.paste.en, ar: "لصق بيانات الملف" },
  readError: { en: s.readError.en, ar: "تعذّرت قراءة الملف. استخدم نموذج الجدول." },
  due: { en: "Due ILS", ar: "المطلوب بالشيكل" },
  discard: { en: "Clear preview", ar: "مسح المعاينة" },
};

// The carrier file uses fixed keys. Explain the columns in template order.
export const columns = {
  parcelId: [{ en: "parcelId", ar: "الطرد" }, csvColumns.parcelId],
  outcome: [{ en: "outcome", ar: "النتيجة" }, { en: csvColumns.outcome.en, ar: "تم التسليم أو تعذّر أو أُعيد الطرد" }],
  amount: [{ en: "amount", ar: "المبلغ" }, csvColumns.amount],
  receiptNumber: [{ en: "receiptNumber", ar: "الإيصال" }, csvColumns.receiptNumber],
  method: [{ en: "method", ar: "طريقة الدفع" }, { en: csvColumns.method.en, ar: "نقدًا أو إلكترونيًا" }],
  at: [{ en: "at", ar: "الوقت" }, { en: csvColumns.at.en, ar: "التاريخ والوقت مع المنطقة الزمنية" }],
  signedBy: [{ en: "signedBy", ar: "المستلم" }, csvColumns.signedBy],
  reason: [{ en: "reason", ar: "السبب" }, { en: csvColumns.reason.en, ar: "رمز سبب التعذّر مثل عدم الردّ" }],
} satisfies Record<keyof typeof csvColumns, [Text2, Text2]>;
