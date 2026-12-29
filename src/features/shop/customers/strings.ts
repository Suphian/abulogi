import type { PluralForms } from "@/i18n";

export const customers = {
  customer: { en: "Customer", ar: "العميل" },
  location: { en: "Location", ar: "الموقع" },
  latest: { en: "Latest shipment", ar: "آخر شحنة" },
  open: { en: "Active shipment", ar: "الشحنة الجارية" },
  status: { en: "Status", ar: "الحالة" },
  filter: { en: "Filter customers", ar: "تصفية العملاء" },
  active: { en: "Active", ar: "شحنات جارية" },
  repeat: { en: "Repeat", ar: "متكررون" },
  search: { en: "Search customers", ar: "بحث في العملاء" },
  searchBy: { en: "Name, phone, location, ID or invoice", ar: "الاسم، الجوال، الموقع، رقم الطرد أو الفاتورة" },
  none: { en: "No customers yet", ar: "لا يوجد عملاء بعد" },
  noActive: { en: "No active shipments", ar: "لا توجد شحنات جارية" },
  noRepeat: { en: "No customers with multiple shipments yet", ar: "لا يوجد عملاء بأكثر من شحنة بعد" },
  add: { en: "Add customer", ar: "إضافة عميل" },
  edit: { en: "Edit customer", ar: "تعديل بيانات العميل" },
  name: { en: "Name", ar: "الاسم" },
  phone: { en: "Phone", ar: "الجوال" },
  place: { en: "Address", ar: "العنوان" },
  outside: { en: "Outside the delivery area", ar: "الموقع خارج منطقة التوصيل" },
  save: { en: "Save", ar: "حفظ" },
  saved: { en: "Customer saved", ar: "تم حفظ العميل" },
  remove: { en: "Remove", ar: "إزالة" },
  removeName: { en: "Remove {name}?", ar: "إزالة {name}؟" },
  removed: { en: "Customer removed", ar: "تمت إزالة العميل" },
  parcelsStay: { en: "Past parcels stay as they are.", ar: "تبقى الطرود السابقة كما هي." },
  update: { en: "Update {name} in Customers", ar: "تحديث بيانات {name} في قائمة العملاء" },
  filled: { en: "Details filled in", ar: "تمت تعبئة البيانات" },
};

export const counts: PluralForms = {
  en: { one: "{count} customer", other: "{count} customers" },
  ar: { zero: "لا عملاء", one: "عميل واحد", two: "عميلان", few: "{count} عملاء", many: "{count} عميلًا", other: "{count} عميل" },
};
